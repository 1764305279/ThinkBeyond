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

function provider(string $channel, ?array $payload, array &$usage, ?array $group = null, ?callable $retry = null): array
{
    if ($group) {
        // Ordered members drive dispatch and failover. Fetch the exact approved revisions only at
        // dispatch time. Never put them into the prompt. Drifted or failing members fall through.
        $members = $group['members'] ?: [['accountId'=>$group['account_id'],'accountRevision'=>$group['accountRevision']]];
        $failure = null;
        foreach ($members as $member) {
            $route = one('SELECT protocol,url,api_key FROM compute_accounts WHERE id=? AND revision=? AND enabled=1',
                [$member['accountId'],$member['accountRevision']]);
            if (!$route) {
                continue;
            }
            if ($failure) {
                if ($retry) {
                    $retry($usage,$failure->tag);
                }
                $usage = ['input'=>null,'output'=>null];
            }
            $usage['compute_account'] = (int)$member['accountId'];
            try {
                $result = computeRequest([null,$route['protocol'],computeEndpoint($route['url']),$route['api_key'],null],$payload,$usage);
            } catch (Problem $e) {
                $failure = $e;
                continue;
            }
            return $result;
        }
        throw $failure ?? new Problem(409,'算力账号已变更','stale');
    }
    return computeRequest(channelOptions()[$channel] ?? null,$payload,$usage);
}

function computeRequest(?array $options, ?array $payload, array &$usage): array
{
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

// A complete response can still lack a trustworthy meter. Never turn a missing count into zero.
function readUsage(mixed $meter, array &$usage): void
{
    $u = is_array($meter) ? $meter : [];
    $details = $u['prompt_tokens_details'] ?? [];
    $counts = ['input'=>$u['prompt_tokens'] ?? null, 'output'=>$u['completion_tokens'] ?? null,
        'read'=>$details['cached_tokens'] ?? $u['prompt_cache_hit_tokens'] ?? null,
        'write'=>$details['cache_write_tokens'] ?? $u['cache_creation_input_tokens'] ?? null];
    $bad = false;
    foreach ($counts as $key=>$value) {
        if ($value !== null && (!is_int($value) || $value < 0 || $value >= 10000000)) {
            $bad = true;
            $value = null;
        }
        $usage[$key] = $value;
    }
    $input = $usage['input'];
    $output = $usage['output'];
    $read = $usage['read'] ?? 0;
    $reasoning = $u['completion_tokens_details']['reasoning_tokens'] ?? 0;
    $bad = $bad || !is_array($details) || !is_int($reasoning) || $reasoning < 0 || $reasoning > ($output ?? 0)
        || (isset($u['total_tokens']) && $u['total_tokens'] !== $input + $output)
        || (isset($u['prompt_cache_hit_tokens']) && $u['prompt_cache_hit_tokens'] !== $read)
        || (isset($u['prompt_cache_miss_tokens']) && $u['prompt_cache_miss_tokens'] !== $input - $read)
        || (isset($u['cache_creation_input_tokens']) && $u['cache_creation_input_tokens'] !== $usage['write'])
        || $read + ($usage['write'] ?? 0) > ($input ?? 0);
    $usage['inconsistent'] = $bad;
    $usage['invalid'] = $bad || $input === null || $output === null;
}

function generate(array $model, array $input, array &$usage, ?callable $retry = null): array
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
    $result = provider($model['channel'],generationPayload($model,$input),$usage,$model['group'] ?? null,$retry);
    readUsage($result['usage'] ?? null,$usage);
    foreach (['id','model'] as $field) {
        $v = $result[$field] ?? '';
        if (is_string($v) && preg_match('~^[\w./:+-]{1,100}$~D', $v)) {
            $usage['response_'.$field] = $v;
        }
    }
    $choice = $result['choices'][0] ?? null;
    $usage['structured'] = 0;
    check(($choice['finish_reason'] ?? null) === 'stop' && is_string($choice['message']['content'] ?? null)
        && empty($choice['message']['refusal']) && !isset($choice['message']['tool_calls']) && !isset($choice['message']['function_call']),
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
    sql('DELETE FROM risk_decisions WHERE created<?',[now()-30*86400000]);
    $cutoff = now() - 240000;
    sql("UPDATE calls c JOIN jobs j ON j.id=c.job SET c.status='failed',c.reason='interrupted'
        WHERE j.status='pending' AND c.status='pending' AND j.created<?", [$cutoff]);
    sql("UPDATE jobs SET status='failed',reason='interrupted' WHERE status='pending' AND created<?", [$cutoff]);
}

const GAME_FIELDS = ['theme','mode','time','target','lives','speed','item'];

function classifyRequest(array $input): array
{
    $guided = !empty($input['guided']);
    $kind = $input['kind'];
    $scope = $guided ? 'edit' : $kind;
    $fallback = ['kind'=>$kind,'status'=>'clarify','reason'=>'classification_unavailable',
        'fields'=>[],'cfg'=>null,'message'=>'暂时无法判断用途，请重新描述游戏规则。'];
    try {
        $decision = rules(['op'=>'classify','text'=>$input['prompt'],'old'=>$input['base'],
            'kind'=>$scope,'forced'=>$guided ? null : ($input['forced'] ?: null)]);
        $fields = $decision['fields'] ?? null;
        if (($decision['kind'] ?? null) !== $scope || !is_array($fields) || !array_is_list($fields)
            || array_diff($fields,GAME_FIELDS)) {
            return $fallback;
        }
        if ($guided && array_intersect(['mode','theme','item'],$fields)) {
            return ['reason'=>'preset_conflict','message'=>'补充想法与所选分类或风格冲突，请调整选项。'] + $fallback;
        }
        $decision['kind'] = $kind;
        $cfg = $decision['cfg'] ?? null;
        switch ($decision['status'] ?? '') {
            case 'cloud':
                return ($decision['reason'] ?? null) === 'balance' && $fields && $cfg === null
                    && ($kind === 'create' || $input['base'])
                    && (!in_array('mode',$fields,true) || in_array($decision['required_mode'] ?? null,['tap','collect','avoid'],true))
                    ? $decision : $fallback;
            case 'local':
            case 'confirm':
                validateGame($cfg);
                return $decision;
            case 'reject':
            case 'clarify':
            case 'unsupported':
                return $cfg === null ? $decision : $fallback;
        }
    } catch (Throwable) {
        return $fallback;
    }
    return $fallback;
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
    // New jobs use GameSpec order. Also recognise original PHP model, PHP team and SQLite receipts.
    $hash = fn($value)=>hash('sha256',encode([$selection,$revision,$value]));
    $canonical = $input;
    if ($input['base'] !== null) {
        $canonical['base'] = array_replace(array_fill_keys(GAME_FIELDS,null),$input['base']);
    }
    $fingerprint = $hash($canonical);
    $old = one('SELECT id,fingerprint FROM jobs WHERE owner=? AND request=?', [$owner,$request]);
    if ($old) {
        $legacy = $input;
        if ($teamId !== null && $legacy['base'] !== null) {
            ksort($legacy['base']);
        }
        if (!array_key_exists('base',$body) && !$probe) {
            unset($legacy['base']);
        }
        check(in_array($old['fingerprint'],[$fingerprint,$hash($input),$hash($legacy)],true), '请求编号已使用', 409);
        return ['id'=>$old['id'], 'replay'=>true];
    }
    check(rules(['op'=>'decodeWater','text'=>$input['prompt'],'old'=>null,'forced'=>false]) === null,
        '挖土引水请使用本地规则。');
    $user = account($owner);
    check($user && $user['enabled'] && (!$probe || $user['role'] === 'admin'), '无权限', 403);
    $time = now();
    $decision = null;
    if (!$probe) {
        [$policy,$member,$rule] = riskContext($owner);
        $decision = classifyRequest($input);
        if ($decision['status'] !== 'cloud') {
            return ['decision'=>observeRisk($owner,$request,$decision,$policy,$member,$time)];
        }
        if ($teamId !== null) {
            $team = resolveTeam($teamId,$revision);
        }
        if ($input['kind'] === 'create' && empty($input['guided'])) {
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
    if (!$probe) {
        authorizeRisk($member,$rule,$input,$row,$time);
    }
    $price = $probe ? 0 : ($team['public']['price'] ?? $row['price']);
    check($user['balance'] - $user['held'] >= $price, '积分不足', 409, 'balance');
    check(!one("SELECT id FROM jobs WHERE owner=? AND status='pending'", [$owner])
        && scalar("SELECT COUNT(*) FROM jobs WHERE status='pending'") < 12, '已有任务生成中', 409, 'busy');
    check(scalar('SELECT COUNT(*) FROM jobs WHERE owner=? AND created>=?', [$owner,$time-60000]) < 10,
        '操作过于频繁', 429, 'limited');
    check($probe || scalar("SELECT COUNT(*) FROM jobs WHERE owner=? AND kind<>'probe' AND created>?", [$owner,$time-60000]) < $rule['minute'],
        '已达账号每分钟生成上限',429,'limited');
    check($probe || scalar("SELECT COUNT(*) FROM jobs WHERE owner=? AND kind<>'probe' AND created>=?", [$owner,today()]) < min($cfg['daily'],$rule['daily']),
        '已达今日调用上限', 429, 'daily');
    $name = $team['public']['name'] ?? $row['name'];
    $stages = $team['stages'] ?? [null];
    sql("INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,quote_revision,team,team_revision,policy_revision,policy_group)
        VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,?)", [$owner,$request,$fingerprint,$input['kind'],$row['id'],$name,
            $groups ? 'compute:'.$groups[0]['id'] : $row['channel'],$groups[0]['upstream'] ?? $row['upstream'],
            $price,$time,$row['revision'],$teamId,$team['public']['revision'] ?? null,
            $policy['revision'] ?? null,$member['risk_group'] ?? null]);
    $id = (int)db()->lastInsertId();
    $stage = $stages[0] ? $input + ['agent'=>$stages[0],'fields'=>$decision['fields']] : $input;
    $call = startCall($id,1,$owner,$row,$stage,$groups[0] ?? null);
    if ($probe) {
        audit($owner, '测试渠道', $row['name']." #$id");
    }
    return compact('id','time','price','row','name','stages','groups','input','decision','call','teamId','revision');
}

function startCall(int $id, int $attempt, int $owner, array $row, array $stage, ?array $group): array
{
    if ($group) {
        $row['channel'] = 'compute:'.$group['id'];
        $row['upstream'] = $group['upstream'];
        $row['group'] = $group;
    }
    $purchase = $group ? null : currentPrice($row);
    $started = now();
    [$cap,$revision] = reserveBudget($owner,$row,$stage,$purchase,$started);
    sql("INSERT INTO calls(job,attempt,started,status,purchase,currency,agent_role,compute_group,compute_upstream,compute_rule,reserved_pico,budget_revision)
        VALUES(?,?,?,'pending',?,?,?,?,?,?,?,?)",
        [$id,$attempt,$started,$purchase['id'] ?? null,$purchase['terms']['currency'] ?? null,$stage['agent']['id'] ?? null,
         $group['id'] ?? null,$group['upstream'] ?? null,$group ? encode($group['pricing']) : null,$cap,$revision]);
    return compact('id','attempt','purchase','started','row','cap');
}

function finishCall(array $call, array $usage, ?string $reason): void
{
    $status = $reason === null ? 'success' : 'failed';
    [$cost,$posted,$anomaly] = settle($call['purchase']['terms'] ?? null,$usage,$status,$call['cap']);
    $rule = $call['row']['group']['pricing'] ?? null;
    $points = $rule ? stagePoints($rule,$usage,$status) : null;
    sql("UPDATE calls SET status=?,reason=?,duration=?,input=?,output=?,connected=?,structured=?,validated=?,
        cache_read=?,cache_write=?,response_model=?,response_id=?,usage_invalid=?,cost_pico=?,posted_pico=?,anomaly=?,compute_points=?,compute_account=?
        WHERE job=? AND attempt=? AND status='pending'",
        [$status,$reason,now()-$call['started'],$usage['input'],$usage['output'],$usage['connected'] ?? null,$usage['structured'] ?? null,
        $usage['validated'] ?? null,$usage['read'] ?? null,$usage['write'] ?? null,$usage['response_model'] ?? null,
        $usage['response_id'] ?? null,(int)($usage['invalid'] ?? false),$cost,$posted,$anomaly,$points,$usage['compute_account'] ?? null,$call['id'],$call['attempt']]);
}

function checkActiveTeam(int $owner, array $job): void
{
    check(account($owner)['enabled'],'账号已停用',403,'disabled');
    if ($job['teamId'] !== null) {
        check(settings()['online'],'生成服务暂停',503,'paused');
        $team = resolveTeam($job['teamId'],$job['revision']);
        [, $member,$rule] = riskContext($owner);
        authorizeRisk($member,$rule,$job['input'],$team['model'],now());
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
    if ($input['base'] !== null) {
        validateGame($input['base']);
    }
    if (!$probe) {
        check(!array_diff(array_keys($body),['team','model','request','revision','prompt','base','owner','kind','forced','guided']),
            '含有未开放的请求参数');
        if (array_key_exists('guided',$body)) {
            check($body['guided'] === true && $input['kind'] === 'create' && ($input['base']['mode'] ?? null) === $input['forced'],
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
                    $call = transaction(function () use ($owner,$job,$index,$stage,$nextAttempt) {
                        checkActiveTeam($owner,$job);
                        return startCall($job['id'],$nextAttempt,$owner,$job['row'],$stage,$job['groups'][$index] ?? null);
                    });
                }
            }
            // Close one actual dispatch and open its replacement together, under the same job hold.
            $retry = function (array $failed, string $reason) use (&$call,$owner,$job,$stage) {
                $call = transaction(function () use ($call,$failed,$reason,$owner,$job,$stage) {
                    checkActiveTeam($owner,$job);
                    finishCall($call,$failed,$reason);
                    return startCall($job['id'],$call['attempt']+1,$owner,$job['row'],$stage,$call['row']['group']);
                });
            };
            $cfg = generate($call['row'],$stage,$usage,$retry);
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
                $nextAttempt = $call['attempt']+1;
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
