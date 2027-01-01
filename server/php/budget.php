<?php
declare(strict_types=1);
namespace ThinkBeyond;

// Mirror the legacy Intl currency set and minor units without requiring ext-intl.
// Values throughout the ledger and comparisons are whole picounits, never floats.
function currencyStep(string $currency): ?string
{
    static $units = [
        '1000000000000'=>'AFN ALL BIF CLP COP DJF GNF HUF IDR IQD IRR ISK JPY KMF KPW KRW LAK LBP MGA MMK PKR PYG RWF SLL SOS SYP UGX VND VUV XAF XOF XPF YER',
        '10000000000'=>'AED AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CNY CRC CUC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HRK HTG ILS INR JMD KES KGS KHR KYD KZT LKR LRD LSL MAD MDL MKD MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SRD SSP STN SVC SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG XDR XSU ZAR ZMW ZWG ZWL',
        '1000000000'=>'BHD JOD KWD LYD OMR TND',
    ];
    foreach ($units as $step=>$list) {
        if (strlen($currency) === 3 && str_contains(" $list "," $currency ")) {
            return (string)$step;
        }
    }
    return null;
}

function pico(mixed $amount): string
{
    check(is_string($amount) && preg_match('/^[0-9]{1,12}(?:\.[0-9]{1,12})?$/D',$amount),
        '请填写非负金额，最多 12 位整数、12 位小数');
    return bcmul($amount,'1000000000000',0);
}

function configureBudget(array $body, int $actor): array
{
    $currency = $body['currency'] ?? null;
    check(is_string($currency) && currencyStep($currency) !== null,'请使用有效的三位币种代码');
    $note = text($body['note'] ?? null,80,2);
    $old = one('SELECT revision FROM budgets WHERE currency=?',[$currency]);
    $revision = $old['revision'] ?? 0;
    check(($body['revision'] ?? null) === $revision,'预算已更新，请刷新后操作',409);
    $limits = [];
    foreach (['single','account','day','month'] as $name) {
        $limits[$name] = amount(pico($body[$name] ?? null));
    }
    $channels = $body['channels'] ?? null;
    check(is_array($channels),'请填写渠道预算');
    $options = channelOptions();
    $limits['channels'] = new \stdClass();
    foreach ($channels as $key=>$value) {
        check(isset($options[$key]),'渠道无效');
        $limits['channels']->$key = amount(pico($value));
    }
    $json = encode($limits);
    ++$revision;
    sql('INSERT INTO budgets(currency,revision,limits_json) VALUES(?,?,?)
         ON DUPLICATE KEY UPDATE revision=?,limits_json=?',[$currency,$revision,$json,$revision,$json]);
    audit($actor,'调整采购预算',"$currency #$revision · $json · $note");
    return compact('revision');
}

// Each call occupies exactly one bucket, even after interruption or manual review.
// Use the start time of the call and Beijing calendar dates for both periods.
function budgetSnapshot(array $policy, int $time, ?int $owner = null): array
{
    $currency = $policy['currency'];
    $revision = $policy['revision'];
    $limits = json_decode($policy['limits_json'],true,32,JSON_THROW_ON_ERROR);
    $day = intdiv($time+28800000,86400000)*86400000-28800000;
    $month = $day-((int)gmdate('j',intdiv($day+28800000,1000))-1)*86400000;
    $scopes = $paused = [];
    $scope = static function (string $scope, string $limit) use (&$scopes): string {
        $scopes[$scope] ??= compact('scope','limit') + ['confirmed'=>'0','pending'=>'0','review'=>'0'];
        return $scope;
    };
    $scope('day',$limits['day']);
    $scope('month',$limits['month']);
    if ($owner !== null) {
        $scope('account:'.$owner,$limits['account']);
    }
    foreach ($limits['channels'] as $id=>$limit) {
        $scope('channel:'.$id,$limit);
    }
    foreach (sql('SELECT j.owner,j.channel,c.started,c.status,c.posted_pico,c.reserved_pico,c.cost_pico,c.anomaly
        FROM calls c JOIN jobs j ON j.id=c.job WHERE c.currency=? AND c.started>=?',[$currency,$month]) as $row) {
        $bucket = isset($row['posted_pico']) ? 'confirmed' : ($row['status'] === 'pending' ? 'pending' : 'review');
        $value = $row['posted_pico'] ?? $row['reserved_pico'] ?? '0';
        if ($bucket === 'review' && $row['anomaly'] && bccomp($row['cost_pico'] ?? '0',$value,0)>0) {
            $value = $row['cost_pico'];
        }
        $channel = $row['channel'];
        if (!isset($row['posted_pico']) && !isset($row['reserved_pico'])) {
            $paused[$channel] = true;
        }
        $keys = ['month'];
        if ($row['started'] >= $day) {
            $keys[] = 'day';
            $keys[] = $scope('account:'.$row['owner'],$limits['account']);
            $keys[] = $scope('channel:'.$channel,$limits['channels'][$channel] ?? '0');
        }
        foreach ($keys as $key) {
            $scopes[$key][$bucket] = bcadd($scopes[$key][$bucket],$value,0);
        }
    }
    foreach (sql('SELECT DISTINCT j.channel FROM calls c JOIN jobs j ON j.id=c.job
        WHERE c.currency=? AND c.anomaly=1 AND (c.reviewed IS NULL OR c.pause_revision=?)',[$currency,$revision]) as $row) {
        $paused[$row['channel']] = true;
    }
    foreach ($scopes as &$s) {
        $limit = pico($s['limit']);
        $used = bcadd(bcadd($s['confirmed'],$s['pending'],0),$s['review'],0);
        $full = bccomp($used,$limit,0)>=0;
        $s['remaining'] = amount($full ? '0' : bcsub($limit,$used,0));
        $s['state'] = $full ? 'paused' : (bccomp(bcmul($used,'5',0),bcmul($limit,'4',0),0)>=0 ? 'warning' : 'ok');
        foreach (['confirmed','pending','review'] as $field) {
            $s[$field] = amount($s[$field]);
        }
    }
    return compact('currency','revision','limits') + ['paused'=>array_keys($paused),'scopes'=>array_values($scopes)];
}

function budgets(): array
{
    $time = now();
    return array_map(fn($row)=>budgetSnapshot($row,$time),sql('SELECT * FROM budgets ORDER BY currency')->fetchAll());
}

function purchaseCeiling(array $terms, array $model, array $input): ?string
{
    $unit = currencyStep($terms['currency']);
    if (!$unit) {
        return null;
    }
    if ($terms['unit'] === 'call') {
        $total = pico($terms['perCall']);
    } else {
        // The supplier must bound the complete input. Bytes are only an extra preflight check.
        $limit = $terms['inputLimit'] ?? null;
        if (!$limit || strlen(encode(generationPayload($model,$input)))>$limit) {
            return null;
        }
        $peak = $terms['input'];
        foreach (['read','write'] as $field) {
            if (isset($terms[$field]) && bccomp($terms[$field],$peak,6)>0) {
                $peak = $terms[$field];
            }
        }
        $total = bcadd(bcmul(bcmul($peak,'1000000',0),(string)$limit,0),
            bcmul(bcmul($terms['output'],'1000000',0),(string)GENERATION_OUTPUT_LIMIT,0),0);
    }
    return bcmul(bcdiv(bcadd($total,bcsub($unit,'1',0),0),$unit,0),$unit,0);
}

function reserveBudget(int $owner, array $row, array $input, ?array $purchase, int $started): array
{
    $channel = $row['channel'];
    if (($channel === 'sandbox' && demo()) || str_starts_with($channel,'compute:')) {
        return [null,null];
    }
    $require = static fn($ok)=>check($ok,'采购预算不足或渠道待核对，可切换本地规则',429,'budget');
    $cap = $purchase ? purchaseCeiling($purchase['terms'],$row,$input) : null;
    $require($cap !== null);
    $policy = one('SELECT * FROM budgets WHERE currency=?',[$purchase['terms']['currency']]);
    $require($policy);
    $snapshot = budgetSnapshot($policy,$started,$owner);
    $require(!in_array($channel,$snapshot['paused'],true) && bccomp($cap,pico($snapshot['limits']['single']),0)<=0);
    $scopes = array_column($snapshot['scopes'],null,'scope');
    foreach (['day','month','account:'.$owner,'channel:'.$channel] as $name) {
        $s = $scopes[$name] ?? null;
        $require($s && $s['state'] !== 'paused' && bccomp($cap,pico($s['remaining']),0)<=0);
    }
    return [$cap,$policy['revision']];
}

function settle(?array $terms, array $usage, string $status, ?string $cap): array
{
    $cost = $cap !== null && empty($usage['complete']) ? null : estimate($terms,$usage,$status);
    if ($cap === null) {
        return [$cost,null,0];
    }
    $anomaly = !empty($usage['inconsistent']) || ($usage['output'] ?? 0)>GENERATION_OUTPUT_LIMIT
        || ($terms['unit'] === 'million' && ($usage['input'] ?? 0)>$terms['inputLimit'])
        || ($cost !== null && bccomp($cost,$cap,0)>0);
    return [$cost,!empty($usage['complete']) && !$anomaly ? $cost : null,(int)$anomaly];
}

function reconcile(array $body, int $actor): array
{
    $call = number($body['call'] ?? null,1,PHP_INT_MAX);
    $value = pico($body['amount'] ?? null);
    $note = text($body['note'] ?? null,80,2);
    $row = one('SELECT * FROM calls WHERE id=?',[$call]);
    check($row && $row['currency'] && $row['status'] !== 'pending','调用未结束或无计价币种',409);
    if ($row['reviewed'] !== null) {
        check($row['posted_pico'] === $value,'该调用已按其他金额核销',409);
        return ['ok'=>true];
    }
    $over = isset($row['reserved_pico']) && bccomp($value,$row['reserved_pico'],0)>0;
    $pause = $over ? one('SELECT revision FROM budgets WHERE currency=?',[$row['currency']]) : null;
    sql('UPDATE calls SET posted_pico=?,reviewed=?,anomaly=?,pause_revision=? WHERE id=? AND reviewed IS NULL',
        [$value,now(),(int)$over,$pause['revision'] ?? null,$call]);
    audit($actor,'核销采购调用',"#$call · ".amount($value)." {$row['currency']} · $note");
    return ['ok'=>true];
}
