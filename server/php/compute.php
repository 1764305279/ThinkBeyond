<?php
declare(strict_types=1);
namespace ThinkBeyond;

function computeConfig(bool $usage = false): array
{
    $accounts = sql('SELECT id,name,protocol,url,enabled,revision,created,updated,
        CHAR_LENGTH(api_key)>0 configured FROM compute_accounts ORDER BY id')->fetchAll();
    foreach ($accounts as &$entry) {
        $entry['enabled'] = (bool)$entry['enabled'];
        $entry['configured'] = (bool)$entry['configured'];
    }
    $byId = array_column($accounts,null,'id');
    $pricing = sql('SELECT * FROM compute_pricing ORDER BY id')->fetchAll();
    foreach ($pricing as &$rule) {
        $rule['enabled'] = (bool)$rule['enabled'];
    }
    $rules = array_column($pricing,null,'id');
    $members = [];
    foreach (sql('SELECT m.group_id,m.account_id,m.priority,a.revision FROM compute_group_members m
        JOIN compute_accounts a ON a.id=m.account_id ORDER BY m.group_id,m.priority,m.id') as $row) {
        $members[(int)$row['group_id']][] = ['accountId'=>(int)$row['account_id'],'accountRevision'=>(int)$row['revision'],'priority'=>(int)$row['priority']];
    }
    $groups = sql('SELECT * FROM compute_groups ORDER BY id')->fetchAll();
    foreach ($groups as &$group) {
        $account = $byId[$group['account_id']];
        $price = $rules[$group['pricing_id']];
        $group['enabled'] = (bool)$group['enabled'];
        $group['members'] = $members[$group['id']] ?? [];
        $candidates = $group['members'] ? array_column($group['members'],'accountId') : [$group['account_id']];
        $available = array_filter($candidates,fn($id)=>$byId[$id]['enabled'] && $byId[$id]['configured']);
        $group += ['account'=>$account['name'],'accountRevision'=>$account['revision'],'pricing'=>$price,
            'price'=>$price['price'],'ready'=>$group['enabled'] && $available && $price['enabled']];
    }
    unset($group);
    $out = compact('accounts','pricing','groups');
    if ($usage) {
        // A request can try several members or use the same member in several stages.
        $start = today() - 29*86400000;
        $stats = sql('SELECT c.compute_account account,COUNT(*) calls,COUNT(DISTINCT c.job) requests,
            COUNT(IF(c.status=\'success\',1,NULL)) success,COUNT(IF(c.status=\'failed\',1,NULL)) failed,
            CAST(COALESCE(SUM(c.compute_points),0) AS SIGNED) points,
            CAST(COALESCE(SUM(c.input),0) AS SIGNED) input,
            CAST(COALESCE(SUM(c.output),0) AS SIGNED) output,
            MAX(c.started) lastUsed
            FROM calls c WHERE c.started>=? AND c.compute_account IS NOT NULL GROUP BY c.compute_account', [$start])->fetchAll();
        $usage = [];
        foreach ($stats as $row) {
            $usage[(int)$row['account']] = ['calls'=>(int)$row['calls'],'requests'=>(int)$row['requests'],'success'=>(int)$row['success'],
                'failed'=>(int)$row['failed'],'points'=>(int)$row['points'],'input'=>(int)$row['input'],
                'output'=>(int)$row['output'],'lastUsed'=>(int)$row['lastUsed']];
        }
        $out['usage'] = $usage;
    }
    return $out;
}

function computeEndpoint(string $url): string
{
    check(secureUrl($url) && !preg_match('~[?#\s\\\\]~',$url)
        && !in_array(parse_url($url,PHP_URL_PATH),[null,'','/'],true),'自定义接口必须是完整的 HTTPS 地址');
    return $url;
}

function computeAccountFields(array $body, ?array $old): array
{
    $url = computeEndpoint(text($body['url'] ?? null,500));
    $protocol = text($body['protocol'] ?? null,16);
    check(in_array($protocol,['compatible','openai','deepseek'],true),'不支持此接口协议');
    $value = text($body['apiKey'] ?? '',4096,0);
    if ($value === '') {
        check($old && $old['url'] === $url,'首次配置或更换接口地址时请填写密钥');
        return compact('protocol','url');
    }
    check(preg_match('/^[!-~]+$/D',$value),'密钥格式无效');
    return array_combine(['protocol','url','api_key'],[$protocol,$url,$value]);
}

function computePricingFields(array $body): array
{
    $unit = $body['unit'] ?? null;
    $event = $body['billingEvent'] ?? null;
    check(in_array($unit,['call','token'],true),'请选择计费单位');
    check(in_array($event,['success','response'],true),'请选择计费时点');
    $price = number($body['price'] ?? 0,0,100000000);
    $input = number($body['inputRate'] ?? 0,0,100000000);
    $output = number($body['outputRate'] ?? 0,0,100000000);
    check($unit !== 'token' || ($price > 0 && $input+$output > 0),'按 Token 计费请填写费率和单阶段积分上限');
    return ['unit'=>$unit,'billing_event'=>$event,'price'=>$price,'input_rate'=>$input,'output_rate'=>$output];
}

// Ordered members drive dispatch and failover. The primary account stays in compute_groups.account_id
// so existing reports, team revisions and legacy imports keep working unchanged.
function computeMembers(array $body, int $enabled): array
{
    $items = $body['members'] ?? null;
    if (!array_key_exists('members',$body) && isset($body['accountId'])) {
        // A legacy client must not silently drop the other members of a newer group.
        check(!isset($body['id']) || scalar('SELECT COUNT(*) FROM compute_group_members WHERE group_id=?',[$body['id']]) <= 1,
            '请刷新后编辑多成员分组',409);
        $items = [['accountId'=>$body['accountId']]];
    }
    check(is_array($items) && array_is_list($items) && count($items) >= 1 && count($items) <= 8, '请添加一至八个算力账号');
    $ids = [];
    foreach ($items as $item) {
        check(is_array($item), '分组成员格式有误');
        $id = number($item['accountId'] ?? null, 1);
        $account = one('SELECT id,enabled FROM compute_accounts WHERE id=?', [$id]);
        check($account, '请选择有效的算力账号', 404);
        check(!in_array($id, $ids, true), '同一账号不能重复加入分组');
        check(!$enabled || $account['enabled'], '启用分组前请先启用所有成员账号');
        $ids[] = $id;
    }
    return array_map(static fn($id, $index) => ['accountId' => $id, 'priority' => $index], $ids, array_keys($ids));
}

function computeGroupFields(array $body, int $enabled): array
{
    $pricing = one('SELECT id,enabled FROM compute_pricing WHERE id=?',[number($body['pricingId'] ?? null,1)]);
    check($pricing,'请选择有效的计费规则',404);
    check(!$enabled || $pricing['enabled'],'启用分组前请先启用计费规则');
    return ['pricing_id'=>$pricing['id'],'upstream'=>modelId($body['upstream'] ?? null),
        'description'=>text($body['description'] ?? '',160,0)];
}

function saveComputeMembers(int $groupId, array $members): void
{
    sql('DELETE FROM compute_group_members WHERE group_id=?', [$groupId]);
    $time = now();
    foreach ($members as $member) {
        sql('INSERT INTO compute_group_members(group_id,account_id,priority,created,updated) VALUES(?,?,?,?,?)',
            [$groupId,$member['accountId'],$member['priority'],$time,$time]);
    }
}

function saveCompute(string $page, array $body, int $actor): array
{
    [$table,$label] = match ($page) {
        'compute/account'=>['compute_accounts','算力账号'],
        'compute/pricing'=>['compute_pricing','计费规则'],
        'compute/group'=>['compute_groups','算力分组'],
    };
    $id = isset($body['id']) ? number($body['id'],1) : 0;
    $old = $id ? one("SELECT id,revision".($page === 'compute/account' ? ',url' : '')." FROM $table WHERE id=?",[$id]) : null;
    check(!$id || ($old && $old['revision'] === ($body['revision'] ?? null)), $label.'已变更，请刷新',409);
    check($id || !isset($body['revision']), '找不到'.$label,404);
    $name = text($body['name'] ?? null,48);
    check(!one("SELECT id FROM $table WHERE name=? AND id<>?",[$name,$id]),$label.'名称已使用',409);
    $enabled = flag($body['enabled'] ?? null);
    $fields = match ($page) {
        'compute/account'=>computeAccountFields($body,$old),
        'compute/pricing'=>computePricingFields($body),
        'compute/group'=>computeGroupFields($body,$enabled),
    };
    $fields += compact('name','enabled') + ['updated'=>now()];
    $members = $page === 'compute/group' ? computeMembers($body,$enabled) : null;
    if ($members !== null) {
        $fields['account_id'] = $members[0]['accountId'];
    }
    // Only fixed column names from the helpers above enter the statement.
    $columns = implode('=?,',array_keys($fields)).'=?';
    if ($id) {
        $changed = sql("UPDATE $table SET $columns,revision=revision+1 WHERE id=? AND revision=?",
            [...array_values($fields),$id,$old['revision']]);
        check($changed->rowCount() === 1,$label.'已变更，请刷新',409);
    } else {
        sql("INSERT INTO $table SET $columns,revision=1,created=?",[...array_values($fields),$fields['updated']]);
        $id = (int)db()->lastInsertId();
    }
    if ($members !== null) {
        saveComputeMembers($id, $members);
    }
    audit($actor,($id ? '编辑' : '新增').$label,$name.($enabled ? ' · 启用' : ' · 停用'));
    return ['ok'=>true];
}

// Connectivity probe mirroring sub2api's account test: one tiny request, never echoes the key back.
function testComputeAccount(array $body, int $actor): array
{
    $account = one('SELECT id,name,protocol,url,api_key,revision FROM compute_accounts WHERE id=?',
        [number($body['id'] ?? null, 1)]);
    check($account, '找不到算力账号', 404);
    check($account['revision'] === ($body['revision'] ?? null), '账号已变更，请刷新', 409);
    check(secureUrl($account['url']) && $account['api_key'], '账号尚未配置密钥或地址无效', 409);
    $url = computeEndpoint($account['url']);
    $payload = ['model'=>'probe','stream'=>false,'max_tokens'=>1,'messages'=>[['role'=>'user','content'=>'ping']]];
    $curl = curl_init($url);
    $data = '';
    curl_setopt_array($curl, [
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer '.$account['api_key']],
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 20,
        CURLOPT_WRITEFUNCTION => static function ($ch, $part) use (&$data): int {
            if (strlen($data) + strlen($part) > 65536) {
                return 0;
            }
            $data .= $part;
            return strlen($part);
        },
    ]);
    curl_setopt($curl, CURLOPT_POSTFIELDS, encode($payload));
    $started = microtime(true);
    $ok = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $latency = (int)round((microtime(true)-$started)*1000);
    $result = $ok && $status >= 200 && $status < 300;
    audit($actor, '测试算力账号', $account['name'].' #'.$account['id'].' · '.($result ? '成功' : '失败 '.$status));
    return ['success'=>$result, 'message'=>$result ? '连接正常' : "上游返回 HTTP $status", 'latencyMs'=>$latency];
}

function stagePoints(array $rule, array $usage, string $status): ?int
{
    if ($status !== 'success' && !($rule['billing_event'] === 'response' && !empty($usage['complete']))) {
        return 0;
    }
    if ($rule['unit'] === 'call') {
        return $rule['price'];
    }
    foreach (['input','output'] as $field) {
        if (!empty($usage['invalid']) || !is_int($usage[$field] ?? null) || $usage[$field] < 0 || $usage[$field] >= 10000000) {
            return null;
        }
    }
    $total = $usage['input']*$rule['input_rate'] + $usage['output']*$rule['output_rate'];
    return min($rule['price'],intdiv($total+999999,1000000));
}
