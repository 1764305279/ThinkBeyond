<?php
declare(strict_types=1);
namespace ThinkBeyond;

use ZipArchive;

require_once __DIR__.'/github.php';
require_once __DIR__.'/downloads.php';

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
    $policy = updatePolicy();
    $proxy = updateProxy($policy);
    $build = defined('TB_HOME') ? currentBuild() : null;
    $downloadTag = downloadIndex()['tag'] ?? null;
    return $policy + [
        'build'=>$build, 'downloadTag'=>$downloadTag,
        'downloadsPending'=>$build && TB_APP !== TB_HOME.'/app' &&
            $downloadTag !== 'main-'.substr($build['sha'],0,12),
        'phpCliConfigured'=>updateCli() !== null,
        'proxyType'=>$proxy['type'], 'proxyAuthenticated'=>$proxy['user'] !== '',
    ] + githubTokenStatus();
}

// Saving and upgrading must agree on the endpoint and its private credentials.
function lockUpdater()
{
    $lock = @fopen(TB_HOME.'/update.lock','c');
    check($lock, '无法打开升级锁，请检查站点目录权限',503);
    check(flock($lock,LOCK_EX|LOCK_NB), '另一个升级任务正在运行',409);
    return $lock;
}

function proxySettings(array $input, string $host, int $port, array $policy): array
{
    $previous = updateProxy($policy);
    $type = $input['proxyType'] ?? $previous['type'];
    check(in_array($type,['socks5','http'],true), '请选择 HTTP 或 SOCKS5 代理');
    $user = $input['proxyUser'] ?? '';
    $password = $input['proxyPassword'] ?? '';
    $clear = flag($input['clearProxyAuth'] ?? false);
    check(is_string($user) && is_string($password) && strlen($user)<=255 && strlen($password)<=255
        && !preg_match('/[\x00-\x1f\x7f]/',$user.$password) && ($type !== 'http' || !str_contains($user,':')),
        '请检查代理账号和密码的格式');
    check(($user === '') === ($password === ''), '请同时填写代理账号和密码，或同时留空');
    check($user === '' || (!$clear && $host !== '' && trim($user) !== ''), '请填写代理地址，且不要同时保存和清除代理认证');
    if (!$clear && $user === '' && $policy['proxy_host'] === $host && $policy['proxy_port'] === $port
        && $previous['type'] === $type) {
        $user = $previous['user'];
        $password = $previous['password'];
    }
    return compact('host','port','type','user','password');
}

function savePolicy(array $input, int $actor): array
{
    $host = text($input['host'] ?? null,253,0);
    check($host === '' || filter_var($host,FILTER_VALIDATE_DOMAIN,FILTER_FLAG_HOSTNAME)
        || filter_var($host,FILTER_VALIDATE_IP,FILTER_FLAG_IPV4), '请填写代理主机名或 IPv4 地址，不含协议、端口和凭据');
    $port = number($input['port'] ?? null,$host === '' ? 0 : 1,$host === '' ? 0 : 65535);
    $automatic = flag($input['automatic'] ?? null);
    $tokenInput = $input['githubToken'] ?? '';
    check(is_string($tokenInput), 'GitHub 授权配置无效');
    $tokenInput = trim($tokenInput);
    $clearToken = flag($input['clearToken'] ?? false);
    check(!$clearToken || $tokenInput === '', '请只选择保存或清除 GitHub 授权');
    $token = $tokenInput === '' ? null : normalizeGitHubToken($tokenInput);
    check(!demo(), '演示库不允许配置后台更新',403);
    check(!$automatic || defined('TB_HOME'), '源码运行时请通过 Git 更新',409);
    $expected = number($input['revision'] ?? null,1);
    $lock = defined('TB_HOME') ? lockUpdater() : null;
    $restore = [];
    try {
        transaction(function () use ($input,$automatic,$host,$port,$expected,$actor,$clearToken,$token,&$restore) {
            $policy = updatePolicy();
            check($policy['revision'] === $expected,'升级设置已变更，请刷新页面',409);
            $proxy = proxySettings($input,$host,$port,$policy);
            $files = [UPDATE_PROXY_FILE => $host !== '' && ($proxy['type'] === 'http' || $proxy['user'] !== '')
                ? encode($proxy)."\n" : null];
            if ($token !== null || $clearToken) {
                $files[GITHUB_TOKEN_FILE] = $token === null ? null : $token."\n";
            }
            sql('UPDATE update_policy SET automatic=?,proxy_host=?,proxy_port=?,revision=revision+1 WHERE id=1',
                [$automatic,$host,$port]);
            audit($actor,'修改后台升级设置',($automatic?'定时升级':'手动升级').' · '.($host !== '' ? strtoupper($proxy['type']) : '直连')
                .($clearToken ? ' · 清除 GitHub 授权' : ($token !== null ? ' · 保存 GitHub 授权' : '')));
            foreach ($files as $name=>$bytes) {
                $before = readUpdateFile($name);
                if ($before !== $bytes) {
                    storePrivateSetting($name,$bytes);
                    $restore[$name] = $before;
                }
            }
        });
    } catch (\Throwable $error) {
        foreach ($restore as $name=>$bytes) {
            storePrivateSetting($name,$bytes);
        }
        throw $error;
    } finally {
        if ($lock) {
            fclose($lock);
        }
    }
    return ['ok'=>true];
}

function updateCli(): ?string
{
    $path = trim((string)getenv('TB_PHP_CLI'));
    return $path !== '' ? $path : (in_array(PHP_SAPI,['cli','cli-server'],true) ? PHP_BINARY : null);
}

function checkUpdateCli(): void
{
    runPhp(['-r','exit(PHP_SAPI === "cli" && PHP_INT_SIZE === 8 && PHP_VERSION_ID >= 80600 ? 0 : 1);'],
        '无法运行 PHP CLI，请检查 TB_PHP_CLI 指向的文件、执行权限及 PHP 版本（64 位 8.6 或更高）。');
}

function runPhp(array $args, string $failure='新版本预检失败，请检查 PHP 扩展、规则程序和数据库'): void
{
    $php = updateCli();
    check($php !== null, '请配置 PHP CLI 路径。在站点进程池中设置 env[TB_PHP_CLI]，保存后重载 PHP-FPM。',503);
    check(function_exists('proc_open') && function_exists('proc_close'), '后台升级需要启用 proc_open 和 proc_close。',503);
    $null = ['file',PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null','a'];
    $process = @proc_open([$php,...$args],[['pipe','r'],$null,$null],$pipes);
    check(is_resource($process),$failure,503);
    fclose($pipes[0]);
    check(proc_close($process) === 0,$failure,503);
}

function updateEntryTotal(int $size, int $total): int
{
    check($size>0 && $size<=64*1024*1024 && $total+$size<=192*1024*1024,'解压文件过大',502);
    return $total+$size;
}

function validUpdateEntrySize(string $name, int $size, int $total): bool
{
    $page = in_array($name, ['outputs/ThinkBeyond.html', 'outputs/ThinkBeyond-Service.html'], true);
    return $size > 0 && $size <= ($page ? 64 : 16) * 1024 * 1024 && $total <= 160 * 1024 * 1024;
}

function stageVersion(string $dir, string $path, array $release, ?\Closure $progress=null): void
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
            'server/php/agents.php','server/php/compute.php','server/php/teams.php','server/php/budget.php','server/php/risk.php','server/php/assets.php','server/php/accounts.php','server/php/mail.php','server/php/models.php','server/php/jobs.php','server/php/reviews.php','server/php/community.php',
            'server/php/reports.php','server/php/updates.php','server/php/github.php','server/php/scheduled.php',
            'server/php/downloads.php','server/php/download.php',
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
            check(validUpdateEntrySize($name, $entry['size'], $total),'解压文件过大',502);
            $bytes = $zip->getFromIndex($i,$entry['size']);
            check(is_string($bytes) && strlen($bytes)===$entry['size'] && hash('sha256',$bytes)===$files[$name],
                '升级包内文件损坏',502);
            unset($files[$name]);
            $file = $dir.'/'.$name;
            if (!is_dir(dirname($file))) {
                check(mkdir(dirname($file),0750,true),'无法创建新版本目录',503);
            }
            check(file_put_contents($file,$bytes)===strlen($bytes),'版本文件写入失败',503);
            unset($bytes);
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
    $progress?->__invoke(90,'正在检查规则程序和数据库…');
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

function updateService(string $action, ?int $actor, ?string $expected=null, ?callable $send=null,
    ?\Closure $progress=null): array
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
    $lock = lockUpdater();
    $tmp = $dir = $pointer = null;
    try {
        $policy = updatePolicy();
        if ($action === 'scheduled' && !$policy['automatic']) {
            return ['status'=>'disabled'];
        }
        $policy['proxy'] = updateProxy($policy);
        $progress?->__invoke(5,'正在核对正式版…');
        $release = latestRelease($current,$policy,$send);
        if (isset($release['reason'])) {
            check($action !== 'install',$release['message'],409,$release['reason']);
            return $release+['status'=>'unavailable'];
        }
        $assets = $release['assets'] ?? [];
        unset($release['assets']);
        $same = $release['sha'] === $current['sha'];
        if ($action === 'check' || (!$release['available'] && !$same)) {
            return $release+['status'=>$release['available']?'available':'current'];
        }
        check($action === 'scheduled' || $expected === $release['sha'],'版本已变化，请重新检查',409);
        if ($same) {
            $active = downloadIndex();
            $synced = $active && $active['tag'] === $release['tag'] && downloadFilesIntact($active);
            if (!$synced) {
                $progress?->__invoke(15,'正在补齐当前版本的安装包…');
                $synced = tryPublishDownloads($assets['release'],$policy,$send,$actor,TB_APP);
            }
            return $release+['status'=>'current','downloadsSynced'=>$synced];
        }
        $progress?->__invoke(15,'正在检查 PHP CLI…');
        checkUpdateCli();
        $progress?->__invoke(20,'正在核对校验清单…');
        $bytes = fetchPackage($assets,$policy,$send,$progress);
        $progress?->__invoke(75,'正在解压并校验版本文件…');
        $id = bin2hex(random_bytes(8));
        $tmp = TB_HOME.'/download-'.$id.'.zip';
        $pointer = TB_HOME.'/next-'.$id;
        $target = 'versions/'.$release['sha'].'-'.$id;
        check(file_put_contents($tmp,$bytes)===strlen($bytes) && mkdir(TB_HOME.'/'.$target,0750,true),'无法暂存升级包',503);
        $dir = TB_HOME.'/'.$target;
        unset($bytes);
        stageVersion($dir,$tmp,$release,$progress);
        $progress?->__invoke(96,'正在切换版本…');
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
        $progress?->__invoke(98,'正在同步并校验 Windows 和 Android 安装包…');
        $synced = tryPublishDownloads($assets['release'],$policy,$send,$actor,TB_HOME.'/'.$target);
        return $release+['status'=>'installed','downloadsSynced'=>$synced];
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

function tryPublishDownloads(array $release, array $policy, callable $send, ?int $actor, string $path): bool
{
    try {
        publishDownloads($release,$policy,$send,$actor,$path);
        return true;
    } catch (\Throwable) {
        // The application is active. Keep serving the previous complete download set.
        return false;
    }
}
