<?php
declare(strict_types=1);
namespace ThinkBeyond;

const RISK_GROUPS = ['default'=>'默认','free'=>'免费','standard'=>'普通付费','premium'=>'高级'];

function riskPolicy(): array
{
    $row = one('SELECT revision,rules FROM risk_policies ORDER BY revision DESC LIMIT 1');
    check($row,'风控策略暂不可用',503);
    return ['revision'=>$row['revision']] + json_decode($row['rules'],true,16,JSON_THROW_ON_ERROR);
}

function riskMember(int $owner): array
{
    $member = one('SELECT risk_group,risk_version,cooldown_until,suspended,risk_reset FROM accounts WHERE id=?',[$owner]);
    check($member,'未找到账号',404);
    return $member;
}

function riskContext(int $owner): array
{
    $policy = riskPolicy();
    $member = riskMember($owner);
    $rule = $policy['groups'][$member['risk_group']] ?? null;
    check($rule,'账号分组暂不可用',503);
    return [$policy,$member,$rule];
}

function riskAllowed(array $rule, array $model): bool
{
    if ($rule['models'] === null) {
        return true;
    }
    foreach ($rule['models'] as $grant) {
        if ($grant['id'] === $model['id'] && $grant['revision'] === $model['revision']) {
            return true;
        }
    }
    return false;
}

function riskRestriction(array $member, int $now): string
{
    if ($member['suspended']) {
        return '云端生成已暂停，请联系管理员复核。仍可编辑和试玩。';
    }
    if ($member['cooldown_until'] > $now) {
        $time = gmdate('Y-m-d H:i:s',intdiv($member['cooldown_until'],1000)+28800);
        return "云端生成暂时限速，北京时间 $time 恢复。仍可编辑和试玩。";
    }
    return '';
}

function authorizeRisk(array $member, array $rule, array $input, array $row, int $now): void
{
    $block = riskRestriction($member,$now);
    check($block === '',$block,$member['suspended'] ? 403 : 429,$member['suspended'] ? 'suspended' : 'cooldown');
    check(in_array($input['kind'],$rule['tasks'],true),'该账号未开放此云端任务，仍可编辑和试玩',403,'scope');
    check(riskAllowed($rule,$row),'该账号未获此模型或团队授权，请重新选择',403,'model');
    // Keep the editor and migrated policies on the same UTF-16 length convention.
    $length = intdiv(strlen(mb_convert_encoding($input['prompt'],'UTF-16LE','UTF-8')),2);
    check($length <= $rule['chars'],'云端描述最多 '.$rule['chars'].' 字，请缩短后重试',400,'length');
}

// reserve() holds the settings lock. Count a request once without storing its prompt.
function observeRisk(int $owner, string $request, array $decision, array $policy, array $member, int $now): array
{
    $hash = hash('sha256',$request);
    $recorded = one('SELECT id FROM risk_decisions WHERE owner=? AND request_hash=?',[$owner,$hash]);
    if (!$recorded) {
        sql('INSERT INTO risk_decisions(owner,request_hash,kind,status,reason,revision,created) VALUES(?,?,?,?,?,?,?)',
            [$owner,$hash,$decision['kind'],$decision['status'],$decision['reason'],$policy['revision'],$now]);
        $id = (int)db()->lastInsertId();
    }
    if ($decision['status'] !== 'reject' || $decision['reason'] !== 'unrelated') {
        return $decision;
    }
    $block = riskRestriction($member,$now);
    if ($block !== '') {
        $decision['message'] = $block;
        return $decision;
    }
    if ($recorded) {
        return $decision;
    }
    $strikes = scalar("SELECT COUNT(*) FROM risk_decisions WHERE owner=? AND created>? AND id>?
        AND created>=? AND status='reject' AND reason='unrelated'",
        [$owner,$now-60000,$member['risk_reset'],$member['cooldown_until']]);
    if ($strikes >= $policy['threshold']) {
        if ($member['cooldown_until'] > 0 && $member['cooldown_until'] > $now-86400000) {
            $member['suspended'] = 1;
        } else {
            $member['cooldown_until'] = $now + $policy['cooldown']*60000;
        }
        sql('UPDATE accounts SET suspended=?,cooldown_until=?,risk_version=risk_version+1,risk_reset=? WHERE id=?',
            [$member['suspended'],$member['cooldown_until'],$id,$owner]);
        $decision['message'] = riskRestriction($member,$now);
    }
    return $decision;
}

function riskRule(string $group, mixed $rule): array
{
    check(isset(RISK_GROUPS[$group]) && is_array($rule),'请选择有效分组');
    $tasks = $rule['tasks'] ?? null;
    check(is_array($tasks) && array_is_list($tasks),'请选择开放的任务');
    $seen = [];
    foreach ($tasks as $task) {
        check(in_array($task,['create','edit','remix'],true) && !isset($seen[$task]),'请选择开放的任务');
        $seen[$task] = true;
    }
    check(array_key_exists('models',$rule),'请明确授权模型');
    $models = null;
    if ($group !== 'default' || $rule['models'] !== null) {
        check(is_array($rule['models']) && array_is_list($rule['models']),'请明确授权模型');
        $versions = sql('SELECT id,revision FROM models')->fetchAll(\PDO::FETCH_KEY_PAIR);
        $models = [];
        foreach ($rule['models'] as $item) {
            $id = number($item['id'] ?? null,1);
            $revision = number($item['revision'] ?? null,1);
            check(($versions[$id] ?? null) === $revision,'模型重复或已变更，请刷新后重新选择');
            $models[] = compact('id','revision');
            unset($versions[$id]);
        }
    }
    return ['minute'=>number($rule['minute'] ?? null,1,10),'daily'=>number($rule['daily'] ?? null,1,10000),
        'chars'=>number($rule['chars'] ?? null,1,240),'tasks'=>$tasks,'models'=>$models];
}

function riskChange(array $body, int $actor): array
{
    check((account($actor)['role'] ?? null) === 'admin','仅管理员可操作',403);
    $policy = riskPolicy();
    $revision = $policy['revision'];
    check(($body['revision'] ?? null) === $revision,'风控策略已更新，请刷新后再操作',409);
    unset($policy['revision']);
    return [$revision,text($body['note'] ?? null,80,2),$policy];
}

function configureRisk(array $body, int $actor): array
{
    [$revision,$note,$policy] = riskChange($body,$actor);
    if (array_key_exists('group',$body)) {
        $group = text($body['group'],32);
        $policy['groups'][$group] = riskRule($group,$body['rule'] ?? null);
        $action = '调整'.RISK_GROUPS[$group].'组';
    } else {
        $policy['threshold'] = number($body['threshold'] ?? null,2,30);
        $policy['cooldown'] = number($body['cooldown'] ?? null,1,60);
        $action = '调整冷却规则';
    }
    $revision++;
    sql('INSERT INTO risk_policies(revision,rules,actor,note,created) VALUES(?,?,?,?,?)',
        [$revision,encode($policy),$actor,$note,now()]);
    audit($actor,$action,"AI 风控 #$revision · $note");
    return compact('revision');
}

function reviewRisk(array $body, int $actor): array
{
    [$revision,$note] = riskChange($body,$actor);
    $owner = number($body['owner'] ?? null,1);
    $row = riskMember($owner);
    check(($body['version'] ?? null) === $row['risk_version'],'账号风控状态已更新，请刷新',409);
    $action = $body['action'] ?? null;
    if ($action === 'assign') {
        $group = text($body['group'] ?? null,32);
        check(isset(RISK_GROUPS[$group]),'请选择有效分组');
        sql('UPDATE accounts SET risk_group=?,risk_version=risk_version+1 WHERE id=?',[$group,$owner]);
        $label = '分组 '.RISK_GROUPS[$row['risk_group']].' → '.RISK_GROUPS[$group];
    } elseif ($action === 'pause') {
        sql('UPDATE accounts SET suspended=1,risk_version=risk_version+1 WHERE id=?',[$owner]);
        $label = '暂停云端权限';
    } else {
        check($action === 'release','无效的复核操作');
        sql('UPDATE accounts SET suspended=0,cooldown_until=0,risk_version=risk_version+1,
            risk_reset=(SELECT COALESCE(MAX(id),0) FROM risk_decisions WHERE owner=?) WHERE id=?',[$owner,$owner]);
        $label = '解除云端限制';
    }
    audit($actor,$label,"账号 #$owner · AI 风控 #$revision · $note");
    return ['ok'=>true];
}

function riskCosts(int $start): array
{
    $rows = sql("SELECT j.kind,c.currency,SUM(c.cost_pico) estimated,SUM(c.posted_pico) posted,
        COUNT(*)-COUNT(c.cost_pico) AS `unknown`,
        COUNT(IF(c.posted_pico IS NULL AND c.status='pending',1,NULL)) pending,
        COUNT(IF(c.posted_pico IS NULL AND c.status<>'pending' AND c.reserved_pico IS NOT NULL,1,NULL)) review
        FROM jobs j JOIN calls c ON c.job=j.id WHERE j.created>=? AND j.kind<>'probe'
        GROUP BY j.kind,c.currency ORDER BY j.kind,c.currency",[$start])->fetchAll();
    foreach ($rows as &$row) {
        $row['estimated'] = amount($row['estimated']);
        $row['posted'] = amount($row['posted']);
    }
    return $rows;
}

function riskConfig(): array
{
    $now = now();
    $start = today();
    [$where,$args] = filters([['INSTR(LOWER(a.name),LOWER(?))>0',queryField('q')],
        ['(a.suspended=1 OR a.cooldown_until>?)',queryField('filter') === 'restricted' ? $now : null],
        ['a.created>=?',since()]]);
    $total = scalar("SELECT COUNT(*) FROM accounts a $where",$args);
    [$size,$page,$offset] = paging($total);
    $rows = sql("SELECT a.id,a.name,a.risk_group,a.risk_version,a.suspended,a.cooldown_until,
        (SELECT COUNT(*) FROM risk_decisions WHERE owner=a.id AND created>? AND status='reject' AND reason='unrelated') rejected,
        (SELECT COUNT(*) FROM jobs WHERE owner=a.id AND created>=? AND kind<>'probe') used
        FROM accounts a $where ORDER BY a.id DESC LIMIT ? OFFSET ?",[$now-86400000,$start,...$args,$size,$offset])->fetchAll();
    $today = sql("SELECT kind,COUNT(IF(status='reject',1,NULL)) rejected,COUNT(IF(status='clarify',1,NULL)) clarified,
        COUNT(IF(status='unsupported',1,NULL)) unsupported,COUNT(IF(status='confirm',1,NULL)) confirmed_preview,
        COUNT(IF(status='local',1,NULL)) AS `local`,COUNT(IF(status IN ('success','pending','failed'),1,NULL)) admitted,
        COUNT(IF(status='success',1,NULL)) success FROM (SELECT kind,status FROM risk_decisions WHERE created>=?
        UNION ALL SELECT kind,status FROM jobs WHERE kind<>'probe' AND created>=?) d GROUP BY kind",[$start,$start])->fetchAll();
    $retried = sql("SELECT d.kind,COUNT(DISTINCT d.owner) FROM risk_decisions d
        WHERE d.created>=? AND d.status='reject' AND EXISTS (SELECT 1 FROM jobs j WHERE j.owner=d.owner AND j.kind=d.kind
        AND j.created>d.created AND j.created<=d.created+300000) GROUP BY d.kind",[$start])->fetchAll(\PDO::FETCH_KEY_PAIR);
    foreach ($today as &$row) {
        $row['retried'] = $retried[$row['kind']] ?? 0;
    }
    $cfg = settings();
    return riskPolicy() + compact('rows','total','page','size','today','now') +
        ['names'=>RISK_GROUPS,'daily'=>$cfg['daily'],'online'=>(bool)$cfg['online'],'costs'=>riskCosts($start),
         'models'=>sql('SELECT id,name,revision,enabled FROM models ORDER BY id')->fetchAll()];
}
