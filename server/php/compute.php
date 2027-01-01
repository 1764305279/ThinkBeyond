<?php
declare(strict_types=1);
namespace ThinkBeyond;

function computeConfig(): array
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
    $groups = sql('SELECT * FROM compute_groups ORDER BY id')->fetchAll();
    foreach ($groups as &$group) {
        $account = $byId[$group['account_id']];
        $price = $rules[$group['pricing_id']];
        $group['enabled'] = (bool)$group['enabled'];
        $group += ['account'=>$account['name'],'accountRevision'=>$account['revision'],'pricing'=>$price,
            'price'=>$price['price'],'ready'=>$group['enabled'] && $account['enabled'] && $account['configured'] && $price['enabled']];
    }
    return compact('accounts','pricing','groups');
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

function computeGroupFields(array $body, int $enabled): array
{
    $account = one('SELECT id,enabled FROM compute_accounts WHERE id=?',[number($body['accountId'] ?? null,1)]);
    $pricing = one('SELECT id,enabled FROM compute_pricing WHERE id=?',[number($body['pricingId'] ?? null,1)]);
    check($account && $pricing,'请选择有效的算力账号和计费规则',404);
    check(!$enabled || ($account['enabled'] && $pricing['enabled']),'启用分组前请先启用账号和计费规则');
    return ['account_id'=>$account['id'],'pricing_id'=>$pricing['id'],'upstream'=>modelId($body['upstream'] ?? null),
        'description'=>text($body['description'] ?? '',160,0)];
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
    // Only fixed column names from the helpers above enter the statement.
    $columns = implode('=?,',array_keys($fields)).'=?';
    if ($id) {
        $changed = sql("UPDATE $table SET $columns,revision=revision+1 WHERE id=? AND revision=?",
            [...array_values($fields),$id,$old['revision']]);
        check($changed->rowCount() === 1,$label.'已变更，请刷新',409);
    } else {
        sql("INSERT INTO $table SET $columns,revision=1,created=?",[...array_values($fields),$fields['updated']]);
    }
    audit($actor,($id ? '编辑' : '新增').$label,$name.($enabled ? ' · 启用' : ' · 停用'));
    return ['ok'=>true];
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
