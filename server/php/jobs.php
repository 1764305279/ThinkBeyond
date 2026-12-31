<?php
declare(strict_types=1);
namespace ThinkBeyond;

use Throwable;

function rules(array $request, bool $legacy = false): mixed
{
    $path = getenv('TB_RULES_BIN') ?: dirname(__DIR__, 2).'/target/release/thinkbeyond-rules'.(PHP_OS_FAMILY === 'Windows' ? '.exe' : '');
    check(is_file($path), '请先构建思无界规则校验程序', 503, 'engine');
    $process = proc_open($legacy ? [$path,'verify-legacy'] : [$path], [['pipe','r'],['pipe','w'],['file',PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null','a']],
        $pipes, null, ['SystemRoot'=>getenv('SystemRoot') ?: '']);
    check(is_resource($process), '无法启动规则校验', 503, 'engine');
    fwrite($pipes[0], encode($request));
    fclose($pipes[0]);
    $data = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    check(proc_close($process) === 0 && $data !== '', '规则服务不可用', 503, 'engine');
    $result = json_decode($data, true, 64, JSON_THROW_ON_ERROR);
    check(empty($result['error']), '游戏规则无法识别，请调整描述', 422, 'rules');
    return $result;
}

function validateGame(mixed $cfg, bool $published = false): void
{
    check(is_array($cfg) && !array_is_list($cfg), '游戏规则有误', 422, 'rules');
    if (!$published) {
        check(in_array($cfg['mode'] ?? null, ['collect','avoid','tap'], true)
            && is_int($cfg['target'] ?? null) && $cfg['target'] >= 1 && $cfg['target'] <= 50
            && !array_diff(array_keys($cfg), ['theme','mode','time','target','lives','speed','item']),
            '生成结果不符合游戏规则', 422, 'rules');
    }
    $op = match ($cfg['mode'] ?? '') {
        'scene' => 'validateScene', 'scene3d' => 'validate3d', default => 'validate',
    };
    rules(compact('op','cfg'));
}

function provider(string $channel, ?array $payload, array &$usage): array
{
    $options = channelOptions()[$channel] ?? null;
    check($options && !demo(), '渠道不可用', 409, 'unavailable');
    $url = $payload ? $options[2] : $options[4];
    check(secureUrl($url) && $options[3], '未配置该渠道或模型目录', 409, 'unavailable');
    $curl = curl_init($url);
    $data = '';
    $usage['connected'] = 0;
    curl_setopt_array($curl, [
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer '.$options[3]],
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 45,
        CURLOPT_WRITEFUNCTION => static function ($ch, $part) use (&$data, $payload): int {
            if (strlen($data) + strlen($part) > ($payload ? 65536 : 524288)) {
                return 0;
            }
            $data .= $part;
            return strlen($part);
        },
    ]);
    if ($payload) {
        curl_setopt($curl, CURLOPT_POSTFIELDS, encode($payload));
    }
    $ok = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $usage['connected'] = (int)($status > 0);
    check($ok && $status >= 200 && $status < 300, '上游服务未返回有效响应', 502, 'upstream');
    $result = json_decode($data, true, 32);
    check(is_array($result), '上游响应格式错误', 502, 'format');
    $usage['complete'] = true;
    return $result;
}

function directory(string $channel): array
{
    if (demo()) {
        check($channel === 'sandbox');
        return ['ids'=>['demo-light','demo-plus','demo-story','demo-art']];
    }
    $usage = [];
    $data = provider($channel, null, $usage);
    check(is_array($data['data'] ?? null), '未取得模型目录', 502);
    $ids = [];
    foreach ($data['data'] as $item) {
        try {
            $ids[] = modelId($item['id'] ?? null);
        } catch (Problem) {
            continue;
        }
    }
    sort($ids);
    return ['ids'=>array_values(array_unique($ids))];
}

function generate(array $model, array $input, array &$usage): array
{
    if (demo()) {
        $result = rules(['op'=>'decode','text'=>$input['prompt'],'old'=>$input['base'],'forced'=>$input['forced'] ?: null]);
        $usage['structured'] = 1;
        return $result['cfg'] ?? $result;
    }
    $instruction = '只输出一个游戏规则 JSON 对象。沿用 base 七个字段 theme、mode、time、target、lives、speed、item，'
        .'遵守 forced 指定的玩法。无法用七字段表达时只返回 {"unsupported":true}。不输出代码或说明。';
    $result = provider($model['channel'], [
        'model'=>$model['upstream'], 'stream'=>false, 'response_format'=>['type'=>'json_object'],
        'messages'=>[['role'=>'system','content'=>$instruction], ['role'=>'user','content'=>encode($input)]],
    ], $usage);
    $u = $result['usage'] ?? [];
    foreach (['input'=>$u['prompt_tokens'] ?? null, 'output'=>$u['completion_tokens'] ?? null,
        'read'=>$u['prompt_cache_hit_tokens'] ?? $u['prompt_tokens_details']['cached_tokens'] ?? null,
        'write'=>$u['cache_creation_input_tokens'] ?? null] as $field=>$v) {
        if ($v !== null && (!is_int($v) || $v < 0 || $v > 1000000000)) {
            $usage['invalid'] = true;
        } else {
            $usage[$field] = $v;
        }
    }
    foreach (['id','model'] as $field) {
        $v = $result[$field] ?? '';
        if (is_string($v) && preg_match('~^[\w./:+-]{1,100}$~D', $v)) {
            $usage['response_'.$field] = $v;
        }
    }
    $choice = $result['choices'][0] ?? null;
    $usage['structured'] = 0;
    check(($choice['finish_reason'] ?? 'stop') === 'stop' && is_string($choice['message']['content'] ?? null),
        '模型未完整返回规则', 502, 'format');
    $cfg = json_decode($choice['message']['content'], true, 32);
    check(is_array($cfg) && !array_is_list($cfg), '模型响应格式不正确', 502, 'format');
    $usage['structured'] = 1;
    check(empty($cfg['unsupported']), '暂不支持这项需求', 422, 'unsupported');
    return $cfg;
}

function jobProgress(int $owner, mixed $request): array
{
    $job = one('SELECT status FROM jobs WHERE owner=? AND request=?', [$owner,requestId($request)]);
    return ['status'=>$job['status'] ?? 'unknown'];
}

function receipt(int $owner, int $id): array
{
    $job = one('SELECT id,name,status,price,reason,result FROM jobs WHERE id=? AND owner=?', [$id,$owner]);
    check($job, '找不到生成记录', 404);
    $job['cfg'] = $job['result'] ? json_decode($job['result'], true, 32, JSON_THROW_ON_ERROR) : null;
    unset($job['result']);
    return $job + ['user'=>account($owner)];
}

function expireJobs(): void
{
    $cutoff = now() - 180000;
    sql("UPDATE calls c JOIN jobs j ON j.id=c.job SET c.status='failed',c.reason='interrupted'
        WHERE j.status='pending' AND c.status='pending' AND j.created<?", [$cutoff]);
    sql("UPDATE jobs SET status='failed',reason='interrupted' WHERE status='pending' AND created<?", [$cutoff]);
}

function reserve(int $owner, array $body, array $input, bool $probe): array
{
    expireJobs();
    $request = requestId($body['request'] ?? null);
    $model = number($body['model'] ?? null, 1);
    $revision = number($body['revision'] ?? null, 1);
    $fingerprint = hash('sha256', encode([$model,$revision,$input]));
    $old = one('SELECT id,fingerprint FROM jobs WHERE owner=? AND request=?', [$owner,$request]);
    if ($old) {
        check($fingerprint === $old['fingerprint'], '请求编号已使用', 409);
        return ['id'=>$old['id'], 'replay'=>true];
    }
    check(rules(['op'=>'decodeWater','text'=>$input['prompt'],'old'=>null,'forced'=>false]) === null,
        '挖土引水请使用本地规则。');
    $user = account($owner);
    check($user && $user['enabled'] && (!$probe || $user['role'] === 'admin'), '无权限', 403);
    $cfg = settings();
    check($probe || $cfg['online'], '生成服务暂停', 503, 'paused');
    $row = one('SELECT * FROM models WHERE id=?', [$model]);
    $channel = $row ? channels()[$row['channel']] ?? null : null;
    check($channel && ($probe ? $channel['configured'] : $row['enabled'] && $channel['ready']), '模型不可用', 409, 'unavailable');
    check($revision === $row['revision'], '价格已变动，请确认后重试', 409, 'stale');
    $price = $probe ? 0 : $row['price'];
    check($user['balance'] - $user['held'] >= $price, '积分不足', 409, 'balance');
    check(!one("SELECT id FROM jobs WHERE owner=? AND status='pending'", [$owner])
        && scalar("SELECT COUNT(*) FROM jobs WHERE status='pending'") < 12, '已有任务生成中', 409, 'busy');
    $time = now();
    check(scalar('SELECT COUNT(*) FROM jobs WHERE owner=? AND created>=?', [$owner,$time-60000]) < 10,
        '操作过于频繁', 429, 'limited');
    check($probe || scalar("SELECT COUNT(*) FROM jobs WHERE owner=? AND kind<>'probe' AND created>=?", [$owner,today()]) < $cfg['daily'],
        '已达今日调用上限', 429, 'daily');
    $purchase = currentPrice($row);
    sql("INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,quote_revision)
        VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)", [$owner,$request,$fingerprint,$input['kind'],$model,$row['name'],
            $row['channel'],$row['upstream'],$price,$time,$revision]);
    $id = (int)db()->lastInsertId();
    sql("INSERT INTO calls(job,attempt,started,status,purchase,currency) VALUES(?,1,?,'pending',?,?)",
        [$id,$time,$purchase['id'] ?? null,$purchase['terms']['currency'] ?? null]);
    if ($probe) {
        audit($owner, '测试渠道', $row['name']." #$id");
    }
    return compact('id','time','purchase','price','row');
}

function settle(int $owner, array $job, array $usage, ?array $cfg, ?string $reason, bool $probe): void
{
    $id = $job['id'];
    $status = $cfg === null ? 'failed' : 'success';
    $duration = now() - $job['time'];
    $cost = estimate($job['purchase']['terms'] ?? null, $usage, $status);
    check(!$cfg || account($owner)['enabled'], '账号已停用', 403, 'disabled');
    $changed = sql("UPDATE jobs SET status=?,result=?,reason=?,duration=?,input=?,output=? WHERE id=? AND status='pending'",
        [$status,$cfg ? encode($cfg) : null,$reason,$duration,$usage['input'],$usage['output'],$id])->rowCount();
    check($changed === 1, '任务已中断', 409, 'interrupted');
    sql("UPDATE calls SET status=?,reason=?,duration=?,input=?,output=?,connected=?,structured=?,validated=?,
        cache_read=?,cache_write=?,response_model=?,response_id=?,usage_invalid=?,cost_pico=? WHERE job=? AND attempt=1",
        [$status,$reason,$duration,$usage['input'],$usage['output'],$usage['connected'] ?? null,$usage['structured'] ?? null,
        $usage['validated'] ?? null,$usage['read'] ?? null,$usage['write'] ?? null,$usage['response_model'] ?? null,
        $usage['response_id'] ?? null,(int)($usage['invalid'] ?? false),$cost,$id]);
    if ($cfg && !$probe) {
        post($owner, -$job['price'], 'generate', $job['row']['name'], $owner, $id);
    }
}

function executeJob(int $owner, array $body, bool $probe = false): array
{
    check($probe || ($body['owner'] ?? null) === $owner, '账号已切换', 409, 'account');
    $input = $probe
        ? ['kind'=>'probe','prompt'=>'森林中点击 8 只萤火虫','base'=>rules(['op'=>'defaults']),'forced'=>'']
        : ['kind'=>$body['kind'] ?? null,'prompt'=>text($body['prompt'] ?? null, 240),
           'base'=>$body['base'] ?? null,'forced'=>$body['forced'] ?? ''];
    check($probe || in_array($input['kind'], ['create','edit','remix'], true));
    check(in_array($input['forced'], ['','tap','collect','avoid'], true));
    validateGame($input['base']);
    $job = transaction(fn()=>reserve($owner,$body,$input,$probe));
    if (empty($job['replay'])) {
        $usage = ['input'=>null,'output'=>null];
        try {
            $cfg = generate($job['row'], $input, $usage);
            $usage['validated'] = 0;
            validateGame($cfg);
            check(!$input['forced'] || $cfg['mode'] === $input['forced'], '玩法不匹配', 422, 'rules');
            check(!in_array($input['kind'], ['edit','remix'], true) || $cfg != $input['base'], '没有产生修改', 422, 'unchanged');
            $usage['validated'] = 1;
            transaction(fn()=>settle($owner,$job,$usage,$cfg,null,$probe));
        } catch (Throwable $e) {
            $tag = $e instanceof Problem ? $e->tag : 'internal';
            transaction(fn()=>settle($owner,$job,$usage,null,$tag,$probe));
            throw $e;
        }
    }
    return receipt($owner, $job['id']);
}
