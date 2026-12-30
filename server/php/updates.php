<?php
declare(strict_types=1);
namespace ThinkBeyond;

use ZipArchive;

require_once __DIR__.'/github.php';

function updatePolicy(): array
{
    return one('SELECT automatic,proxy_host,proxy_port,revision FROM update_policy WHERE id=1');
}

function currentBuild(): array
{
    check(defined('TB_HOME') && defined('TB_APP'), '在线升级仅适用于独立管理后台包',409);
    $info = json_decode(file_get_contents(TB_APP.'/manifest.json'),true,16);
    check(($info['format'] ?? null) === 1 && preg_match('/^[a-f0-9]{40}$/D',$info['sha'] ?? '')
        && is_int($info['revision']) && $info['revision'] > 0, '当前版本信息无效',503);
    return ['sha'=>$info['sha'],'revision'=>$info['revision']];
}

function updateSettings(): array
{
    return updatePolicy()+['build'=>defined('TB_HOME') ? currentBuild() : null]+githubTokenStatus();
}

function savePolicy(array $input, int $actor): array
{
    $host = text($input['host'] ?? null,253,0);
    check($host === '' || filter_var($host,FILTER_VALIDATE_DOMAIN,FILTER_FLAG_HOSTNAME)
        || filter_var($host,FILTER_VALIDATE_IP,FILTER_FLAG_IPV4), '请填写 SOCKS5 主机名或 IPv4 地址，不含协议、端口和凭据');
    $port = number($input['port'] ?? null,$host === '' ? 0 : 1,$host === '' ? 0 : 65535);
    $automatic = flag($input['automatic'] ?? null);
    $hasToken = array_key_exists('githubToken',$input);
    $tokenInput = $hasToken ? $input['githubToken'] : null;
    check($tokenInput === null || is_string($tokenInput), 'GitHub 授权配置无效');
    $tokenInput = is_string($tokenInput) ? trim($tokenInput) : '';
    $clearToken = flag($input['clearToken'] ?? false);
    check(!$clearToken || $tokenInput === '', '请只选择保存或清除 GitHub 授权');
    $token = $tokenInput === '' ? null : normalizeGitHubToken($tokenInput);
    check(!demo(), '演示库不允许配置后台更新',403);
    check(!$automatic || defined('TB_HOME'), '源码运行时请通过 Git 更新',409);
    $previous = null;
    // Clearing is an explicit action and must work even when the optional
    // password field is omitted from the request.
    $tokenChanged = $token !== null || $clearToken;
    if ($tokenChanged) {
        $path = privateGitHubTokenPath();
        $previous = is_file($path) ? file_get_contents($path) : false;
        check($previous !== false || !is_file($path), '无法读取 GitHub 授权配置', 503);
    }
    $expected = number($input['revision'] ?? null,1);
    try {
        if ($tokenChanged) {
            $token === null ? clearPrivateGitHubToken() : writePrivateGitHubToken($token);
        }
        transaction(function () use ($automatic,$host,$port,$expected,$actor,$tokenChanged,$token) {
            $changed = sql('UPDATE update_policy SET automatic=?,proxy_host=?,proxy_port=?,revision=revision+1 WHERE id=1 AND revision=?',
                [$automatic,$host,$port,$expected])->rowCount();
            check($changed === 1,'升级设置已变更，请刷新页面',409);
            audit($actor,'修改后台升级设置',($automatic?'定时升级':'手动升级').' · '.($host?'SOCKS5':'直连')
                .($tokenChanged ? ($token === null ? ' · 清除 GitHub 授权' : ' · 保存 GitHub 授权') : ''));
        });
    } catch (\Throwable $error) {
        if ($tokenChanged) {
            try {
                if ($previous === false) {
                    clearPrivateGitHubToken();
                } else {
                    writePrivateGitHubToken(rtrim((string)$previous, "\r\n"));
                }
            } catch (\Throwable) {
                // Keep the original validation or database error for the caller.
            }
        }
        throw $error;
    }
    return ['ok'=>true];
}

function runPhp(array $args): void
{
    $php = getenv('TB_PHP_CLI') ?: PHP_BINARY;
    check(getenv('TB_PHP_CLI') || in_array(PHP_SAPI,['cli','cli-server'],true), '请配置 PHP CLI 路径',503);
    $null = ['file',PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null','a'];
    $process = proc_open([$php,...$args],[['pipe','r'],$null,$null],$pipes);
    check(is_resource($process),'无法启动升级检查',503);
    fclose($pipes[0]);
    check(proc_close($process) === 0,'新版本预检失败，请检查 PHP 扩展、规则程序和数据库',503);
}

function stageVersion(string $dir, string $path, array $release): void
{
    $zip = new ZipArchive();
    check($zip->open($path,ZipArchive::RDONLY) === true, '升级包无法打开',502);
    try {
        $metadata = $zip->statName('app/manifest.json');
        check($zip->numFiles<=128 && $metadata && $metadata['size']<=65536, '升级包目录异常',502);
        $manifest = $zip->getFromName('app/manifest.json',65536);
        $info = json_decode($manifest,true,16);
        check(($info['format'] ?? null) === 1 && ($info['sha'] ?? null) === $release['sha']
            && ($info['revision'] ?? null) === $release['revision'] && is_array($info['files'] ?? null), '升级包与正式版本不匹配',502);
        $files = $info['files'];
        $engine = 'target/release/thinkbeyond-rules'.(PHP_OS_FAMILY === 'Windows'?'.exe':'');
        $required = ['server/php/core.php','server/php/install.php','server/php/public/index.php','server/php/schema.sql',
            'server/php/installer.php','server/php/setup.php','server/php/setup-page.php',
            'server/php/accounts.php','server/php/models.php','server/php/jobs.php','server/php/reviews.php',
            'server/php/reports.php','server/php/updates.php','server/php/github.php','server/php/scheduled.php',
            'server/admin/index.html','server/admin/ui.js','server/admin/ui.css','work/art/ThinkBeyond.svg',
            'outputs/ThinkBeyond.html','outputs/ThinkBeyond-Service.html','outputs/service-catalog.json',$engine];
        check(!array_diff($required,array_keys($files)), '缺少后台运行文件',502);
        $seen = [];
        $total = 0;
        for ($i=0; $i<$zip->numFiles; ++$i) {
            $entry = $zip->statIndex($i);
            $key = $entry['name'];
            check(!isset($seen[$key]), '升级包包含重复文件',502);
            $seen[$key] = true;
            if (in_array($key,['app/manifest.json','install.php','update.php','README.md','public/index.php','bootstrap.php'],true)) {
                continue;
            }
            $name = substr($key,4);
            check(str_starts_with($key,'app/') && isset($files[$name])
                && (in_array($name,$required,true) || preg_match('~^server/php/[a-z0-9_-]+\.php$~D',$name)
                    || in_array($name,['target/release/thinkbeyond-rules','target/release/thinkbeyond-rules.exe'],true)),
                '升级包文件范围异常',502);
            $total += $entry['size'];
            check($entry['size']>0 && $entry['size']<=16777216 && $total<=67108864,'解压文件过大',502);
            $bytes = $zip->getFromIndex($i,$entry['size']);
            check(is_string($bytes) && strlen($bytes)===$entry['size'] && hash('sha256',$bytes)===$files[$name],
                '升级包内文件损坏',502);
            unset($files[$name]);
            $file = $dir.'/'.$name;
            if (!is_dir(dirname($file))) {
                check(mkdir(dirname($file),0750,true),'无法创建新版本目录',503);
            }
            check(file_put_contents($file,$bytes)===strlen($bytes),'版本文件写入失败',503);
            if ($name === $engine && PHP_OS_FAMILY !== 'Windows') {
                check(chmod($file,0750),'无法设置规则程序权限',503);
            }
            if (str_ends_with($file,'.php')) {
                runPhp(['-l',$file]);
            }
        }
        check(!$files && file_put_contents($dir.'/manifest.json',$manifest)===strlen($manifest),'升级包内容不完整',502);
    } finally {
        $zip->close();
    }
    // Resolve the site's private directory even when checking a staged release.
    runPhp(['-d','auto_prepend_file='.TB_HOME.'/bootstrap.php',$dir.'/server/php/install.php','--upgrade']);
}

function removeStage(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    foreach (new \FilesystemIterator($dir) as $entry) {
        if ($entry->isDir() && !$entry->isLink()) {
            removeStage($entry->getPathname());
        } else {
            unlink($entry->getPathname());
        }
    }
    rmdir($dir);
}

function updateService(string $action, ?int $actor, ?string $expected=null, ?callable $send=null): array
{
    $send ??= updateRequest(...);
    $current = currentBuild();
    check(!demo(), '演示库不允许在线升级',403);
    check(in_array($action,['check','install','scheduled'],true));
    if ($action === 'scheduled') {
        check(PHP_SAPI === 'cli','仅计划任务可用',403);
    } else {
        check($actor && (account($actor)['role'] ?? '') === 'admin','无管理权限',403);
    }
    $lock = fopen(TB_HOME.'/update.lock','c');
    check($lock && flock($lock,LOCK_EX|LOCK_NB), '另一个升级任务正在运行',409);
    $tmp = $dir = $pointer = null;
    try {
        $policy = updatePolicy();
        if ($action === 'scheduled' && !$policy['automatic']) {
            return ['status'=>'disabled'];
        }
        $release = latestRelease($current,$policy,$send);
        $assets = $release['assets'];
        unset($release['assets']);
        if (!$release['available'] || $action === 'check') {
            return $release+['status'=>$release['available']?'available':'current'];
        }
        check($action === 'scheduled' || $expected === $release['sha'],'版本已变化，请重新检查',409);
        $bytes = fetchPackage($assets,$policy,$send);
        $id = bin2hex(random_bytes(8));
        $tmp = TB_HOME.'/download-'.$id.'.zip';
        $pointer = TB_HOME.'/next-'.$id;
        $target = 'versions/'.$release['sha'].'-'.$id;
        check(file_put_contents($tmp,$bytes)===strlen($bytes) && mkdir(TB_HOME.'/'.$target,0750,true),'无法暂存升级包',503);
        $dir = TB_HOME.'/'.$target;
        unset($bytes);
        stageVersion($dir,$tmp,$release);
        $active = TB_HOME.'/current';
        $previous = is_file($active) ? trim(file_get_contents($active)) : 'app';
        check(TB_HOME.'/'.$previous === TB_APP && updatePolicy()['revision'] === $policy['revision'],
            '当前版本或设置已变更，请重新检查',409);
        if ($actor) {
            check((account($actor)['enabled'] ?? false) && account($actor)['role'] === 'admin','无管理权限',403);
            audit($actor,'后台升级预检通过',$release['tag']);
        }
        check(file_put_contents($pointer,$target)===strlen($target) && rename($pointer,$active),'版本切换失败',503);
        $dir = null;
        return $release+['status'=>'installed'];
    } finally {
        foreach ([$tmp,$pointer] as $file) {
            if ($file && is_file($file)) {
                unlink($file);
            }
        }
        if ($dir) {
            removeStage($dir);
        }
        flock($lock,LOCK_UN);
        fclose($lock);
    }
}
