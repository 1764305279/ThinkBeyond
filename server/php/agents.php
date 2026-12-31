<?php
declare(strict_types=1);
namespace ThinkBeyond;

// The original schema-2 installer verifies the legacy table list before upgrades.
// Add independent tables here so an existing installation can upgrade in place.
function installAgents(string $collation): void
{
    $tables = [
        'agent_roles' => 'id VARCHAR(48) PRIMARY KEY, name VARCHAR(60) NOT NULL,
            kind VARCHAR(12) NOT NULL, description VARCHAR(240) NOT NULL,
            soul TEXT NOT NULL, default_prompt MEDIUMTEXT NOT NULL,
            is_system TINYINT NOT NULL DEFAULT 0, enabled TINYINT NOT NULL DEFAULT 1',
        'agent_settings' => 'id INT PRIMARY KEY, main_role VARCHAR(48) NOT NULL,
            soul TEXT NOT NULL, default_prompt MEDIUMTEXT NOT NULL, question_policy TEXT NOT NULL,
            max_parallel INT NOT NULL, max_attempts INT NOT NULL',
        'agent_lead_skills' => 'id VARCHAR(48) PRIMARY KEY, sort_order INT NOT NULL,
            name VARCHAR(100) NOT NULL, instructions TEXT NOT NULL, enabled TINYINT NOT NULL DEFAULT 1',
        'agent_skills' => 'id VARCHAR(80) PRIMARY KEY, role_id VARCHAR(48) NOT NULL,
            name VARCHAR(160) NOT NULL, kind VARCHAR(48) NOT NULL, repo VARCHAR(255) NOT NULL,
            source_path TEXT NOT NULL, source_url TEXT NOT NULL, license VARCHAR(128) NOT NULL,
            pinned_commit CHAR(40) NOT NULL, description TEXT NOT NULL, enabled TINYINT NOT NULL DEFAULT 0',
    ];
    foreach ($tables as $name=>$fields) {
        mysqlStep('建表', fn()=>db()->exec("CREATE TABLE IF NOT EXISTS $name (
            $fields, revision INT NOT NULL DEFAULT 1, updated BIGINT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=$collation"));
    }
    $catalog = json_decode(file_get_contents(dirname(__DIR__,2).'/outputs/service-catalog.json'), true, 64, JSON_THROW_ON_ERROR);
    $agents = $catalog['agents'] ?? null;
    check(isset($agents['settings'],$agents['leadSkills'],$agents['roles'],$agents['skills']), '缺少 Agent 初始目录');
    transaction(function () use ($agents) {
        $now = now();
        $insert = static function (string $table, string $columns, array $values) use ($now): void {
            if (!one("SELECT id FROM $table WHERE id=?",[$values[0]])) {
                $params = str_repeat('?,',count($values)).'?';
                sql("INSERT INTO $table ($columns,updated) VALUES ($params)",[...$values,$now]);
            }
        };
        foreach ($agents['roles'] as $r) {
            $insert('agent_roles','id,name,kind,description,soul,default_prompt,is_system',
                [$r['id'],$r['name'],$r['kind'],$r['description'],$r['soul'],$r['prompt'],(int)$r['system']]);
        }
        $s = $agents['settings'];
        $insert('agent_settings','id,main_role,soul,default_prompt,question_policy,max_parallel,max_attempts',
            [1,$s['mainRole'],$s['soul'],$s['defaultPrompt'],$s['questionPolicy'],$s['maxParallel'],$s['maxAttempts']]);
        foreach ($agents['leadSkills'] as $i=>$r) {
            $insert('agent_lead_skills','id,sort_order,name,instructions',[$r['id'],$i,$r['name'],$r['instructions']]);
        }
        foreach ($agents['skills'] as $r) {
            $type = str_ends_with($r['path'],'/') ? 'tree' : 'blob';
            $url = "https://github.com/{$r['repo']}/$type/{$r['commit']}/{$r['path']}";
            $insert('agent_skills',AGENT_SKILL_COLUMNS,[$r['id'],$r['role'],$r['name'],$r['kind'],$r['repo'],
                $r['path'],$url,$r['license'],$r['commit'],$r['description']]);
        }
    });
}

const AGENT_SKILL_COLUMNS = 'id,role_id,name,kind,repo,source_path,source_url,license,pinned_commit,description';

function publicAgent(): array
{
    return one('SELECT r.name,r.description FROM agent_settings s JOIN agent_roles r ON r.id=s.main_role WHERE s.id=1');
}

function agentConfig(): array
{
    $settings = one('SELECT * FROM agent_settings WHERE id=1');
    $roles = sql('SELECT id,name,kind,description,is_system AS `system`,enabled,revision,soul,default_prompt
        FROM agent_roles ORDER BY is_system DESC,kind,id')->fetchAll();
    foreach ($roles as $i=>$role) {
        if ($role['id'] === $settings['main_role']) {
            $roles[$i]['soul'] = $settings['soul'];
            $roles[$i]['default_prompt'] = $settings['default_prompt'];
        }
    }
    $leadSkills = sql('SELECT id,name,instructions,enabled,revision FROM agent_lead_skills ORDER BY sort_order')->fetchAll();
    $skills = sql('SELECT '.AGENT_SKILL_COLUMNS.',enabled,revision FROM agent_skills ORDER BY role_id,id')->fetchAll();
    return compact('settings','roles','leadSkills','skills');
}

function agentContext(string $id): array
{
    $role = one('SELECT * FROM agent_roles WHERE id=?',[$id]);
    check($role,'找不到此 Agent 职位。',404);
    check($role['enabled'],'该职位已停用。',409);
    $base = ['id'=>$id,'name'=>$role['name'],'description'=>$role['description']];
    if ($role['is_system']) {
        $s = one('SELECT * FROM agent_settings WHERE id=1');
        return $base + ['soul'=>$s['soul'],'defaultPrompt'=>$s['default_prompt'],'questionPolicy'=>$s['question_policy'],
            'maxParallel'=>$s['max_parallel'],'maxAttempts'=>$s['max_attempts'],
            'skills'=>sql('SELECT id,name,instructions FROM agent_lead_skills WHERE enabled=1 ORDER BY sort_order')->fetchAll(),
            'roles'=>sql('SELECT id,name,kind,description FROM agent_roles WHERE is_system=0 AND enabled=1 ORDER BY id')->fetchAll()];
    }
    return $base + ['soul'=>$role['soul'],'defaultPrompt'=>$role['default_prompt'],
        'skills'=>sql('SELECT '.AGENT_SKILL_COLUMNS.' FROM agent_skills WHERE role_id=? AND enabled=1 ORDER BY id',[$id])->fetchAll()];
}

function editAgent(string $page, array $body, int $actor): array
{
    $read = static fn(string $key,int $max,int $min=1)=>text($body[$key] ?? null,$max,$min);
    $update = static function (string $table, string $fields, array $args, string|int $id) use ($body): void {
        $revision = number($body['revision'] ?? null,1);
        $changed = sql("UPDATE $table SET $fields,revision=revision+1,updated=? WHERE id=? AND revision=?",
            [...$args,now(),$id,$revision])->rowCount();
        check($changed,'配置已变更，请刷新后再编辑。',409);
    };
    if ($page === 'agents/settings') {
        $id = $read('mainRole',48);
        $role = one("SELECT name FROM agent_roles WHERE id=? AND is_system=1 AND enabled=1 AND kind='lead'",[$id]);
        check($role,'主 Agent 必须是启用中的负责人角色。');
        $parallel = number($body['maxParallel'] ?? null,1,8);
        $attempts = number($body['maxAttempts'] ?? null,1,3);
        $update('agent_settings','main_role=?,soul=?,default_prompt=?,question_policy=?,max_parallel=?,max_attempts=?',
            [$id,$read('soul',12000,20),$read('defaultPrompt',18000,20),$read('questionPolicy',8000,20),$parallel,$attempts],1);
        audit($actor,'修改主Agent配置',$role['name']." · 并行 $parallel · 最多尝试 $attempts");
        return ['ok'=>true];
    }
    $enabled = flag($body['enabled'] ?? null);
    if ($page === 'agents/role') {
        $id = strtolower($read('id',48));
        $kind = $read('kind',12);
        check(preg_match('/^[a-z][a-z0-9-]{1,47}$/D',$id) && $id !== 'lead'
            && in_array($kind,['specialist','reviewer'],true),'职位编号或类型不正确。');
        $args = [$read('name',60),$kind,$read('description',240),$read('soul',8000,20),$read('defaultPrompt',12000,20),$enabled];
        $old = one('SELECT is_system FROM agent_roles WHERE id=? FOR UPDATE',[$id]);
        if ($old) {
            check(!$old['is_system'],'主要负责人只能在负责人配置中编辑。');
            check(isset($body['revision']),'该职位编号已存在。',409);
            $update('agent_roles','name=?,kind=?,description=?,soul=?,default_prompt=?,enabled=?',$args,$id);
        } else {
            check(!isset($body['revision']),'找不到此 Agent 职位。',404);
            sql('INSERT INTO agent_roles(name,kind,description,soul,default_prompt,enabled,id,updated) VALUES(?,?,?,?,?,?,?,?)',
                [...$args,$id,now()]);
        }
        audit($actor,$old ? '编辑Agent职位' : '新增Agent职位',$args[0]);
        return ['ok'=>true];
    }
    [$table,$kind] = match ($page) {
        'agents/lead-skill'=>['agent_lead_skills','负责人技能'],
        'agents/role-status'=>['agent_roles','Agent职位'],
        'agents/skill-status'=>['agent_skills','Agent技能'],
    };
    $id = $read('id',$table === 'agent_skills' ? 80 : 48);
    $row = one("SELECT * FROM $table WHERE id=?",[$id]);
    check($row,'找不到该职位或技能。',404);
    check(empty($row['is_system']) || $enabled,'主要负责人不能停用。');
    if ($page === 'agents/lead-skill') {
        $update($table,'instructions=?,enabled=?',[$read('instructions',4000,20),$enabled],$id);
        audit($actor,'修改负责人技能',$row['name'].($enabled ? ' · 启用' : ' · 停用'));
    } else {
        $update($table,'enabled=?',[$enabled],$id);
        audit($actor,($enabled ? '启用' : '停用').$kind,$row['name']);
    }
    return ['ok'=>true];
}
