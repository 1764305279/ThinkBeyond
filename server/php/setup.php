<?php
declare(strict_types=1);
namespace ThinkBeyond;

use Throwable;

require_once __DIR__.'/installer.php';

const WRITE_ERROR = '无法保存安装文件，请检查站点 private 目录的写入权限和磁盘空间';

function writePrivateFile(string $path, string $content): void
{
    $tmp = $path.'.'.bin2hex(random_bytes(8));
    $file = @fopen($tmp, 'xb');
    check($file, WRITE_ERROR, 503);
    try {
        check(chmod($tmp,0600) && fwrite($file,$content) === strlen($content) && fflush($file), WRITE_ERROR, 503);
        fclose($file);
        check(rename($tmp,$path), WRITE_ERROR, 503);
    } finally {
        if (is_resource($file)) {
            fclose($file);
        }
        if (is_file($tmp)) {
            unlink($tmp);
        }
    }
}

function withInstallLock(callable $action): mixed
{
    $dir = privateDirectory();
    check(is_dir($dir) || @mkdir($dir,0700) || is_dir($dir), WRITE_ERROR, 503);
    $lock = @fopen($dir.'/install.lock','c');
    check($lock, WRITE_ERROR, 503);
    try {
        check(flock($lock,LOCK_EX|LOCK_NB), '另一项安装正在进行，请稍后刷新', 409);
        clearstatcache();
        check(needsInstallation(), '安装入口已关闭', 409);
        return $action($dir);
    } finally {
        fclose($lock);
    }
}

function installationPage(): never
{
    withInstallLock(function (string $dir) {
        $file = $dir.'/install-code.txt';
        if (!is_file($file)) {
            writePrivateFile($file, bin2hex(random_bytes(16))."\n");
        }
    });
    $nonce = bin2hex(random_bytes(16));
    header('Content-Type: text/html; charset=utf-8');
    header("Content-Security-Policy: default-src 'none'; img-src 'self'; connect-src 'self'; "
        ."style-src 'nonce-$nonce'; script-src 'nonce-$nonce'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    require __DIR__.'/setup-page.php';
    exit;
}

function activateDatabase(string $dir, array $connection, string $name, string $prepared): int
{
    $pending = $dir.'/pending';
    $file = $pending.'/database.json';
    $id = null;
    if (is_file($file)) {
        // A crash between MySQL commit and the final directory rename must not create a second admin.
        check(json_decode(file_get_contents($file),true) === $connection,
            '安装尚未完成，请使用上次的数据库连接信息重试', 409);
        db(connectMysql($connection));
        if (scalar('SELECT mode FROM service_meta WHERE id=1') === 'live') {
            ready();
            $row = one("SELECT id,verifier FROM accounts WHERE role='admin' AND name=? AND enabled=1", [$name]);
            check($row && password_verify($prepared,$row['verifier']), '请使用上次创建的管理员账号和密码重试', 409);
            $id = $row['id'];
        }
    }
    if ($id === null) {
        installDatabase(null,false,$connection);
        check(is_dir($pending) || mkdir($pending,0700), WRITE_ERROR, 503);
        if (!is_file($file)) {
            writePrivateFile($file,encode($connection));
        }
        $verifier = password_hash($prepared,PASSWORD_DEFAULT);
        $id = transaction(function () use ($name,$verifier) {
            check(!one('SELECT id FROM accounts LIMIT 1'), '请使用独立空库安装', 409);
            $id = addAccount($name,$verifier,'admin',0,null);
            check(sql("UPDATE service_meta SET mode='live' WHERE id=1 AND mode='web'")->rowCount() === 1,
                '安装状态已变更，请刷新页面', 409);
            return $id;
        });
    }
    // Publish configuration and the install marker together, outside public and all release directories.
    check(rename($pending,$dir.'/installed'), WRITE_ERROR, 503);
    unlink($dir.'/install-code.txt');
    return $id;
}

function verifyInstaller(string $dir, array $body): void
{
    $code = trim((string)@file_get_contents($dir.'/install-code.txt'));
    check(strlen($code) === 32 && is_string($body['code'] ?? null) && hash_equals($code,trim($body['code'])),
        '安装码不正确，请在站点文件管理器中核对', 403);
}

function browserConnection(array $body): array
{
    return [
        'host'=>text($body['host'] ?? null,253), 'port'=>text($body['port'] ?? null,5),
        'name'=>text($body['database'] ?? null,64), 'user'=>text($body['user'] ?? null,32),
        'password'=>$body['dbPassword'] ?? null,
    ];
}

function inspectDatabase(string $dir, array $connection): array
{
    [$pdo,$profile,$exists] = mysqlTarget($connection,false);
    $version = $profile['version'];
    $pending = $dir.'/pending/database.json';
    if (is_file($pending)) {
        check($exists && json_decode(file_get_contents($pending),true) === $connection,
            '安装尚未完成，请使用上次的数据库连接信息重试', 409);
    }
    if (!$exists) {
        return compact('version') + ['state'=>'missing',
            'detail'=>'数据库尚未创建，请在宝塔创建空库，或由有建库权限的账号在安装时创建'];
    }
    $tables = $pdo->query('SHOW TABLES')->fetchAll(\PDO::FETCH_COLUMN);
    if (!$tables) {
        return compact('version') + ['state'=>'empty','detail'=>'已连接空库，建表和写入权限将在安装时验证'];
    }
    if (in_array('service_meta',$tables,true)) {
        $mode = $pdo->query('SELECT mode FROM service_meta WHERE id=1')->fetchColumn();
        if ($mode === 'web' || ($mode === 'live' && is_file($pending))) {
            return compact('version') + ['state'=>'resume','detail'=>'检测到未完成的安装，请使用原管理员信息重试'];
        }
    }
    throw new Problem(409,'数据库非空，请使用独立空库，已有站点请从备份恢复配置','mysql_occupied');
}

function checkInstallation(array $body): array
{
    return withInstallLock(function (string $dir) use ($body) {
        verifyInstaller($dir,$body);
        $checks = installationChecks($dir);
        if (!array_key_exists('database',$body)) {
            return ['ok'=>!in_array(false,array_column($checks,'ok'),true),'checks'=>$checks];
        }
        requireEnvironment($checks);
        $connection = browserConnection($body);
        $database = mysqlStep('检查数据库', fn()=>inspectDatabase($dir,$connection));
        return ['ok'=>true,'database'=>$database];
    });
}

function installFromBrowser(array $body): array
{
    $id = withInstallLock(function (string $dir) use ($body) {
        verifyInstaller($dir,$body);
        requireEnvironment(installationChecks($dir));
        [$name,$prepared] = accountCredentials($body,true);
        check($body['password'] === ($body['confirm'] ?? null), '两次输入的管理员密码不一致');
        $connection = browserConnection($body);
        return mysqlStep('创建管理员', fn()=>activateDatabase($dir,$connection,$name,$prepared));
    });
    try {
        sessionFor($id);
    } catch (Throwable) {
        // Installation is durable. The admin can still sign in at /admin/.
        error_log('ThinkBeyond initial sign-in unavailable');
    }
    return ['ok'=>true];
}
