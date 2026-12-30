<?php
declare(strict_types=1);
namespace ThinkBeyond;

use PDO;
use Pdo\Sqlite;
use Throwable;

require __DIR__.'/core.php';
require __DIR__.'/models.php';
require __DIR__.'/jobs.php';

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

function importLegacy(string $path): void
{
    check(!demo() && extension_loaded('pdo_sqlite') && is_file($path), '请指定停服备份的 SQLite 文件并启用 pdo_sqlite');
    $old = new Sqlite('sqlite:'.realpath($path), null, null, [Sqlite::ATTR_OPEN_FLAGS=>Sqlite::OPEN_READONLY]);
    $old->exec('PRAGMA trusted_schema=OFF');
    $old->beginTransaction();
    $version = $old->query('PRAGMA user_version')->fetchColumn();
    check($version >= 0 && $version <= 3 && $old->query('PRAGMA quick_check')->fetchColumn() === 'ok'
        && !$old->query('PRAGMA foreign_key_check')->fetch(), '旧库版本或完整性异常');
    // Read only business tables in foreign-key order. Never import sessions.
    $tables = ['settings'=>0,'accounts'=>0,'models'=>0,'retail_quotes'=>3,'channel_state'=>2,
        'purchase_prices'=>3,'jobs'=>0,'calls'=>1,'ledger'=>0,'audit'=>0,'reviews'=>0,'reports'=>0];
    foreach ($tables as $table=>$since) {
        if ($version < $since) {
            continue;
        }
        $fields = sql("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        $source = $old->query("SELECT * FROM `$table`");
        $columns = [];
        for ($i=0; $i<$source->columnCount(); ++$i) {
            $columns[] = $source->getColumnMeta($i)['name'];
        }
        $optional = match ($table) {
            'jobs'=>$version < 1 ? ['quote_revision'] : [],
            'calls'=>array_merge($version < 2 ? ['connected','validated','structured'] : [],
                $version < 3 ? ['purchase','cache_read','cache_write','response_model','response_id','usage_invalid'] : []),
            default=>[],
        };
        check(!array_diff($fields, $columns, $optional) && !array_diff($columns, $fields), '旧库字段不匹配，请核对版本');
        $names = '`'.implode('`,`',$columns).'`';
        $marks = implode(',',array_fill(0,count($columns),'?'));
        $insert = db()->prepare("INSERT INTO `$table` ($names) VALUES ($marks)");
        while ($row = $source->fetch(PDO::FETCH_NUM)) {
            $insert->execute($row);
        }
    }
    if ($version < 3) {
        sql('INSERT INTO retail_quotes SELECT id,revision,price,channel,upstream FROM models');
    }
    check(one('SELECT id FROM settings WHERE id=1') && !one("SELECT id FROM jobs WHERE status='pending'"),
        '请先在旧服务处理未完成的任务，再备份迁移');
    check(!one("SELECT id FROM accounts WHERE verifier='disabled'"), '请勿导入演示库');
    $old->commit();
}

function install(?string $legacy, bool $upgrade): void
{
    check(PHP_SAPI === 'cli' && PHP_VERSION_ID >= 80600 && PHP_INT_SIZE === 8, '请使用 64 位 PHP 8.6 CLI');
    foreach (['pdo_mysql','mbstring','bcmath','curl','zip','ctype'] as $ext) {
        check(extension_loaded($ext), '缺少 PHP 扩展 '.$ext);
    }
    check(is_array(rules(['op'=>'defaults'])), '规则校验程序不可用');
    db(!$upgrade);
    $lock = 'tb:init:'.substr(hash('sha256', getenv('TB_DB_NAME')), 0, 32);
    check(scalar('SELECT GET_LOCK(?,5)', [$lock]), '另一个安装进程正在运行');
    $tables = sql('SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
    $mode = demo() ? 'demo' : 'live';
    $ddl = file_get_contents(__DIR__.'/schema.sql');
    preg_match_all('/CREATE TABLE IF NOT EXISTS (\w+)/', $ddl, $known);
    if (!$tables) {
        check(!$upgrade, '升级时未找到原数据库');
        db()->exec(substr($ddl, strrpos($ddl, 'CREATE TABLE')));
        sql('INSERT INTO service_meta VALUES(1,0,?)', [$legacy === null ? $mode : 'import']);
    }
    check(!$tables || in_array('service_meta', $tables, true), '不能覆盖已有数据库');
    $meta = one('SELECT schema_version,mode FROM service_meta WHERE id=1');
    $expectedMode = $legacy !== null && ($meta['schema_version'] ?? null) === 0 ? 'import' : $mode;
    check($meta && $meta['mode'] === $expectedMode && $meta['schema_version'] >= 0
        && $meta['schema_version'] <= SCHEMA_VERSION, '数据库版本或运行模式不匹配');
    $version = $meta['schema_version'];
    if ($version === 0) {
        check(!$upgrade && !array_diff($tables,$known[1]), '安装表不匹配');
        foreach (explode(';', $ddl) as $statement) {
            if (trim($statement) !== '') {
                db()->exec($statement);
            }
        }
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
        check(!array_diff($known[1],$tables), '基础表不完整，请从备份恢复');
    }
    // MySQL DDL commits implicitly. Each additive step can safely run again.
    if ($version === 1) {
        db()->exec("CREATE TABLE IF NOT EXISTS update_policy (
            id INT PRIMARY KEY, automatic TINYINT NOT NULL DEFAULT 0,
            proxy_host VARCHAR(253) NOT NULL DEFAULT '', proxy_port INT NOT NULL DEFAULT 0,
            revision INT NOT NULL DEFAULT 1
        ) ENGINE=InnoDB");
        transaction(function () {
            sql('INSERT IGNORE INTO update_policy(id) VALUES(1)');
            sql('UPDATE service_meta SET schema_version=2 WHERE id=1');
        });
    }
    ready();
    check(one('SELECT revision FROM update_policy WHERE id=1'), '升级设置表不完整');
}

try {
    $arg = $argv[1] ?? null;
    check($argc <= 2 && (!$arg || $arg === '--upgrade' || str_starts_with($arg, '--sqlite=')), '安装参数错误');
    install($arg && str_starts_with($arg,'--sqlite=') ? substr($arg,9) : null, $arg === '--upgrade');
    echo "思无界安装检查通过，数据库版本 ".SCHEMA_VERSION."。\n";
} catch (Throwable $e) {
    fwrite(STDERR, ($e instanceof Problem ? $e->getMessage() : '安装失败，请核对数据库权限、旧库格式和运行环境。')."\n");
    exit(1);
}
