<?php
declare(strict_types=1);
namespace ThinkBeyond;

const GENERATION_OUTPUT_LIMIT = 1024;

// Both reservation and dispatch must use exactly the same encoded body.
function generationPayload(array $model, array $input): array
{
    $group = $model['group'] ?? null;
    $protocol = $group
        ? scalar('SELECT protocol FROM compute_accounts WHERE id=? AND revision=?',[$group['account_id'],$group['accountRevision']])
        : (channelOptions()[$model['channel']][1] ?? null);
    $instruction = '只输出一个游戏规则 JSON 对象。沿用 base 七个字段 theme、mode、time、target、lives、speed、item，'
        .'遵守 forced 指定的玩法。无法用七字段表达时只返回 {"unsupported":true}。不输出代码或说明。';
    if (isset($input['agent'])) {
        $instruction .= '按 agent 的职位和技能给出完整方案。只可改动 fields 中的字段。proposal 是上一个职位的候选方案，负责人最终复核。不可执行工具。';
    }
    $limits = $protocol === 'openai' ? ['max_completion_tokens'=>GENERATION_OUTPUT_LIMIT,'store'=>false]
        : ['max_tokens'=>GENERATION_OUTPUT_LIMIT];
    return $limits + [
        'model'=>$model['upstream'], 'stream'=>false, 'response_format'=>['type'=>'json_object'],
        'messages'=>[['role'=>'system','content'=>$instruction], ['role'=>'user','content'=>encode($input)]],
    ];
}

function channelOptions(): array
{
    if (demo()) {
        return ['sandbox' => ['本机模拟', 'sandbox', null, null, null, true]];
    }
    $list = [
        'openai' => ['OpenAI', 'openai', 'https://api.openai.com/v1/chat/completions',
            getenv('WEFT_OPENAI_KEY'), 'https://api.openai.com/v1/models', true],
        'deepseek' => ['DeepSeek', 'deepseek', 'https://api.deepseek.com/chat/completions',
            getenv('WEFT_DEEPSEEK_KEY'), 'https://api.deepseek.com/models', true],
        'compatible' => ['兼容接口', 'compatible', getenv('WEFT_COMPAT_URL'),
            getenv('WEFT_COMPAT_KEY'), getenv('WEFT_COMPAT_MODELS_URL'), true],
    ];
    foreach (array_filter(array_map('trim', explode(',', getenv('WEFT_CHANNELS') ?: ''))) as $id) {
        check(preg_match('/^[a-z][a-z0-9_]{0,23}$/D', $id) && !isset($list[$id]), '渠道设置有误', 503);
        $prefix = 'WEFT_CHANNEL_' . strtoupper($id) . '_';
        $list[$id] = [getenv($prefix.'NAME') ?: $id, getenv($prefix.'PROTOCOL') ?: 'compatible',
            getenv($prefix.'URL'), getenv($prefix.'KEY'), getenv($prefix.'MODELS_URL'), false];
    }
    return $list;
}

function secureUrl(mixed $url): bool
{
    if (!is_string($url) || !filter_var($url, FILTER_VALIDATE_URL)) {
        return false;
    }
    $parts = parse_url($url);
    return ($parts['scheme'] ?? null) === 'https' && !isset($parts['user']) && !isset($parts['fragment']);
}

function channels(): array
{
    $out = [];
    foreach (channelOptions() as $id => [$name,$protocol,$url,$key,$directory,$default]) {
        $row = one('SELECT * FROM channel_state WHERE id=?', [$id]);
        $enabled = (bool)($row['enabled'] ?? $default);
        $configured = demo() || ($key && secureUrl($url));
        $last = one("SELECT j.status,j.reason,j.created,c.connected,c.structured,c.validated,
            IF(c.id IS NULL,NULL,c.input IS NOT NULL AND c.output IS NOT NULL AND COALESCE(c.usage_invalid,0)=0) metered
            FROM jobs j LEFT JOIN calls c ON c.job=j.id AND c.attempt=1 WHERE j.channel=? ORDER BY j.id DESC LIMIT 1", [$id]);
        $out[$id] = compact('id','name','protocol','enabled','configured','last') + [
            'hint' => demo() ? '本机模拟，不访问外部渠道' : ($configured ? '已配置' : '待配置'),
            'ready' => $configured && $enabled, 'revision' => $row['revision'] ?? 0,
        ];
    }
    return $out;
}

function changeChannel(array $body, int $actor): array
{
    $id = text($body['id'] ?? $body['channel'] ?? null, 24);
    $state = channels()[$id] ?? null;
    check($state && $state['revision'] === ($body['revision'] ?? null), '渠道已改变，请刷新', 409);
    $enabled = flag($body['enabled'] ?? null);
    check(!$enabled || $state['configured'], '请先配置渠道');
    sql('INSERT INTO channel_state(id,enabled,revision) VALUES(?,?,1) ON DUPLICATE KEY UPDATE enabled=?,revision=revision+1',
        [$id, $enabled, $enabled]);
    audit($actor, $enabled ? '启用渠道' : '停用渠道', $id);
    return ['ok' => true];
}

function modelId(mixed $id): string
{
    check(is_string($id) && preg_match('~^[A-Za-z0-9][A-Za-z0-9_./:+-]{0,99}$~D', $id), '模型 ID 无效');
    return $id;
}

function saveModel(array $body, ?int $actor): array
{
    $id = number($body['id'] ?? 0);
    $old = $id ? one('SELECT * FROM models WHERE id=?', [$id]) : null;
    check(!$id || ($old && $old['revision'] === ($body['revision'] ?? null)), '模型已改变，请刷新', 409);
    $name = text($body['name'] ?? null, 32);
    $channel = text($body['channel'] ?? null, 24);
    check(isset(channelOptions()[$channel]), '渠道无效');
    $upstream = modelId($body['upstream'] ?? null);
    $price = number($body['price'] ?? null, 0, 100000);
    $values = [$name, $channel, $upstream, text($body['description'] ?? '', 100, 0), $price, flag($body['enabled'] ?? null)];
    check(!one('SELECT id FROM models WHERE (name=? OR (channel=? AND upstream=?)) AND id<>?',
        [$name,$channel,$upstream,$id]), '模型名称或上游 ID 已存在', 409);
    if ($old) {
        sql('UPDATE models SET name=?,channel=?,upstream=?,description=?,price=?,enabled=?,revision=revision+1 WHERE id=?',
            [...$values, $id]);
    } else {
        sql('INSERT INTO models(name,channel,upstream,description,price,enabled) VALUES(?,?,?,?,?,?)', $values);
        $id = (int)db()->lastInsertId();
    }
    sql('INSERT INTO retail_quotes(model,revision,price,channel,upstream) VALUES(?,?,?,?,?)',
        [$id, ($old['revision'] ?? 0)+1, $price, $channel, $upstream]);
    if ($actor) {
        audit($actor, $old ? '更新模型' : '新增模型', "$name · $channel · $upstream · $price 积分");
    }
    return ['ok' => true];
}

function importModels(array $body, ?int $actor): array
{
    $channel = text($body['channel'] ?? null, 24);
    $items = $body['items'] ?? null;
    check(isset(channelOptions()[$channel]) && is_array($items) && array_is_list($items) && count($items) >= 1 && count($items) <= 50);
    $names = $ids = $rows = [];
    foreach (sql('SELECT * FROM models') as $model) {
        $names[mb_strtolower($model['name'])] = true;
        if ($model['channel'] === $channel) {
            $ids[$model['upstream']] = $model['name'];
        }
    }
    foreach ($items as $item) {
        $upstream = modelId($item['upstream'] ?? null);
        $skip = isset($ids[$upstream]);
        if ($skip) {
            $name = $ids[$upstream];
        } else {
            $base = $name = !empty($item['name']) ? text($item['name'], 32) : mb_substr($upstream, 0, 32);
            for ($i = 1; isset($names[mb_strtolower($name)]); $i++) {
                $suffix = ' · ' . $channel . ($i === 1 ? '' : "-$i");
                $name = mb_substr($base, 0, 32 - mb_strlen($suffix)) . $suffix;
            }
            $ids[$upstream] = $name;
            $names[mb_strtolower($name)] = true;
            if ($actor) {
                saveModel(compact('channel','name','upstream') + ['price'=>1,'enabled'=>false], $actor);
            }
        }
        $rows[] = compact('name','upstream','skip');
    }
    return compact('rows');
}

function currentPrice(array $model): ?array
{
    $p = one('SELECT id,terms,created FROM purchase_prices WHERE model=? AND channel=? AND upstream=? ORDER BY id DESC LIMIT 1',
        [$model['id'], $model['channel'], $model['upstream']]);
    if ($p) {
        $p['terms'] = json_decode($p['terms'], true, 32, JSON_THROW_ON_ERROR);
    }
    return $p;
}

function rate(mixed $value): string
{
    check(is_string($value) && preg_match('/^\d{1,9}(?:\.\d{1,6})?$/D', $value), '请输入最多 9 位整数和 6 位小数的非负单价');
    return $value;
}

function amount(?string $value): ?string
{
    return $value === null ? null : rtrim(rtrim(bcdiv($value, '1000000000000', 12), '0'), '.');
}

function estimate(?array $terms, array $usage, string $status): ?string
{
    if (!$terms) {
        return null;
    }
    if ($terms['unit'] === 'call') {
        if ($terms['event'] === 'response' && empty($usage['complete'])) {
            return null;
        }
        return $terms['event'] === 'success' && $status !== 'success'
            ? '0' : bcmul($terms['perCall'], '1000000000000', 0);
    }
    if (!empty($usage['invalid']) || !isset($usage['input'], $usage['output'])
        || (isset($terms['read']) && !isset($usage['read'])) || (isset($terms['write']) && !isset($usage['write']))) {
        return null;
    }
    $usage['input'] -= ($usage['read'] ?? 0) + ($usage['write'] ?? 0);
    if ($usage['input'] < 0) {
        return null;
    }
    $cost = '0';
    foreach (['input','output','read','write'] as $field) {
        $unit = bcmul($terms[$field] ?? $terms['input'], '1000000', 0);
        $cost = bcadd($cost, bcmul((string)($usage[$field] ?? 0), $unit, 0), 0);
    }
    return $cost;
}

function quote(?array $terms): ?array
{
    if (!$terms) {
        return null;
    }
    $sample = ['input'=>4000,'output'=>600,'read'=>3000,'write'=>0,'complete'=>true];
    $success = estimate($terms, $sample, 'success');
    return ['currency'=>$terms['currency'], 'success'=>amount($success),
        'failed'=>amount(estimate($terms, $sample, 'failed')), 'thousand'=>amount(bcmul($success, '1000', 0))];
}

function pricing(array $body, ?int $actor): array
{
    $model = one('SELECT * FROM models WHERE id=?', [number($body['model'] ?? null, 1)]);
    check($model && $model['revision'] === ($body['revision'] ?? null), '模型版本已变动', 409);
    $old = currentPrice($model);
    check(($old['id'] ?? null) === ($body['previous'] ?? null), '采购价已变动', 409);
    $billing = modelId($body['billing'] ?? null);
    $currency = text($body['currency'] ?? null, 3);
    $unit = $body['unit'] ?? null;
    check(preg_match('/^[A-Z]{3}$/D', $currency) && in_array($unit, ['call','million'], true));
    $terms = compact('billing','currency','unit');
    if ($unit === 'call') {
        check(in_array($body['event'] ?? null, ['response','success'], true));
        $terms += ['event'=>$body['event'], 'perCall'=>rate($body['perCall'] ?? null)];
    } else {
        $limit = $body['inputLimit'] ?? null;
        $terms['inputLimit'] = $limit === null || $limit === '' ? null : number($limit,1,9999999);
        foreach (['input','output','read','write'] as $field) {
            $value = $body[$field] ?? null;
            $terms[$field] = in_array($field, ['read','write']) && ($value === '' || $value === null) ? null : rate($value);
        }
    }
    if (!$actor) {
        return ['before'=>quote($old['terms'] ?? null), 'after'=>quote($terms)];
    }
    $note = text($body['note'] ?? null, 80, 2);
    sql('INSERT INTO purchase_prices(model,channel,upstream,terms,created,actor,note) VALUES(?,?,?,?,?,?,?)',
        [$model['id'],$model['channel'],$model['upstream'],encode($terms),now(),$actor,$note]);
    $id = (int)db()->lastInsertId();
    audit($actor, '采购定价', $model['name'] . " #$id $note");
    return compact('id');
}
