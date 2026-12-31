<?php
declare(strict_types=1);
namespace ThinkBeyond;

// Only versioned metadata is loaded from the release. Enabling a source never fetches code.
function agentDefaults(): array
{
    static $defaults;
    if ($defaults === null) {
        $data = json_decode(file_get_contents(dirname(__DIR__,2).'/outputs/service-catalog.json'), true, 64, JSON_THROW_ON_ERROR);
        $defaults = $data['agents'] ?? null;
        check(!empty($defaults['roles']) && !empty($defaults['leadSkills']) && !empty($defaults['skills'])
            && ($defaults['settings']['mainRole'] ?? null) === 'lead', '请安装完整的后台目录', 503);
    }
    return $defaults;
}

function agentConfig(): array
{
    $settings = one('SELECT * FROM agent_settings WHERE id=1');
    $roles = sql('SELECT id,name,kind,description,`system`,enabled,revision,soul,default_prompt
        FROM agent_roles ORDER BY `system` DESC,kind,id')->fetchAll();
    foreach ($roles as &$role) {
        if ($role['id'] === $settings['main_role']) {
            $role['soul'] = $settings['soul'];
            $role['default_prompt'] = $settings['default_prompt'];
        }
    }
    unset($role);
    $leadSkills = sql('SELECT id,name,instructions,enabled,revision FROM agent_lead_skills ORDER BY position')->fetchAll();
    $skills = agentSources();
    return compact('settings','roles','leadSkills','skills');
}

function agentSources(?string $role = null): array
{
    $states = sql('SELECT id,pinned_commit,enabled,revision FROM agent_skills')->fetchAll(\PDO::FETCH_UNIQUE);
    $sources = [];
    foreach (agentDefaults()['skills'] as $skill) {
        $state = $states[$skill['id']] ?? null;
        if (!$state || $state['pinned_commit'] !== $skill['pinned_commit']) {
            continue;
        }
        if ($role === null) {
            $sources[] = $skill + $state;
        } elseif ($skill['role_id'] === $role && $state['enabled']) {
            $sources[] = $skill;
        }
    }
    return $sources;
}

function publicAgent(): array
{
    return one('SELECT r.name,r.description FROM agent_settings s JOIN agent_roles r ON r.id=s.main_role WHERE s.id=1');
}

function agentContext(string $id): array
{
    $role = one('SELECT * FROM agent_roles WHERE id=?', [$id]);
    check($role, '找不到此 Agent 职位', 404);
    check($role['enabled'], '该职位已停用', 409);
    $base = ['id'=>$role['id'], 'name'=>$role['name'], 'description'=>$role['description']];
    if ($role['system']) {
        $s = one('SELECT * FROM agent_settings WHERE id=1');
        return $base + ['soul'=>$s['soul'], 'defaultPrompt'=>$s['default_prompt'], 'questionPolicy'=>$s['question_policy'],
            'maxParallel'=>$s['max_parallel'], 'maxAttempts'=>$s['max_attempts'],
            'skills'=>sql('SELECT id,name,instructions FROM agent_lead_skills WHERE enabled=1 ORDER BY position')->fetchAll(),
            'roles'=>sql('SELECT id,name,kind,description FROM agent_roles WHERE `system`=0 AND enabled=1 ORDER BY id')->fetchAll()];
    }
    return $base + ['soul'=>$role['soul'], 'defaultPrompt'=>$role['default_prompt'], 'skills'=>agentSources($role['id'])];
}

// Node and the editor use String.trim() and count UTF-16 code units.
function agentText(mixed $value, int $max, int $min = 1): string
{
    $value = text($value, PHP_INT_MAX);
    $value = preg_replace('/^[\p{Z}\x{FEFF}\t\r\n]+|[\p{Z}\x{FEFF}\t\r\n]+$/u', '', $value);
    $units = strlen(mb_convert_encoding($value, 'UTF-16LE', 'UTF-8')) / 2;
    check($units >= $min && $units <= $max, '请检查文本长度和内容');
    return $value;
}

// Called inside the same short transaction as the audit entry. All updates are conditional on the UI revision.
function saveAgent(string $page, array $body, int $actor): array
{
    $id = agentText($body[$page === 'agents/settings' ? 'mainRole' : 'id'] ?? null,48);
    $revision = $body['revision'] ?? null;
    $stamp = now();
    if ($page === 'agents/settings') {
        check($id === 'lead', '主 Agent 必须是启用中的负责人角色');
        $parallel = number($body['maxParallel'] ?? null,1,8);
        $attempts = number($body['maxAttempts'] ?? null,1,3);
        $result = sql('UPDATE agent_settings SET soul=?,default_prompt=?,question_policy=?,max_parallel=?,max_attempts=?,
            updated=?,revision=revision+1 WHERE id=1 AND main_role=? AND revision=?', [
            agentText($body['soul'] ?? null,12000,20),agentText($body['defaultPrompt'] ?? null,18000,20),
            agentText($body['questionPolicy'] ?? null,8000,20),$parallel,$attempts,$stamp,$id,number($revision,1)]);
        $action = '修改主Agent配置';
        $detail = "主要负责人 · 并行 $parallel · 最多尝试 $attempts";
    } else {
        $enabled = flag($body['enabled'] ?? null);
        $status = $enabled ? '启用' : '停用';
        if ($page === 'agents/role') {
            $id = strtolower($id);
            check(preg_match('/^[a-z][a-z0-9-]{1,47}$/D',$id) && $id !== 'lead', '请检查职位编号，不能替换主要负责人');
            $kind = agentText($body['kind'] ?? null,12);
            check(in_array($kind,['specialist','reviewer'],true), '请选择专业或审核职位');
            $detail = agentText($body['name'] ?? null,60);
            $fields = [$detail,$kind,agentText($body['description'] ?? null,240),agentText($body['soul'] ?? null,8000,20),
                agentText($body['defaultPrompt'] ?? null,12000,20),$enabled,$stamp,$id];
            if (one('SELECT id FROM agent_roles WHERE id=?',[$id])) {
                check($revision !== null, '该职位编号已存在',409);
                $result = sql('UPDATE agent_roles SET name=?,kind=?,description=?,soul=?,default_prompt=?,enabled=?,updated=?,
                    revision=revision+1 WHERE id=? AND `system`=0 AND revision=?', [...$fields,number($revision,1)]);
                $action = '编辑Agent职位';
            } else {
                check($revision === null, '找不到此 Agent 职位',404);
                $result = sql('INSERT INTO agent_roles(name,kind,description,soul,default_prompt,enabled,updated,id,created)
                    VALUES(?,?,?,?,?,?,?,?,?)', [...$fields,$stamp]);
                $action = '新增Agent职位';
            }
        } elseif ($page === 'agents/lead-skill') {
            $name = scalar('SELECT name FROM agent_lead_skills WHERE id=?',[$id]);
            check($name, '找不到此负责人技能',404);
            $result = sql('UPDATE agent_lead_skills SET instructions=?,enabled=?,updated=?,revision=revision+1 WHERE id=? AND revision=?',
                [agentText($body['instructions'] ?? null,4000,20),$enabled,$stamp,$id,number($revision,1)]);
            $action = '修改负责人技能';
            $detail = "$name · $status";
        } elseif ($page === 'agents/role-status') {
            $role = one('SELECT name,`system` FROM agent_roles WHERE id=?',[$id]);
            check($role, '找不到此 Agent 职位',404);
            check(!$role['system'] || $enabled, '主要负责人不能停用');
            $result = sql('UPDATE agent_roles SET enabled=?,updated=?,revision=revision+1 WHERE id=? AND revision=?',
                [$enabled,$stamp,$id,number($revision,1)]);
            $action = $status.'Agent职位';
            $detail = $role['name'];
        } else {
            $source = array_column(agentDefaults()['skills'],null,'id')[$id] ?? null;
            check($source, '找不到此技能来源',404);
            $result = sql('UPDATE agent_skills SET enabled=?,updated=?,revision=revision+1 WHERE id=? AND pinned_commit=? AND revision=?',
                [$enabled,$stamp,$id,$source['pinned_commit'],number($revision,1)]);
            $action = $status.'Agent技能';
            $detail = $source['name'];
        }
    }
    check($result->rowCount() === 1, '配置已变更，请刷新后再编辑',409);
    audit($actor,$action,$detail);
    return ['ok'=>true];
}
