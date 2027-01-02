<?php
declare(strict_types=1);
namespace ThinkBeyond;

use PDO;
use Pdo\Sqlite;

require_once __DIR__.'/agents.php';
require_once __DIR__.'/assets.php';

function seedAgentRoles(array $roles): void
{
    $stamp = now();
    foreach ($roles as $role) {
        if (!one('SELECT id FROM agent_roles WHERE id=?',[$role['id']])) {
            sql('INSERT INTO agent_roles(id,name,kind,description,soul,default_prompt,`system`,created,updated)
                VALUES(?,?,?,?,?,?,?,?,?)', [$role['id'],$role['name'],$role['kind'],$role['description'],
                $role['soul'],$role['prompt'],$role['system'],$stamp,$stamp]);
        }
    }
}

// Fresh installs, old MySQL databases and SQLite imports share the same defaults.
// All seeding and the version change commit together, after the additive DDL.
function seedAgentCatalog(): void
{
    $catalog = agentDefaults();
    $stamp = now();
    seedAgentRoles($catalog['roles']);
    $s = $catalog['settings'];
    if (!one('SELECT id FROM agent_settings WHERE id=1')) {
        sql('INSERT INTO agent_settings(id,main_role,soul,default_prompt,question_policy,max_parallel,max_attempts,revision,updated)
            VALUES(1,?,?,?,?,?,?,1,?)', [$s['mainRole'],$s['soul'],$s['defaultPrompt'],$s['questionPolicy'],
            $s['maxParallel'],$s['maxAttempts'],$stamp]);
    }
    foreach ($catalog['leadSkills'] as $position=>$skill) {
        if (!one('SELECT id FROM agent_lead_skills WHERE id=?',[$skill['id']])) {
            sql('INSERT INTO agent_lead_skills(id,position,name,instructions,enabled,revision,updated) VALUES(?,?,?,?,1,1,?)',
                [$skill['id'],$position,$skill['name'],$skill['instructions'],$stamp]);
        }
    }
    foreach ($catalog['skills'] as $source) {
        if (!one('SELECT id FROM agent_skills WHERE id=?',[$source['id']])) {
            sql('INSERT INTO agent_skills(id,pinned_commit,enabled,revision,updated) VALUES(?,?,0,1,?)',
                [$source['id'],$source['pinned_commit'],$stamp]);
        }
    }
    check(scalar("SELECT COUNT(*) FROM agent_roles WHERE `system`<>0 OR kind='lead'") === 1
        && one("SELECT id FROM agent_roles WHERE id='lead' AND `system`=1 AND kind='lead' AND enabled=1")
        && one("SELECT id FROM agent_settings WHERE id=1 AND main_role='lead' AND max_parallel BETWEEN 1 AND 8
            AND max_attempts BETWEEN 1 AND 3"), '负责人配置不完整，请核对备份');
}

function seed(): void
{
    sql('INSERT INTO settings(id,gift) VALUES(1,?)', [demo() ? 100 : 0]);
    $models = demo() ? [
        ['轻量版 · 模拟','sandbox','demo-light',2],
        ['进阶版 · 模拟','sandbox','demo-plus',8],
    ] : [
        ['DeepSeek Flash','deepseek','deepseek-flash',2],
        ['GPT-4.1 mini','openai','gpt-4.1-mini',4],
        ['DeepSeek Pro','deepseek','deepseek-v4-pro',8],
    ];
    foreach ($models as [$name,$channel,$upstream,$price]) {
        saveModel(compact('name','channel','upstream','price') + ['enabled'=>true,'description'=>''], null);
    }
    if (demo()) {
        addAccount('演示管理员', 'disabled', 'admin', 120, null);
    }
}

// MySQL 5.7 has no ADD COLUMN IF NOT EXISTS. Every DDL operation can be resumed
// after a partial upgrade. Apply the same shape before importing a SQLite backup.
const EXTENSIONS = [
    4=>['calls'=>['budget_revision'=>'INT','reserved_pico'=>'DECIMAL(50,0)','posted_pico'=>'DECIMAL(50,0)',
        'anomaly'=>'TINYINT NOT NULL DEFAULT 0','reviewed'=>'BIGINT','pause_revision'=>'INT']],
    5=>['accounts'=>['risk_group'=>"VARCHAR(32) NOT NULL DEFAULT 'default'",'risk_version'=>'INT NOT NULL DEFAULT 0',
        'cooldown_until'=>'BIGINT NOT NULL DEFAULT 0','suspended'=>'TINYINT NOT NULL DEFAULT 0','risk_reset'=>'BIGINT NOT NULL DEFAULT 0'],
        'jobs'=>['policy_revision'=>'INT','policy_group'=>'VARCHAR(32)']],
    8=>['jobs'=>['team'=>'INT','team_revision'=>'CHAR(64)'],'calls'=>['agent_role'=>'VARCHAR(48)']],
    9=>['agent_teams'=>['bindings'=>"VARCHAR(1024) NOT NULL DEFAULT '[]'"],
        'calls'=>['compute_group'=>'INT','compute_upstream'=>'VARCHAR(100)','compute_points'=>'INT','compute_rule'=>'TEXT']],
    // Key 11 exceeds every legacy SQLite layout, so imports always project this column away.
    11=>['calls'=>['compute_account'=>'INT']],
];

function extendSchema(array $versions): void
{
    foreach ($versions as $version) {
        foreach (EXTENSIONS[$version] as $table=>$fields) {
            $existing = sql("SHOW COLUMNS FROM $table")->fetchAll(PDO::FETCH_COLUMN);
            $clauses = [];
            foreach ($fields as $column=>$type) {
                if (!in_array($column,$existing,true)) {
                    $clauses[] = "ADD COLUMN $column $type";
                }
            }
            if ($clauses) {
                mysqlStep('扩展业务字段', fn()=>db()->exec("ALTER TABLE $table ".implode(',', $clauses)));
            }
        }
    }
}

function createTables(string $ddl, array $tables): void
{
    foreach (explode(';', $ddl) as $statement) {
        if (preg_match('/CREATE TABLE IF NOT EXISTS (\w+)/', $statement, $match)
            && in_array($match[1],$tables,true)) {
            mysqlStep('建表', fn()=>db()->exec($statement));
        }
    }
}

function seedRiskPolicy(): void
{
    if (one('SELECT revision FROM risk_policies LIMIT 1')) {
        return;
    }
    $groups = [];
    foreach (['default'=>[10,10000],'free'=>[3,10],'standard'=>[10,100],'premium'=>[10,300]] as $name=>[$minute,$daily]) {
        $groups[$name] = ['minute'=>$minute,'daily'=>$daily,'chars'=>240,'tasks'=>['create','edit','remix'],
            'models'=>$name === 'default' ? null : []];
    }
    sql("INSERT INTO risk_policies(revision,rules,actor,note,created) VALUES(1,?,NULL,'保留原账号上限',0)",
        [encode(['threshold'=>4,'cooldown'=>5,'groups'=>$groups])]);
}

function legacyRows(Sqlite $old, string $table, array $fields, int $version): array
{
    $source = $old->query("SELECT * FROM `$table`");
    $columns = [];
    for ($i=0; $i<$source->columnCount(); ++$i) {
        $columns[] = $source->getColumnMeta($i)['name'];
    }
    // A v5 backup may retain empty columns from a later compute migration.
    // Only project a complete, unused extension. Reject partial schemas and live usage.
    if ($version === 5 && $table === 'calls' && array_diff($columns, $fields)) {
        $metering = ['compute_group','compute_upstream','compute_points','compute_rule'];
        $extra = array_diff($columns, $fields);
        check(!array_diff($extra, $metering) && !array_diff($metering, $extra)
            && !array_diff($fields, $columns), '旧库字段不匹配，请核对版本');
        check(!$old->query('SELECT 1 FROM calls WHERE compute_group IS NOT NULL OR compute_upstream IS NOT NULL
            OR compute_points IS NOT NULL OR compute_rule IS NOT NULL LIMIT 1')->fetchColumn(),
            '旧库含算力计量记录，无法无损迁移，请保留原库');
        $columns = $fields;
        $source = $old->query('SELECT `'.implode('`,`',$fields).'` FROM calls');
    }
    $optional = match ($table) {
        'jobs'=>$version < 1 ? ['quote_revision'] : [],
        'calls'=>array_merge($version < 2 ? ['connected','validated','structured'] : [],
            $version < 3 ? ['purchase','cache_read','cache_write','response_model','response_id','usage_invalid'] : []),
        default=>[],
    };
    check(!array_diff($fields, $columns, $optional) && !array_diff($columns, $fields), '旧库字段不匹配，请核对版本');
    return [$columns, $source];
}

function importLegacy(string $path): void
{
    check(!demo() && extension_loaded('pdo_sqlite') && is_file($path), '请指定停服备份的 SQLite 文件并启用 pdo_sqlite');
    $old = new Sqlite('sqlite:'.realpath($path), null, null, [Sqlite::ATTR_OPEN_FLAGS=>Sqlite::OPEN_READONLY]);
    $old->exec('PRAGMA trusted_schema=OFF');
    $old->beginTransaction();
    $version = $old->query('PRAGMA user_version')->fetchColumn();
    check($version >= 0 && $version <= 10 && $old->query('PRAGMA quick_check')->fetchColumn() === 'ok'
        && !$old->query('PRAGMA foreign_key_check')->fetch(), '旧库版本或完整性异常');
    // Read only business tables in foreign-key order. Never import sessions.
    $present = $old->query("SELECT name FROM sqlite_schema WHERE type='table'")->fetchAll(PDO::FETCH_COLUMN);
    $has = fn($name)=>in_array($name,$present,true);
    // Agent-only v4/v5 predate the budget and risk branches that reused those numbers.
    $agentOnly = in_array($version,[4,5],true) && $has('agent_roles') && !$has('budgets');
    $layout = $agentOnly ? 3 : $version;
    $agents = $agentOnly || $version >= 6;
    $tables = ['settings','accounts','models'];
    if ($layout >= 3) {
        array_push($tables,'retail_quotes','purchase_prices');
    }
    if ($layout >= 2) {
        $tables[] = 'channel_state';
    }
    if ($layout >= 4) {
        $tables[] = 'budgets';
    }
    if ($layout >= 5) {
        array_push($tables,'risk_policies','risk_decisions');
    }
    if ($agents) {
        array_push($tables,'agent_roles','agent_settings');
        if ($version === 5 || $version >= 7) {
            $tables[] = 'agent_lead_skills';
        }
    }
    if ($layout >= 8) {
        $tables[] = 'agent_teams';
    }
    if ($layout >= 9) {
        array_push($tables,'compute_accounts','compute_pricing','compute_groups');
    }
    if ($layout >= 10) {
        array_push($tables,'asset_catalog','asset_parts');
    }
    $tables[] = 'jobs';
    if ($layout >= 1) {
        $tables[] = 'calls';
    }
    array_push($tables,'ledger','audit','reviews','reports');
    foreach (['work_versions','game_forks','game_comments'] as $name) {
        if ($has($name)) {
            $tables[] = $name;
        }
    }
    // Do not silently drop data from a mixed-version backup. Only empty leftover tables are harmless.
    foreach (['budgets','risk_policies','risk_decisions','agent_roles','agent_settings','agent_lead_skills',
        'agent_teams','compute_accounts','compute_pricing','compute_groups','compute_group_members','asset_catalog','asset_parts'] as $name) {
        if ($has($name) && !in_array($name,$tables,true)) {
            check(!$old->query("SELECT 1 FROM $name LIMIT 1")->fetchColumn(), '旧库版本与业务表不匹配，请保留备份');
        }
    }
    foreach ($tables as $table) {
        check($has($table),'旧库缺少业务表，请核对版本');
        if ($table === 'asset_parts') {
            [, $source] = legacyRows($old,$table,['asset_id','slot','content'],$version);
            while ($part = $source->fetch(PDO::FETCH_ASSOC)) {
                storeAssetParts($part['asset_id'],$part['slot'],$part['content']);
            }
            continue;
        }
        $fields = sql("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        foreach (EXTENSIONS as $since=>$extensions) {
            if ($layout < $since) {
                $fields = array_diff($fields,array_keys($extensions[$table] ?? []));
            }
        }
        [$columns, $source] = legacyRows($old, $table, $fields, $version);
        $names = '`'.implode('`,`',$columns).'`';
        $marks = implode(',',array_fill(0,count($columns),'?'));
        $insert = db()->prepare("INSERT INTO `$table` ($names) VALUES ($marks)");
        while ($row = $source->fetch(PDO::FETCH_NUM)) {
            $insert->execute($row);
        }
    }
    if ($layout >= 5) {
        check(one('SELECT revision FROM risk_policies LIMIT 1'), '旧库缺少风控策略');
    }
    if ($agents) {
        // Keep approvals only for the same pinned source. Never import external content or URLs.
        $trusted = array_column(agentDefaults()['skills'],null,'id');
        foreach ($old->query('SELECT id,role_id,pinned_commit,enabled,revision,updated FROM agent_skills') as $row) {
            $source = $trusted[$row['id']] ?? null;
            if ($source && $source['pinned_commit'] === $row['pinned_commit'] && $source['role_id'] === $row['role_id']) {
                sql('INSERT INTO agent_skills(id,pinned_commit,enabled,revision,updated) VALUES(?,?,?,?,?)',
                    [$row['id'],$row['pinned_commit'],$row['enabled'],$row['revision'],$row['updated']]);
            }
        }
        check(one("SELECT id FROM agent_roles WHERE id='lead' AND `system`=1 AND enabled=1")
            && !one("SELECT id FROM agent_roles WHERE id<>'lead' AND (`system`<>0 OR kind NOT IN ('specialist','reviewer'))")
            && one("SELECT id FROM agent_settings WHERE id=1 AND main_role='lead' AND max_parallel BETWEEN 1 AND 8
                AND max_attempts BETWEEN 1 AND 3"), '旧库负责人配置不完整，请核对备份');
    }
    if ($version < 3) {
        sql('INSERT INTO retail_quotes SELECT id,revision,price,channel,upstream FROM models');
    }
    check(one('SELECT id FROM settings WHERE id=1') && !one("SELECT id FROM jobs WHERE status='pending'"),
        '请先在旧服务处理未完成的任务，再备份迁移');
    check(!one("SELECT id FROM accounts WHERE verifier='disabled'"), '请勿导入演示库');
    // MySQL 5.7 parses CHECK but does not enforce it. Validate before committing the import.
    check(!one('SELECT id FROM accounts WHERE balance < 0 OR balance > 1000000000 LIMIT 1'),
        '旧库账号积分超出范围，请先核对旧库');
    $old->commit();
}

function mysqlProfile(string $server): array
{
    check(!str_contains(strtolower($server),'mariadb')
        && preg_match('/^(5\.7|8\.\d+)\.\d+(?=[^0-9.]|$)/D', $server, $match)
        && version_compare($match[0],'5.7.9','>='),
        'MySQL 版本不支持，请使用 MySQL 5.7.9 及以上的 5.7 系列或 MySQL 8.x，不支持 MariaDB', 400, 'mysql_version');
    $legacy = $match[1] === '5.7';
    return ['version'=>$match[0], 'data'=>$legacy ? 'utf8mb4_bin' : 'utf8mb4_0900_as_cs',
        'name'=>$legacy ? 'utf8mb4_unicode_520_ci' : 'utf8mb4_0900_as_ci'];
}

function mysqlStep(string $stage, callable $work): mixed
{
    try {
        return $work();
    } catch (\PDOException $e) {
        // Never expose driver messages, connection details or SQL in web or CLI diagnostics.
        [$code,$hint] = match ((int)($e->errorInfo[1] ?? $e->getCode())) {
            2002,2003,2005,2006,2013 => ['connect','请检查宝塔 MySQL 服务是否启动，以及主机和端口是否正确'],
            1045,1130,1698,2054,2061 => ['auth','认证失败，请核对数据库用户名、密码、允许访问的主机和认证方式'],
            1044,1142,1143,1227,1370 => ['permission','权限不足，请在宝塔创建空库并为专用账号授予该库的建表、索引、外键和读写权限'],
            1049 => ['database','数据库不存在，请先在宝塔创建指定空库'],
            1273,1253,1115 => ['collation','排序规则或字符集不可用，请检查 MySQL 版本及 utf8mb4 支持'],
            1071,1235,1286,1305 => ['capability','请检查 MySQL 版本、InnoDB、索引及 JSON 函数支持'],
            1062 => ['duplicate','存在重复记录，请核对旧库账号和模型名称是否存在排序冲突'],
            default => ['init','请核对数据库权限、表结构及可用空间'],
        };
        throw new Problem(400, "MySQL {$stage}失败，$hint", 'mysql_'.$code);
    }
}

// With $create=false this uses only connection-local settings and read-only queries.
function mysqlTarget(array $connection, bool $create): array
{
    $pdo = mysqlStep('连接', fn()=>connectMysql($connection,false));
    $profile = mysqlStep('版本检测', function () use ($pdo) {
        $profile = mysqlProfile($pdo->query('SELECT VERSION()')->fetchColumn());
        $engine = $pdo->query("SELECT SUPPORT FROM information_schema.engines WHERE ENGINE='InnoDB'")->fetchColumn();
        check(in_array($engine,['YES','DEFAULT'],true), '请在 MySQL 中启用 InnoDB 引擎', 400, 'mysql_engine');
        $collations = $pdo->query("SELECT COLLATION_NAME FROM information_schema.collations
            WHERE COLLATION_NAME IN ('{$profile['data']}','{$profile['name']}')")->fetchAll(PDO::FETCH_COLUMN);
        check(count($collations) === 2, 'MySQL 缺少所需的 utf8mb4 排序规则', 400, 'mysql_collation');
        check($pdo->query("SELECT JSON_UNQUOTE(JSON_EXTRACT('[1]', '$[0]'))")->fetchColumn() === '1',
            'MySQL 不支持报表所需的 JSON 函数', 400, 'mysql_capability');
        return $profile;
    });
    $name = $connection['name']; // Validated as ASCII letters, digits and underscores by connectMysql.
    $exists = mysqlStep('选择数据库', function () use ($pdo,$name) {
        try {
            $pdo->exec("USE `$name`");
            return true;
        } catch (\PDOException $e) {
            if (($e->errorInfo[1] ?? null) !== 1049) {
                throw $e;
            }
            return false;
        }
    });
    if (!$exists && $create) {
        mysqlStep('建库', function () use ($pdo,$name,$profile) {
            $pdo->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE {$profile['data']}");
            $pdo->exec("USE `$name`");
        });
    }
    return [$pdo,$profile,$exists];
}

function installationChecks(?string $directory = null): array
{
    $checks = [];
    $add = function (string $label, bool $ok, string $fix, string $detail = '可用') use (&$checks) {
        $checks[] = ['label'=>$label, 'ok'=>$ok, 'detail'=>$ok ? $detail : $fix];
    };
    $add('PHP', PHP_VERSION_ID >= 80600 && PHP_INT_SIZE === 8, '请切换站点至 64 位 PHP 8.6 或更高版本',
        PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION.'.'.PHP_RELEASE_VERSION.' · 64 位');
    foreach (['pdo_mysql','mbstring','bcmath','curl','zip','ctype'] as $ext) {
        $add($ext, extension_loaded($ext), "请在宝塔当前站点的 PHP 扩展中启用 {$ext}，重启 PHP 服务");
    }
    $canRun = true;
    foreach (['proc_open','proc_close'] as $function) {
        $enabled = function_exists($function);
        $canRun = $canRun && $enabled;
        $add($function, $enabled, "请检查站点 PHP 的禁用函数设置，规则程序需要 $function");
    }
    if ($directory !== null) {
        $add('private 目录', is_writable($directory), '请授予站点 PHP 进程对 private 目录的读写权限');
    }
    $engine = false;
    if ($canRun) {
        try {
            $engine = is_array(@rules(['op'=>'defaults']));
        } catch (\Throwable) {
            // Report a fixed hint instead of the executable path or system error.
        }
    }
    $add('规则程序', $engine, $canRun ? '请核对系统架构和规则文件，Linux 须有执行权限（755）' : '请先启用进程函数');
    return $checks;
}

function requireEnvironment(array $checks): void
{
    foreach ($checks as $row) {
        check($row['ok'], $row['detail'], 503, 'environment');
    }
}

function install(?string $legacy, bool $upgrade): void
{
    requireEnvironment(installationChecks());
    installDatabase($legacy,$upgrade);
}

function installDatabase(?string $legacy, bool $upgrade, ?array $web = null): void
{
    $connection = $web ?? databaseSettings();
    [$pdo,$profile,$exists] = mysqlTarget($connection,!$upgrade);
    check(!$upgrade || $exists, '升级时未找到原数据库');
    db($pdo);
    mysqlStep('初始化', fn()=>initializeSchema($connection, $profile, $legacy, $upgrade, $web !== null));
}

function initializeSchema(array $connection, array $profile, ?string $legacy, bool $upgrade, bool $browser): void
{
    $lock = 'tb:init:'.substr(hash('sha256', $connection['name']), 0, 32);
    check(scalar('SELECT GET_LOCK(?,5)', [$lock]), '另一个安装进程正在运行');
    $tables = sql('SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
    // Web setup stays unavailable to ordinary requests until the administrator exists.
    $mode = $browser ? 'web' : (demo() ? 'demo' : 'live');
    $ddl = strtr(file_get_contents(__DIR__.'/schema.sql'), [
        '{{name_collation}}'=>$profile['name'], '{{data_collation}}'=>$profile['data'],
    ]);
    preg_match_all('/CREATE TABLE IF NOT EXISTS (\w+)/', $ddl, $known);
    if (!$tables) {
        check(!$upgrade, '升级时未找到原数据库');
        mysqlStep('建表', fn()=>db()->exec(substr($ddl, strrpos($ddl, 'CREATE TABLE'))));
        sql('INSERT INTO service_meta VALUES(1,0,?)', [$legacy === null ? $mode : 'import']);
    }
    check(!$tables || in_array('service_meta', $tables, true), '不能覆盖已有数据库');
    $meta = one('SELECT schema_version,mode FROM service_meta WHERE id=1');
    $expectedMode = $legacy !== null && ($meta['schema_version'] ?? null) === 0 ? 'import' : $mode;
    check($meta && $meta['mode'] === $expectedMode && $meta['schema_version'] >= 0
        && $meta['schema_version'] <= SCHEMA_VERSION, '数据库版本或运行模式不匹配');
    $version = $meta['schema_version'];
    $mailTables = ['account_emails','mail_attempts'];
    $assetTables = ['asset_catalog','asset_parts'];
    $serviceTables = ['budgets','risk_policies','risk_decisions','compute_accounts','compute_pricing','compute_groups'];
    $memberTables = ['compute_group_members'];
    // Two v7 releases introduced different tables. Resume only the missing side.
    // v8 keeps the same partial-layout repair: rebuild whichever side is missing.
    if ($version === 7 || $version === 8) {
        if (!array_diff($assetTables,$tables) && !in_array('compute_groups',$tables,true)) {
            $version = 6;
        } elseif (!array_diff($serviceTables,$tables) && !in_array('asset_parts',$tables,true)) {
            $version = 6;
        }
    }
    // Earlier mail releases used v3/v4 before the team tables were introduced.
    if (in_array($version,[3,4],true) && !array_diff($mailTables,$tables) && !in_array('agent_teams',$tables,true)) {
        $version = in_array('agent_settings',$tables,true) ? 3 : 2;
    }
    if ($version === 0) {
        check(!$upgrade && !array_diff($tables,$known[1]), '安装表不匹配');
        foreach (explode(';', $ddl) as $statement) {
            if (trim($statement) !== '') {
                mysqlStep('建表', fn()=>db()->exec($statement));
            }
        }
        extendSchema(array_keys(EXTENSIONS));
        transaction(function () use ($legacy,$mode) {
            if ($legacy === null) {
                seed();
            } else {
                importLegacy($legacy);
            }
            sql('UPDATE service_meta SET schema_version=1,mode=? WHERE id=1',[$mode]);
        });
        $version = 1;
    } else {
        check($legacy === null, '已安装，禁止再次导入');
        $required = array_filter($known[1],fn($table)=>match (true) {
            in_array($table,$mailTables,true) => false,
            in_array($table,$memberTables,true) => $version >= 8,
            in_array($table,$serviceTables,true) || in_array($table,$assetTables,true) => $version >= 7,
            in_array($table,['game_forks','game_comments'],true) => $version >= 5,
            $table === 'work_versions' => $version >= 6,
            $table === 'agent_teams' => $version >= 4,
            str_starts_with($table,'agent_') => $version >= 3,
            default => true,
        });
        check(!array_diff($required,$tables), '基础表不完整，请从备份恢复');
    }
    // MySQL DDL commits implicitly. Each additive step can safely run again.
    if ($version === 1) {
        mysqlStep('建表', fn()=>db()->exec("CREATE TABLE IF NOT EXISTS update_policy (
            id INT PRIMARY KEY, automatic TINYINT NOT NULL DEFAULT 0,
            proxy_host VARCHAR(253) NOT NULL DEFAULT '', proxy_port INT NOT NULL DEFAULT 0,
            revision INT NOT NULL DEFAULT 1
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE={$profile['data']}"));
        transaction(function () {
            sql('INSERT IGNORE INTO update_policy(id) VALUES(1)');
            sql('UPDATE service_meta SET schema_version=2 WHERE id=1');
        });
        $version = 2;
    }
    if ($version >= 3) {
        // Catalog additions also ship without schema changes. Respect edited
        // and disabled roles, and never replace a missing system account.
        transaction(fn()=>seedAgentRoles(array_filter(agentDefaults()['roles'], fn($role)=>!$role['system'])));
    }
    if ($version === 2) {
        foreach (explode(';', $ddl) as $statement) {
            if (str_starts_with(trim($statement),'CREATE TABLE IF NOT EXISTS agent_')) {
                mysqlStep('建表', fn()=>db()->exec($statement));
            }
        }
        transaction(function () {
            seedAgentCatalog();
            sql('UPDATE service_meta SET schema_version=3 WHERE id=1');
        });
        $version = 3;
    }
    if ($version === 3) {
        foreach (explode(';', $ddl) as $statement) {
            if (str_starts_with(trim($statement),'CREATE TABLE IF NOT EXISTS agent_teams ')) {
                mysqlStep('建表', fn()=>db()->exec($statement));
            }
        }
        extendSchema([8]);
        sql('UPDATE service_meta SET schema_version=4 WHERE id=1');
        $version = 4;
    }
    // Some v4 packages shipped without mail. Repair both fresh and existing sites on install/upgrade.
    if (array_diff($mailTables,$tables)) {
        foreach (explode(';', $ddl) as $statement) {
            if (preg_match('/CREATE TABLE IF NOT EXISTS (\w+)/', $statement, $match)
                && in_array($match[1],$mailTables,true)) {
                mysqlStep('建表', fn()=>db()->exec($statement));
            }
        }
    }
    sql('SELECT email,owner FROM account_emails LIMIT 0');
    sql('SELECT id,recipient,ip_hash,created,digest,failures FROM mail_attempts LIMIT 0');
    if ($version === 4) {
        createTables($ddl,['game_forks','game_comments']);
        transaction(function () {
            sql("INSERT IGNORE INTO game_forks(review,parent_id)
                SELECT id, JSON_UNQUOTE(JSON_EXTRACT(snapshot,CONCAT('$.line[',JSON_LENGTH(snapshot,'$.line')-1,'].id')))
                FROM reviews WHERE JSON_LENGTH(snapshot,'$.line')>0");
            sql('UPDATE service_meta SET schema_version=5 WHERE id=1');
        });
        $version = 5;
    }
    if ($version === 5) {
        createTables($ddl,['work_versions']);
        sql('UPDATE service_meta SET schema_version=6 WHERE id=1');
        $version = 6;
    }
    if ($version === 6) {
        extendSchema([4,5,9]);
        $indexes = sql('SHOW INDEX FROM calls')->fetchAll(PDO::FETCH_COLUMN,2);
        foreach (['calls_period'=>'currency,started','calls_anomaly'=>'anomaly'] as $index=>$columns) {
            if (!in_array($index,$indexes,true)) {
                mysqlStep('扩展计量索引', fn()=>db()->exec("ALTER TABLE calls ADD INDEX $index ($columns)"));
            }
        }
        // Finish the columns and backfill before the last table in either layout appears.
        createTables($ddl,['risk_policies']);
        transaction(function () {
            seedRiskPolicy();
            sql('UPDATE calls SET posted_pico=cost_pico WHERE posted_pico IS NULL AND cost_pico IS NOT NULL
                 AND budget_revision IS NULL AND anomaly=0 AND reviewed IS NULL');
        });
        createTables($ddl,[...$serviceTables,...$assetTables]);
        sql('UPDATE service_meta SET schema_version=7 WHERE id=1');
        $version = 7;
    }
    if ($version === 7) {
        // v8 adds ordered group members and records the account that served each call.
        createTables($ddl,$memberTables);
        extendSchema([11]);
        transaction(function () {
            sql('INSERT IGNORE INTO compute_group_members(group_id,account_id,priority,created,updated)
                SELECT id,account_id,0,created,updated FROM compute_groups');
            sql('UPDATE service_meta SET schema_version=8 WHERE id=1');
        });
        $version = 8;
    }
    ready($mode);
    check(one("SELECT id FROM agent_settings WHERE id=1 AND main_role='lead'"), '负责人配置不完整');
    check(one('SELECT revision FROM update_policy WHERE id=1'), '升级设置表不完整');
}
