<?php
declare(strict_types=1);
namespace ThinkBeyond;

use Throwable;

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require __DIR__.'/core.php';
require __DIR__.'/models.php';
require __DIR__.'/jobs.php';
require __DIR__.'/installer.php';

try {
    $arg = $argv[1] ?? null;
    check($argc <= 2 && (!$arg || $arg === '--upgrade' || str_starts_with($arg, '--sqlite=')), '安装参数错误');
    install($arg && str_starts_with($arg,'--sqlite=') ? substr($arg,9) : null, $arg === '--upgrade');
    echo "思无界安装检查通过，数据库版本 ".SCHEMA_VERSION."。\n";
} catch (Throwable $e) {
    fwrite(STDERR, ($e instanceof Problem ? $e->getMessage() : '安装失败，请核对数据库权限、旧库格式和运行环境。')."\n");
    exit(1);
}
