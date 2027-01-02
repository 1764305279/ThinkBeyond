<?php
declare(strict_types=1);
namespace ThinkBeyond;

// Only the active, verified installer set is ever served. Keep it outside the web root.
const LEGACY_MSI = 'ThinkBeyond.msi';
const INSTALLERS = ['ThinkBeyond.exe',LEGACY_MSI,'ThinkBeyond-Player-debug.apk'];
const MAX_INSTALLER = 67108864;

// Windows and Android both require canonical decimal fields and a positive build number.
function validDownloadVersion(mixed $version): bool
{
    return is_string($version) &&
        preg_match('/^(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.[1-9]\d{0,4}$/D',$version) === 1;
}

// Keep the last published version as a lower bound even while a file needs repair.
function downloadRecord(): ?array
{
    if (!defined('TB_HOME')) {
        return null;
    }
    $root = TB_HOME.'/downloads';
    $index = json_decode((string)@file_get_contents($root.'/current.json',false,null,0,4096),true,8);
    $tag = $index['tag'] ?? null;
    $version = $index['version'] ?? null;
    $dir = $index['dir'] ?? null;
    if (!is_string($tag) || !preg_match('/^main-[a-f0-9]{12}$/D',$tag) ||
        !validDownloadVersion($version) ||
        !is_string($dir) || !preg_match('/^[a-f0-9]{16}$/D',$dir)) {
        return null;
    }
    $files = [];
    if (!is_array($index['files'] ?? null)) {
        return null;
    }
    foreach (INSTALLERS as $name) {
        if ($name === LEGACY_MSI && !array_key_exists($name,$index['files'])) {
            continue;
        }
        $sha256 = $index['files'][$name]['sha256'] ?? null;
        $size = $index['files'][$name]['size'] ?? null;
        if (!is_string($sha256) || !preg_match('/^[a-f0-9]{64}$/D',$sha256) ||
            !is_int($size) || $size<1 || $size>MAX_INSTALLER) {
            return null;
        }
        $files[$name] = compact('sha256','size');
    }
    return compact('tag','version','dir','files');
}

function downloadIndex(): ?array
{
    $record = downloadRecord();
    if (!$record) {
        return null;
    }
    foreach ($record['files'] as $name=>$info) {
        if (@filesize(TB_HOME.'/downloads/'.$record['dir'].'/'.$name) !== $info['size']) {
            return null;
        }
    }
    return $record;
}

function sendDownloadText(string $text, bool $head): never
{
    header('Content-Length: '.strlen($text));
    if (!$head) {
        echo $text;
    }
    exit;
}

function serveDownload(string $key, bool $head): never
{
    $index = downloadIndex();
    if ($key === 'index.json') {
        sendDownloadText(encode($index && downloadFilesIntact($index) ? ['tag'=>$index['tag'],'version'=>$index['version'],'files'=>$index['files']] : ['tag'=>null]),$head);
    }
    check($index && str_starts_with($key,$index['tag'].'/'),'该下载版本不可用，请刷新下载页',404);
    $name = substr($key,strlen($index['tag'])+1);
    header('Content-Security-Policy: default-src \'none\'; sandbox');
    if ($name === CHECKSUMS) {
        header('Content-Type: text/plain; charset=utf-8');
        header('Content-Disposition: attachment; filename="'.CHECKSUMS.'"');
        $text = '';
        foreach ($index['files'] as $file=>$info) {
            $text .= $info['sha256'].'  '.$file."\n";
        }
        sendDownloadText($text,$head);
    }
    check(isset($index['files'][$name]),'没有此安装包',404);
    $file = TB_HOME.'/downloads/'.$index['dir'].'/'.$name;
    $stream = @fopen($file,'rb');
    check($stream,'安装包不可用',503);
    $hash = hash_init('sha256');
    hash_update_stream($hash,$stream);
    check(hash_equals($index['files'][$name]['sha256'],hash_final($hash)) && rewind($stream),
        '安装包校验失败，已停止分发',503);
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="'.$name.'"');
    header('Content-Length: '.$index['files'][$name]['size']);
    if (!$head) {
        fpassthru($stream);
    }
    exit;
}

function syncDownloads(int $actor, mixed $expected, ?callable $send=null): array
{
    check(!demo() && (account($actor)['role'] ?? '') === 'admin','无管理权限',403);
    $current = currentBuild();
    check($expected === $current['sha'],'后台版本已变化，请刷新后重试',409);
    $send ??= updateRequest(...);
    $lock = lockUpdater();
    try {
        $policy = updatePolicy();
        $policy['proxy'] = updateProxy($policy);
        $release = verifiedRelease($policy,$send);
        check($release['target_commitish'] === $expected,'请先升级到最新正式版，再同步安装包',409);
        return publishDownloads($release,$policy,$send,$actor,TB_APP);
    } finally {
        flock($lock,LOCK_UN);
        fclose($lock);
    }
}

function downloadFilesIntact(array $active): bool
{
    foreach ($active['files'] as $name=>$info) {
        if (@hash_file('sha256',TB_HOME.'/downloads/'.$active['dir'].'/'.$name) !== $info['sha256']) {
            return false;
        }
    }
    return true;
}

// Called with the site update lock held, immediately after switching versions or on a repair.
function publishDownloads(array $release, array $policy, callable $send, ?int $actor, string $activePath): array
{
    $root = TB_HOME.'/downloads';
    $dir = bin2hex(random_bytes(8));
    $stage = "$root/$dir";
    $pointer = "$root/$dir.json";
    try {
        $tag = $release['tag_name'];
        check(preg_match_all('/^Windows 版 (\S+) /m',$release['body'] ?? '',$matches) === 1 &&
            validDownloadVersion($matches[1][0]),
            '无法核对客户端版本号',502);
        $version = $matches[1][0];
        $active = downloadRecord();
        if ($active) {
            // Windows compares the whole version. Android uses only the build number.
            $repair = $active['tag'] === $tag && $active['version'] === $version;
            $newer = version_compare($version,$active['version'],'>') &&
                (int)explode('.',$version)[2] > (int)explode('.',$active['version'])[2];
            check($repair || $newer,'客户端版本未前进，已保留原下载版本',409);
        }
        $assets = [];
        foreach ($release['assets'] ?? [] as $asset) {
            $name = $asset['name'] ?? '';
            if (!in_array($name,[...INSTALLERS,CHECKSUMS],true)) {
                continue;
            }
            check(!isset($assets[$name]) && ($asset['state'] ?? '') === 'uploaded' &&
                is_int($asset['id'] ?? null) && $asset['id']>0 && is_int($asset['size'] ?? null) &&
                $asset['size']>0 && $asset['size']<=($name===CHECKSUMS ? 16384 : MAX_INSTALLER) &&
                is_string($asset['digest'] ?? null) && preg_match('/^sha256:[0-9a-f]{64}$/D',$asset['digest']),
                '发布文件信息无效',502);
            $assets[$name] = $asset;
        }
        check(isset($assets[CHECKSUMS]),'正式版安装包或校验清单尚未齐备',502);
        $fetch = static fn($asset)=>github('/releases/assets/'.$asset['id'],$policy,$send,$asset);
        $lines = preg_split('/\r?\n/',$fetch($assets[CHECKSUMS]));
        $files = [];
        foreach (INSTALLERS as $name) {
            $matches = preg_grep('/  '.preg_quote($name,'/').'$/D',$lines);
            if ($name === LEGACY_MSI && !isset($assets[$name]) && !$matches) {
                continue;
            }
            check(isset($assets[$name]),'正式版安装包尚未齐备',502);
            $sha256 = substr($assets[$name]['digest'],7);
            check(count($matches) === 1 && reset($matches) === $sha256.'  '.$name,'安装包清单与摘要不符',502);
            $files[$name] = ['sha256'=>$sha256,'size'=>$assets[$name]['size']];
        }
        if ($active && $active['tag'] === $tag && $active['version'] === $version &&
            $active['files'] === $files && downloadFilesIntact($active)) {
            return ['tag'=>$tag];
        }
        check(mkdir($stage,0750,true),'无法创建安装包目录',503);
        foreach ($files as $name=>$info) {
            check(file_put_contents("$stage/$name",$fetch($assets[$name])) === $info['size'] &&
                hash_file('sha256',"$stage/$name") === $info['sha256'],'安装包写入校验失败',503);
        }
        $currentPath = is_file(TB_HOME.'/current') ? trim(file_get_contents(TB_HOME.'/current')) : 'app';
        check(TB_HOME.'/'.$currentPath === $activePath,'站点已变更，请刷新后重试',409);
        if ($actor) {
            $user = account($actor);
            check(($user['enabled'] ?? false) && $user['role'] === 'admin','账号已变更，请刷新后重试',403);
            audit($actor,'网站安装包校验通过',$tag);
        }
        $json = encode(compact('tag','version','dir','files'));
        check(file_put_contents($pointer,$json) === strlen($json),'无法写入安装包索引',503);
        check(rename($pointer,"$root/current.json"),'未能切换下载版本',503);
        $stage = null;
        return ['tag'=>$tag];
    } finally {
        if ($stage && is_dir($stage)) {
            removeStage($stage);
        }
        if (is_file($pointer)) {
            unlink($pointer);
        }
    }
}
