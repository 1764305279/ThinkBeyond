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
        check(count($cfg) === 7 && in_array($cfg['mode'] ?? null, ['collect','avoid','tap'], true)
            && is_int($cfg['target'] ?? null) && $cfg['target'] >= 1 && $cfg['target'] <= 50
            && !array_diff(array_keys($cfg), ['theme','mode','time','target','lives','speed','item']),
            '生成结果不符合游戏规则', 422, 'rules');
    }
    $op = match ($cfg['mode'] ?? '') {
        'scene' => 'validateScene', 'scene3d' => 'validate3d', default => 'validate',
    };
    rules(compact('op','cfg'));
}

function provider(string $channel, ?array $payload, array &$usage, ?array $group = null): array
{
    if ($group) {
        // Fetch the exact approved revision only at dispatch time. Never put it into the prompt.
        $route = one('SELECT protocol,url,api_key FROM compute_accounts WHERE id=? AND revision=? AND enabled=1',
            [$group['account_id'],$group['accountRevision']]);
        check($route,'算力账号已变更',409,'stale');
        $options = [null,$route['protocol'],computeEndpoint($route['url']),$route['api_key'],null];
    } else {
        $options = channelOptions()[$channel] ?? null;
    }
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
        $result = rules(['op'=>'decode','text'=>$input['prompt'],'old'=>$input['base'],'forced'=>!empty($input['guided']) ? null : ($input['forced'] ?: null)]);
        $usage['structured'] = 1;
        if (isset($model['group'])) {
            // Demo has no upstream meter. Use deterministic synthetic counts only for group pricing.
            $usage['input'] = 100;
            $usage['output'] = 20;
            $usage['complete'] = true;
        }
        return $result['cfg'] ?? $result;
    }
    $instruction = '只输出一个游戏规则 JSON 对象。沿用 base 七个字段 theme、mode、time、target、lives、speed、item，'
        .'遵守 forced 指定的玩法。无法用七字段表达时只返回 {"unsupported":true}。不输出代码或说明。';
    if (isset($input['agent'])) {
        $instruction .= '按 agent 的职位和技能给出完整方案。只可改动 fields 中的字段。proposal 是上一个职位的候选方案，负责人最终复核。不可执行工具。';
    }
    $result = provider($model['channel'], [
        'model'=>$model['upstream'], 'stream'=>false, 'response_format'=>['type'=>'json_object'],
        'messages'=>[['role'=>'system','content'=>$instruction], ['role'=>'user','content'=>encode($input)]],
    ], $usage, $model['group'] ?? null);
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
    // Up to four sequential provider calls, each with a 45 second timeout.
    $cutoff = now() - 240000;
    sql("UPDATE calls c JOIN jobs j ON j.id=c.job SET c.status='failed',c.reason='interrupted'
        WHERE j.status='pending' AND c.status='pending' AND j.created<?", [$cutoff]);
    sql("UPDATE jobs SET status='failed',reason='interrupted' WHERE status='pending' AND created<?", [$cutoff]);
}

function reserve(int $owner, array $body, array $input, bool $probe): array
{
    expireJobs();
    $request = requestId($body['request'] ?? null);
    $team = null;
    $teamId = null;
    if (array_key_exists('team',$body)) {
        check(!$probe && !array_key_exists('model',$body) && is_string($body['revision'] ?? null),
            '请仅提交所选团队及其版本');
        $teamId = number($body['team'],1);
        $revision = $body['revision'];
        $selection = ['team',$teamId];
    } else {
        $selection = number($body['model'] ?? null,1);
        $revision = number($body['revision'] ?? null,1);
    }
    $canonical = $input;
    if ($teamId !== null) {
        ksort($canonical['base']);
    }
    $fingerprint = hash('sha256', encode([$selection,$revision,$canonical]));
    $old = one('SELECT id,fingerprint FROM jobs WHERE owner=? AND request=?', [$owner,$request]);
    if ($old) {
        check($fingerprint === $old['fingerprint'], '请求编号已使用', 409);
        return ['id'=>$old['id'], 'replay'=>true];
    }
    check(rules(['op'=>'decodeWater','text'=>$input['prompt'],'old'=>null,'forced'=>false]) === null,
        '挖土引水请使用本地规则。');
    $user = account($owner);
    check($user && $user['enabled'] && (!$probe || $user['role'] === 'admin'), '无权限', 403);
    $decision = null;
    if ($teamId !== null) {
        $guided = !empty($input['guided']);
        $decision = rules(['op'=>'classify','text'=>$input['prompt'],'old'=>$input['base'],
            'kind'=>$guided ? 'edit' : $input['kind'],'forced'=>$guided ? null : ($input['forced'] ?: null)]);
        $decision['kind'] = $input['kind'];
        check(!$guided || !array_intersect(['mode','theme','item'],$decision['fields']),
            '补充想法与所选分类或风格冲突',422,'rules');
        if ($decision['status'] !== 'cloud') {
            return compact('decision');
        }
        check($decision['reason'] === 'balance' && !empty($decision['fields']),'请重新描述游戏规则',422,'rules');
        $team = resolveTeam($teamId,$revision);
        if ($input['kind'] === 'create' && !$guided) {
            $input['base'] = rules(['op'=>'defaults']);
        }
    }
    $cfg = settings();
    check($probe || $cfg['online'], '生成服务暂停', 503, 'paused');
    $row = $team['model'] ?? one('SELECT * FROM models WHERE id=?', [$selection]);
    $groups = $team['groups'] ?? [];
    $channel = $row ? channels()[$row['channel']] ?? null : null;
    check($groups || ($channel && ($probe ? $channel['configured'] : $row['enabled'] && $channel['ready'])), '模型不可用', 409, 'unavailable');
    check($team || $revision === $row['revision'], '价格已变动，请确认后重试', 409, 'stale');
    $price = $probe ? 0 : ($team['public']['price'] ?? $row['price']);
    check($user['balance'] - $user['held'] >= $price, '积分不足', 409, 'balance');
    check(!one("SELECT id FROM jobs WHERE owner=? AND status='pending'", [$owner])
        && scalar("SELECT COUNT(*) FROM jobs WHERE status='pending'") < 12, '已有任务生成中', 409, 'busy');
    $time = now();
    check(scalar('SELECT COUNT(*) FROM jobs WHERE owner=? AND created>=?', [$owner,$time-60000]) < 10,
        '操作过于频繁', 429, 'limited');
    check($probe || scalar("SELECT COUNT(*) FROM jobs WHERE owner=? AND kind<>'probe' AND created>=?", [$owner,today()]) < $cfg['daily'],
        '已达今日调用上限', 429, 'daily');
    $name = $team['public']['name'] ?? $row['name'];
    $stages = $team['stages'] ?? [null];
    sql("INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,quote_revision,team,team_revision)
        VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?,?,?)", [$owner,$request,$fingerprint,$input['kind'],$row['id'],$name,
            $groups ? 'compute:'.$groups[0]['id'] : $row['channel'],$groups[0]['upstream'] ?? $row['upstream'],
            $price,$time,$row['revision'],$teamId,$team['public']['revision'] ?? null]);
    $id = (int)db()->lastInsertId();
    $call = startCall($id,1,$row,$stages[0],$groups[0] ?? null);
    if ($probe) {
        audit($owner, '测试渠道', $row['name']." #$id");
    }
    return compact('id','time','price','row','name','stages','groups','input','decision','call','teamId','revision');
}

function startCall(int $id, int $attempt, array $row, ?array $agent, ?array $group): array
{
    if ($group) {
        $row['channel'] = 'compute:'.$group['id'];
        $row['upstream'] = $group['upstream'];
        $row['group'] = $group;
    }
    $purchase = $group ? null : currentPrice($row);
    $started = now();
    sql("INSERT INTO calls(job,attempt,started,status,purchase,currency,agent_role,compute_group,compute_upstream,compute_rule)
        VALUES(?,?,?,'pending',?,?,?,?,?,?)",
        [$id,$attempt,$started,$purchase['id'] ?? null,$purchase['terms']['currency'] ?? null,$agent['id'] ?? null,
         $group['id'] ?? null,$group['upstream'] ?? null,$group ? encode($group['pricing']) : null]);
    return compact('id','attempt','purchase','started','row');
}

function finishCall(array $call, array $usage, ?string $reason): void
{
    $status = $reason === null ? 'success' : 'failed';
    $cost = estimate($call['purchase']['terms'] ?? null, $usage, $status);
    $rule = $call['row']['group']['pricing'] ?? null;
    $points = $rule ? stagePoints($rule,$usage,$status) : null;
    sql("UPDATE calls SET status=?,reason=?,duration=?,input=?,output=?,connected=?,structured=?,validated=?,
        cache_read=?,cache_write=?,response_model=?,response_id=?,usage_invalid=?,cost_pico=?,compute_points=?
        WHERE job=? AND attempt=? AND status='pending'",
        [$status,$reason,now()-$call['started'],$usage['input'],$usage['output'],$usage['connected'] ?? null,$usage['structured'] ?? null,
        $usage['validated'] ?? null,$usage['read'] ?? null,$usage['write'] ?? null,$usage['response_model'] ?? null,
        $usage['response_id'] ?? null,(int)($usage['invalid'] ?? false),$cost,$points,$call['id'],$call['attempt']]);
}

function checkActiveTeam(int $owner, array $job): void
{
    check(account($owner)['enabled'],'账号已停用',403,'disabled');
    if ($job['teamId'] !== null) {
        check(settings()['online'],'生成服务暂停',503,'paused');
        resolveTeam($job['teamId'],$job['revision']);
    }
    check(one("SELECT id FROM jobs WHERE id=? AND status='pending'",[$job['id']]),'任务已中断',409,'interrupted');
}

function validateProposal(array $cfg, array $input, ?array $decision): void
{
    validateGame($cfg);
    check(!$input['forced'] || $cfg['mode'] === $input['forced'], '玩法不匹配', 422, 'rules');
    $base = $input['base'];
    if ($decision) {
        check(empty($decision['required_mode']) || $cfg['mode'] === $decision['required_mode'], '未保留指定玩法',422,'rules');
        if (!empty($input['guided'])) {
            check($cfg['theme'] === $base['theme'] && $cfg['item'] === $base['item']
                && ($cfg['mode'] !== 'avoid' || $cfg['target'] === $base['target']), '生成结果与所选模板冲突',422,'rules');
        }
        foreach ($base as $field=>$value) {
            check(in_array($field,$decision['fields'],true) || $cfg[$field] === $value,'生成结果包含未要求的改动',422,'rules');
        }
    }
    if (in_array($input['kind'],['edit','remix'],true)) {
        if ($cfg['mode'] === 'avoid') {
            unset($cfg['target'],$cfg['item'],$base['target'],$base['item']);
        }
        check($cfg != $base,'没有产生修改',422,'unchanged');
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
    if (array_key_exists('team',$body)) {
        check(!array_diff(array_keys($body),['team','request','revision','prompt','base','owner','kind','forced','guided']),
            '含有未开放的请求参数');
        if (array_key_exists('guided',$body)) {
            check($body['guided'] === true && $input['kind'] === 'create' && $input['base']['mode'] === $input['forced'],
                '请使用与模板一致的玩法');
            $input['guided'] = true;
        }
    }
    $job = transaction(fn()=>reserve($owner,$body,$input,$probe));
    if (!empty($job['replay'])) {
        return receipt($owner,$job['id']);
    }
    if (!isset($job['id'])) {
        return $job['decision'];
    }
    $call = $job['call'];
    $input = $job['input'];
    $cfg = null;
    $charge = $job['groups'] ? 0 : $job['price'];
    try {
        foreach ($job['stages'] as $index=>$agent) {
            $usage = ['input'=>null,'output'=>null];
            $stage = $input;
            if ($agent) {
                $stage['agent'] = $agent;
                $stage['fields'] = $job['decision']['fields'];
                if ($index > 0) {
                    $stage['proposal'] = $cfg;
                    $call = transaction(function () use ($owner,$job,$index,$agent) {
                        checkActiveTeam($owner,$job);
                        return startCall($job['id'],$index+1,$job['row'],$agent,$job['groups'][$index] ?? null);
                    });
                }
            }
            $cfg = generate($call['row'],$stage,$usage);
            $usage['validated'] = 0;
            validateProposal($cfg,$input,$job['decision']);
            $usage['validated'] = 1;
            if ($job['groups']) {
                $points = stagePoints($job['groups'][$index]['pricing'],$usage,'success');
                check($points !== null,'上游未提供有效的 Token 用量',502,'usage');
                $charge += $points;
            }
            if ($index+1 < count($job['stages'])) {
                transaction(fn()=>finishCall($call,$usage,null));
                $call = null;
            }
        }
        transaction(function () use ($owner,$job,$cfg,$usage,$call,$probe,$charge) {
            checkActiveTeam($owner,$job);
            $changed = sql("UPDATE jobs SET status='success',result=?,price=?,duration=?,input=?,output=? WHERE id=? AND status='pending'",
                [encode($cfg),$charge,now()-$job['time'],$usage['input'],$usage['output'],$job['id']])->rowCount();
            check($changed === 1,'任务已中断',409,'interrupted');
            finishCall($call,$usage,null);
            if (!$probe) {
                post($owner,-$charge,'generate',$job['name'],$owner,$job['id']);
            }
        });
    } catch (Throwable $e) {
        $tag = $e instanceof Problem ? $e->tag : 'internal';
        transaction(function () use ($job,$call,$usage,$tag) {
            sql("UPDATE jobs SET status='failed',reason=?,duration=?,input=?,output=? WHERE id=? AND status='pending'",
                [$tag,now()-$job['time'],$usage['input'],$usage['output'],$job['id']]);
            if ($call) {
                finishCall($call,$usage,$tag);
            }
        });
        throw $e;
    }
    return receipt($owner,$job['id']);
}
