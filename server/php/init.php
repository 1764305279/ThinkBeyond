<?php
declare(strict_types=1);
namespace ThinkBeyond;

use Throwable;

require __DIR__ . '/core.php';
require __DIR__ . '/models.php';

try {
    check(PHP_SAPI === 'cli' && PHP_VERSION_ID >= 80600, '请使用 PHP 8.6 CLI');
    foreach (['pdo_mysql', 'mbstring', 'bcmath', 'curl'] as $ext) {
        check(extension_loaded($ext), '缺少 PHP 扩展 ' . $ext);
    }
    $lock = 'tb:init:' . substr(hash('sha256', getenv('TB_DB_NAME')), 0, 32);
    check(scalar('SELECT GET_LOCK(?,5)', [$lock]), '另一个初始化进程正在运行');
    $tables = sql('SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE()')->fetchAll(\PDO::FETCH_COLUMN);
    if (in_array('service_meta', $tables, true)) {
        ready();
        echo "数据库版本与运行模式已确认。\n";
        exit;
    }
    check(!$tables, '请使用空的独立数据库，不能覆盖已有表');
    foreach (explode(';', file_get_contents(__DIR__ . '/schema.sql')) as $ddl) {
        if (trim($ddl) !== '') {
            db()->exec($ddl);
        }
    }
    transaction(function () {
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
        sql('INSERT INTO service_meta VALUES(1,1,?)', [demo() ? 'demo' : 'live']);
    });
    echo "思无界 MySQL 初始化完成。\n";
} catch (Throwable $e) {
    fwrite(STDERR, ($e instanceof Problem ? $e->getMessage() : '初始化失败，请检查数据库版本、权限和扩展。')
        . ' [' . $e->getCode() . ' ' . basename($e->getFile()) . ':' . $e->getLine() . "]\n");
    exit(1);
}
