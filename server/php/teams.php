<?php
declare(strict_types=1);
namespace ThinkBeyond;

function teamModelReady(array $model, array $channels): bool
{
    if (!$model['enabled'] || empty($channels[$model['channel']]['ready'])) {
        return false;
    }
    try {
        modelId($model['upstream']);
        return true;
    } catch (Problem) {
        return false;
    }
}

// Fetch the role and model lists once, including unavailable items needed for admin edits.
function teamDirectory(array $channels, ?int $id = null): array
{
    $models = array_column(sql('SELECT * FROM models ORDER BY price,id')->fetchAll(), null, 'id');
    $available = array_filter($models,fn($m)=>teamModelReady($m,$channels));
    $roles = sql('SELECT id FROM agent_roles WHERE enabled=1 AND `system`=0')->fetchAll(\PDO::FETCH_COLUMN);
    $lead = scalar('SELECT main_role FROM agent_settings s JOIN agent_roles r ON s.main_role=r.id WHERE s.id=1 AND r.enabled=1');
    $teams = $id === null ? sql('SELECT * FROM agent_teams ORDER BY id')->fetchAll()
        : sql('SELECT * FROM agent_teams WHERE id=?',[$id])->fetchAll();
    foreach ($teams as &$team) {
        $team['roles'] = json_decode($team['roles'],true,8,JSON_THROW_ON_ERROR);
        $team['ready'] = $lead && isset($available[$team['model']]) && $team['roles'] && !array_diff($team['roles'],$roles);
    }
    return compact('teams','available','lead');
}

function adminTeams(): array
{
    $directory = teamDirectory(channels());
    $models = array_map(fn($m)=>array_intersect_key($m,array_flip(['id','name','price'])), $directory['available']);
    return ['teams'=>$directory['teams'],'teamModels'=>array_values($models)];
}

function saveTeam(array $body, int $actor): array
{
    $name = text($body['name'] ?? null,32);
    $description = text($body['description'] ?? '',120,0);
    $id = isset($body['id']) ? number($body['id'],1) : null;
    $enabled = flag($body['enabled'] ?? null);
    $model = one('SELECT * FROM models WHERE id=?',[number($body['model'] ?? null,1)]);
    check($model && (!$enabled || teamModelReady($model,channels())), '请选择已上架且渠道就绪的执行模型');
    $roles = $body['roles'] ?? null;
    check(is_array($roles) && array_is_list($roles) && count($roles)>=1 && count($roles)<=3,
        '请选择一至三个协作职位');
    foreach ($roles as $key) {
        $role = one('SELECT id,enabled FROM agent_roles WHERE id=? AND `system`=0',[text($key,48)]);
        check($role && $role['id'] === $key && (!$enabled || $role['enabled']), '协作职位无效或已停用');
    }
    check(count(array_unique($roles)) === count($roles), '协作职位不能重复');
    check(!one('SELECT id FROM agent_teams WHERE name=? AND id<>?',[$name,$id ?? 0]), '团队名称已使用',409);
    $values = [$name,$description,$model['id'],encode($roles),$enabled];
    if ($id) {
        $result = sql('UPDATE agent_teams SET name=?,description=?,model=?,roles=?,enabled=?,revision=revision+1
            WHERE id=? AND revision=?',[...$values,$id,number($body['revision'] ?? null,1)]);
        check($result->rowCount() === 1,'团队已变更，请刷新后再操作',409);
    } else {
        check(!isset($body['revision']), '未找到团队',404);
        sql('INSERT INTO agent_teams(name,description,model,roles,enabled) VALUES(?,?,?,?,?)',$values);
    }
    audit($actor,$id ? '编辑编排团队' : '新增编排团队',$name.($enabled ? ' · 启用 · ' : ' · 停用 · ').implode(' → ',$roles));
    return ['ok'=>true];
}

function teamPlan(array $team, array $directory, array $channels): array
{
    $model = $directory['available'][$team['model']];
    $lead = agentContext($directory['lead']);
    $members = array_column($lead['roles'],null,'id');
    $lead['roles'] = array_map(fn($id)=>$members[$id],$team['roles']);
    $stages = array_map(fn($id)=>agentContext($id),$team['roles']);
    $stages[] = $lead;
    $revision = hash('sha256',encode([$team['id'],$team['revision'],$model['id'],$model['revision'],
        $channels[$model['channel']]['revision'],$stages]));
    $public = ['id'=>$team['id'],'name'=>$team['name'],'description'=>$team['description'],
        'price'=>$model['price'],'revision'=>$revision,'members'=>array_column($stages,'name')];
    return compact('model','stages','public');
}

function publicTeams(array $channels): array
{
    $directory = teamDirectory($channels);
    $list = [];
    foreach ($directory['teams'] as $team) {
        if ($team['enabled'] && $team['ready']) {
            $list[] = teamPlan($team,$directory,$channels)['public'];
        }
    }
    usort($list,fn($a,$b)=>[$a['price'],$a['id']] <=> [$b['price'],$b['id']]);
    return $list;
}

function resolveTeam(int $id, string $revision): array
{
    $channels = channels();
    $directory = teamDirectory($channels,$id);
    $team = $directory['teams'][0] ?? null;
    check($team && $team['enabled'] && $team['ready'],'团队暂不可用，请重新选择',409,'unavailable');
    $plan = teamPlan($team,$directory,$channels);
    check($plan['public']['revision'] === $revision,'团队配置或价格已变动，请核对后重新提交',409,'stale');
    return $plan;
}
