<?php
declare(strict_types=1);
namespace ThinkBeyond;

function paging(int $total): array
{
    $size = param('size', 12, 100);
    $page = min(param('page'), max(1, (int)ceil($total / $size)));
    return [$size, $page, ($page - 1) * $size];
}

function filters(array $criteria): array
{
    $clauses = $args = [];
    foreach ($criteria as [$condition, $arg]) {
        if ($arg !== '' && $arg !== null) {
            $clauses[] = $condition;
            $args[] = $arg;
        }
    }
    return [$clauses ? ' WHERE ' . implode(' AND ', $clauses) : '', $args];
}

function queryField(string $field): string
{
    return text($_GET[$field] ?? '', 100, 0);
}

function since(): ?int
{
    return queryField('days') !== '' ? today() - (param('days', 1, 365) - 1) * 86400000 : null;
}

function records(string $type, ?int $owner = null): array
{
    [$fields, $from, $search, $filter, $key] = match ($type) {
        'users' => ["a.id,a.name,a.role,a.balance,a.enabled,a.created,e.email,
            (SELECT count(*) FROM jobs WHERE owner=a.id AND kind<>'probe') calls,
            CAST((SELECT COALESCE(SUM(price),0) FROM jobs WHERE owner=a.id AND status='pending') AS SIGNED) held",
            'accounts a LEFT JOIN account_emails e ON e.owner=a.id', "CONCAT_WS(' ',a.name,e.email)", 'a.enabled', null],
        'jobs' => ["a.id,a.owner,u.name username,a.kind,a.model,a.name,a.channel,COALESCE(stages.models,a.upstream) upstream,a.price,
            a.status,a.reason,a.created,a.duration,
            IF(stages.job IS NULL,a.input,stages.inputs) input,IF(stages.job IS NULL,a.output,stages.outputs) output,a.quote_revision,a.policy_revision,a.policy_group,
            IF(c.cost_pico IS NULL,'unknown','known') cost_status,c.cost_pico,c.currency",
            "jobs a JOIN accounts u ON u.id=a.owner LEFT JOIN calls c ON c.job=a.id AND c.attempt=1
                LEFT JOIN (SELECT job,IF(COUNT(input)=COUNT(*),CAST(SUM(input) AS SIGNED),NULL) inputs,
                    IF(COUNT(output)=COUNT(*),CAST(SUM(output) AS SIGNED),NULL) outputs,
                    GROUP_CONCAT(compute_upstream ORDER BY attempt SEPARATOR ' → ') models FROM calls s
                    WHERE NOT (s.compute_group IS NOT NULL AND s.status='failed'
                        AND EXISTS (SELECT 1 FROM calls n WHERE n.job=s.job AND n.attempt=s.attempt+1))
                    GROUP BY job) stages
                    ON stages.job=a.id",
            "CONCAT_WS(' ',u.name,a.name,a.id)", 'a.status', 'a.id'],
        'ledger' => ['a.id,a.owner,u.name username,a.kind,a.delta,a.balance,a.note,b.name actor,a.job,a.created',
            'ledger a JOIN accounts u ON u.id=a.owner JOIN accounts b ON b.id=a.actor',
            "CONCAT_WS(' ',u.name,a.note,a.job)", 'a.kind', 'a.job'],
        'audit' => ['a.id,u.name actor,a.action,a.detail,a.created',
            'audit a JOIN accounts u ON u.id=a.actor', "CONCAT_WS(' ',u.name,a.action,a.detail)", null, null],
        'reviews' => ['a.id,a.`release`,a.snapshot,a.status,a.reason,a.created,a.decided,u.name username,u.enabled,
            b.name actor,(SELECT count(*) FROM reports r WHERE r.review=a.id AND r.resolved IS NULL) reports',
            'reviews a JOIN accounts u ON u.id=a.owner LEFT JOIN accounts b ON b.id=a.actor',
            "CONCAT_WS(' ',u.name,JSON_UNQUOTE(JSON_EXTRACT(a.snapshot,'$.title')))", 'a.status', 'a.id'],
        default => throw new Problem(404, '找不到列表'),
    };
    $q = queryField('q');
    $status = queryField('filter');
    $clauses = [['a.owner=?', $owner], ['a.created>=?', since()]];
    $clauses[] = $key && preg_match('/^#?[0-9]+$/D', $q)
        ? ["$key=?", ltrim($q, '#')] : ["INSTR(LOWER($search),LOWER(?))>0", $q];
    if ($type === 'reviews' && $status === 'reported') {
        check(!$owner, '无权限', 403);
        $clauses[] = ['EXISTS(SELECT 1 FROM reports r WHERE r.review=a.id AND r.resolved IS NULL)=?', 1];
    } elseif ($filter) {
        $clauses[] = ["$filter=?", $status];
    }
    [$where, $args] = filters($clauses);
    $total = scalar("SELECT COUNT(*) FROM $from $where", $args);
    [$size,$page,$offset] = paging($total);
    $rows = sql("SELECT $fields FROM $from $where ORDER BY a.id DESC LIMIT ? OFFSET ?", [...$args,$size,$offset])->fetchAll();
    foreach ($rows as &$row) {
        if ($type === 'reviews') {
            $snap = json_decode($row['snapshot'], true, 64, JSON_THROW_ON_ERROR);
            $row['listed'] = ($snap['listed'] ?? false) === true;
            if ($owner) {
                unset($row['reports'], $row['username'], $row['enabled'], $row['snapshot']);
                $row += ['title'=>$snap['title'], 'v'=>$snap['v']];
                if ($row['status'] === 'approved') {
                    $row['url'] = '/play/' . $snap['id'];
                }
            } else {
                $row['snapshot'] = $snap;
            }
        }
        if ($owner) {
            unset($row['policy_revision'],$row['policy_group'],$row['actor'],$row['upstream'],$row['channel'],$row['quote_revision'],$row['cost_status'],$row['cost_pico'],$row['currency']);
            if (($row['kind'] ?? null) === 'adjust') {
                $row['note'] = '管理员调整';
            }
        }
    }
    return compact('rows','total','page','size');
}

function costSource(?int $start = null): array
{
    $q = queryField('q');
    $type = queryField('type');
    $criteria = [['COALESCE(c.started,j.created)>=?', $start ?? since()]];
    $channel = "IF(c.compute_group IS NULL,j.channel,CONCAT('compute:',c.compute_group))";
    if ($start === null) {
        $criteria[] = preg_match('/^#?[0-9]+$/D', $q) ? ['j.id=?', ltrim($q, '#')]
            : ["INSTR(LOWER(CONCAT_WS(' ',j.name,COALESCE(c.compute_upstream,j.upstream),u.name)),LOWER(?))>0", $q];
        $criteria[] = [$channel.'=?', queryField('channel')];
        $criteria[] = ['j.model=?', queryField('model') !== '' ? param('model') : null];
        $criteria[] = ['COALESCE(c.status,j.status)=?', queryField('filter')];
        $criteria[] = match ($type) {
            'probe' => ['j.kind=?','probe'], 'creator' => ['j.kind<>?','probe'],
            'review' => ["c.posted_pico IS NULL AND c.reserved_pico IS NOT NULL AND c.status<>?",'pending'],
            'unknown' => ['(c.cost_pico IS NULL)=?',1], default => ['',null],
        };
    }
    [$where, $args] = filters($criteria);
    $source = " FROM jobs j JOIN accounts u ON u.id=j.owner LEFT JOIN calls c ON c.job=j.id
        LEFT JOIN purchase_prices p ON p.id=c.purchase LEFT JOIN ledger l ON l.job=j.id $where";
    return [$source, $args];
}

function summary(string $source, array $args): array
{
    $total = $unknown = 0;
    $currencies = [];
    foreach (sql("SELECT c.currency,COUNT(*) n,COUNT(c.cost_pico) known,SUM(c.cost_pico) total,
        SUM(IF(j.kind='probe',c.cost_pico,0)) probe,
        SUM(IF(j.kind<>'probe' AND c.status='success',c.cost_pico,0)) success,
        SUM(IF(j.kind<>'probe' AND c.status='failed',c.cost_pico,0)) failed $source GROUP BY c.currency", $args) as $group) {
        $total += $group['n'];
        $unknown += $group['n'] - $group['known'];
        if ($group['known']) {
            unset($group['n'], $group['known']);
            foreach (['total','success','failed','probe'] as $field) {
                $group[$field] = amount($group[$field] ?? '0');
            }
            $currencies[] = $group;
        }
    }
    return compact('total','unknown','currencies');
}

function costs(bool $csv = false): array
{
    [$source, $args] = costSource();
    $query = "SELECT j.id job,j.model,j.name,u.name username,j.kind,
        IF(c.compute_group IS NULL,j.channel,CONCAT('compute:',c.compute_group)) channel,
        COALESCE(c.compute_upstream,j.upstream) upstream,j.quote_revision,j.price,j.policy_revision,j.policy_group,
        c.id `call`,c.reserved_pico,c.posted_pico,c.reviewed,c.anomaly,c.budget_revision,
        c.agent_role,c.compute_group,c.compute_account,c.compute_rule,c.compute_points,
        l.id ledger,l.delta,c.attempt,c.purchase,c.response_id,c.response_model,IF(c.id IS NULL,j.input,c.input) input,
        IF(c.id IS NULL,j.output,c.output) output,c.cache_read,c.cache_write,COALESCE(c.started,j.created) created,
        COALESCE(c.duration,j.duration) duration,COALESCE(c.status,j.status) status,c.reason,j.reason job_reason,
        c.currency,c.cost_pico,c.usage_invalid,JSON_UNQUOTE(JSON_EXTRACT(p.terms,'$.billing')) billing,p.terms
        $source ORDER BY j.id DESC,c.attempt DESC";
    if ($csv) {
        exportCosts($query, $args);
    }
    $summary = summary($source, $args);
    [$size,$page,$offset] = paging($summary['total']);
    $rows = sql("$query LIMIT ? OFFSET ?", [...$args,$size,$offset])->fetchAll();
    foreach ($rows as &$row) {
        $row += stageReport($row);
        unset($row['compute_rule']);
        $row['reserved'] = amount($row['reserved_pico']);
        $row['posted'] = amount($row['posted_pico']);
        $row['amount'] = amount($row['cost_pico']);
        $row['terms'] = $row['terms'] ? json_decode($row['terms'], true, 32, JSON_THROW_ON_ERROR) : null;
    }
    $channels = sql("SELECT DISTINCT IF(c.compute_group IS NULL,j.channel,CONCAT('compute:',c.compute_group)) channel
        FROM jobs j LEFT JOIN calls c ON c.job=j.id ORDER BY channel")->fetchAll(\PDO::FETCH_COLUMN);
    $models = sql('SELECT id,name FROM models ORDER BY name')->fetchAll();
    return $summary + compact('size','page','rows','channels','models');
}

function stageReport(array $row): array
{
    $rule = json_decode($row['compute_rule'] ?? 'null',true,8,JSON_THROW_ON_ERROR);
    return ['compute_pricing_id'=>$rule['id'] ?? null,'compute_pricing_revision'=>$rule['revision'] ?? null,
        'compute_unit'=>$rule['unit'] ?? null,'compute_event'=>$rule['billing_event'] ?? null,
        'compute_price'=>$rule['price'] ?? null,'compute_input_rate'=>$rule['input_rate'] ?? null,
        'compute_output_rate'=>$rule['output_rate'] ?? null];
}

function exportCosts(string $query, array $args): never
{
    db()->setAttribute(\Pdo\Mysql::ATTR_USE_BUFFERED_QUERY, false);
    $rows = sql($query, $args);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="ThinkBeyond-Costs.csv"');
    $out = fopen('php://output', 'wb');
    fwrite($out, "\xEF\xBB\xBF任务号,调用序号,北京时间,账号,渠道,模型编号,模型,请求模型,响应模型,上游响应编号,合同模型,类型,结果,原因,耗时毫秒,输入,输出,缓存读,缓存写,采购版本,币种,估算成本,积分报价版本,任务单价,任务流水号,任务扣分,职位,算力分组,阶段计量积分,规则编号,规则版本,单位,计量时点,阶段上限,输入费率,输出费率,调用编号,预算版本,采购预留,采购入账,人工核销,风控版本,风控分组\r\n");
    foreach ($rows as $r) {
        $fields = [$r['job'],$r['attempt'],gmdate('Y-m-d H:i:s', intdiv($r['created'],1000)+28800),
            $r['username'],$r['channel'],$r['model'],$r['name'],$r['upstream'],$r['response_model'],$r['response_id'],
            $r['billing'],$r['kind'],$r['status'],$r['attempt'] ? $r['reason'] : $r['job_reason'],$r['duration'],$r['input'],$r['output'],
            $r['cache_read'],$r['cache_write'],$r['purchase'],$r['currency'],amount($r['cost_pico']) ?? '待核对',
            $r['quote_revision'],$r['price'],$r['ledger'],-($r['delta'] ?? 0),$r['agent_role'],
            $r['compute_group'],$r['compute_points'],...array_values(stageReport($r)),
            $r['call'],$r['budget_revision'],amount($r['reserved_pico']),amount($r['posted_pico']),
            $r['reviewed'] === null ? '否' : '是',$r['policy_revision'],$r['policy_group']];
        fputcsv($out, array_map(static fn($v) => is_string($v) && preg_match('/^\s*[=+@-]/', $v) ? "'".$v : $v,
            $fields), ',', '"', '', "\r\n");
    }
    exit;
}

function overview(): array
{
    $days = (int)queryField('days');
    $days = in_array($days, [7,14,30], true) ? $days : 7;
    $start = today() - ($days - 1) * 86400000;
    $source = " FROM jobs WHERE created>=? AND kind<>'probe'";
    $fields = "COUNT(*) calls,COUNT(IF(status='success',1,NULL)) success,COUNT(IF(status='failed',1,NULL)) failed,
        CAST(COALESCE(SUM(IF(status='success',price,0)),0) AS SIGNED) points";
    $totals = one("SELECT $fields,COUNT(DISTINCT owner) active,COUNT(IF(status='pending',1,NULL)) pending,
        CAST(ROUND(AVG(duration)) AS SIGNED) duration $source", [$start]);
    $totals += one("SELECT
        IF(COUNT(IF(c.id IS NULL,j.input,c.input))=COUNT(*),CAST(SUM(IF(c.id IS NULL,j.input,c.input)) AS SIGNED),NULL) input,
        IF(COUNT(IF(c.id IS NULL,j.output,c.output))=COUNT(*),CAST(SUM(IF(c.id IS NULL,j.output,c.output)) AS SIGNED),NULL) output
        FROM jobs j LEFT JOIN calls c ON c.job=j.id WHERE j.created>=? AND j.kind<>'probe'",[$start]);
    $users = one('SELECT COUNT(*) total,COUNT(IF(created>=?,1,NULL)) fresh FROM accounts', [$start]);
    $series = sql("SELECT (created-?) DIV 86400000 slot,$fields $source GROUP BY slot", [$start,$start])->fetchAll();
    $slots = array_column($series, null, 'slot');
    $trend = [];
    for ($i = 0; $i < $days; $i++) {
        $trend[] = ['date'=>$start+$i*86400000] + ($slots[$i] ?? ['calls'=>0,'points'=>0,'success'=>0,'failed'=>0]);
    }
    $ranking = sql("SELECT model,(SELECT name FROM models WHERE id=jobs.model) name,COUNT(*) calls,
        CAST(SUM(IF(status='success',price,0)) AS SIGNED) points $source GROUP BY model ORDER BY calls DESC LIMIT 6", [$start])->fetchAll();
    $costs = summary(...costSource($start));
    return compact('days','totals','users','trend','ranking','costs');
}
