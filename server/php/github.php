<?php
declare(strict_types=1);
namespace ThinkBeyond;

const GITHUB_API = 'https://api.github.com/repos/1764305279/ThinkBeyond';
const ADMIN_ASSET = 'ThinkBeyond-Admin.zip';
const CHECKSUMS = 'SHA256SUMS.txt';
const GITHUB_TOKEN_FILE = 'github-token';

function normalizeGitHubToken(mixed $value): string
{
    check(is_string($value) && $value !== '' && strlen($value) <= 255
        && !preg_match('/[\x00-\x20\x7f]/', $value), 'GitHub 授权配置无效', 503);
    return $value;
}

function privateGitHubTokenPath(): string
{
    return privateDirectory().'/'.GITHUB_TOKEN_FILE;
}

function readPrivateGitHubToken(): ?string
{
    $path = privateGitHubTokenPath();
    if (!is_file($path)) {
        return null;
    }
    $token = file_get_contents($path);
    check(is_string($token), 'GitHub 授权配置无效', 503);
    $token = trim($token);
    return $token === '' ? null : normalizeGitHubToken($token);
}

function githubToken(): ?string
{
    $environment = getenv('TB_GITHUB_TOKEN');
    if (is_string($environment) && $environment !== '') {
        return normalizeGitHubToken($environment);
    }
    return readPrivateGitHubToken();
}

function githubTokenStatus(): array
{
    $environment = getenv('TB_GITHUB_TOKEN');
    if (is_string($environment) && $environment !== '') {
        normalizeGitHubToken($environment);
        return ['authorized'=>true,'tokenSource'=>'environment'];
    }
    $token = readPrivateGitHubToken();
    return ['authorized'=>$token !== null,'tokenSource'=>$token === null ? null : 'private'];
}

function writePrivateGitHubToken(string $token): void
{
    $path = privateGitHubTokenPath();
    $dir = dirname($path);
    check(is_dir($dir), '无法保存 GitHub 授权，请检查 private 目录权限', 503);
    $tmp = $path.'.'.bin2hex(random_bytes(8));
    $file = @fopen($tmp, 'xb');
    check($file, '无法保存 GitHub 授权，请检查 private 目录权限', 503);
    try {
        check(chmod($tmp,0600) && fwrite($file,$token."\n") === strlen($token) + 1 && fflush($file),
            '无法保存 GitHub 授权，请检查 private 目录权限', 503);
        fclose($file);
        check(rename($tmp,$path), '无法保存 GitHub 授权，请检查 private 目录权限', 503);
    } finally {
        if (is_resource($file)) {
            fclose($file);
        }
        if (is_file($tmp)) {
            unlink($tmp);
        }
    }
}

function clearPrivateGitHubToken(): void
{
    $path = privateGitHubTokenPath();
    check(!is_file($path) || unlink($path), '无法清除 GitHub 授权，请检查 private 目录权限', 503);
}

// Use independent handles. Neither ambient HTTP proxies nor API credentials
// should follow a redirect to the release storage service.
function updateRequest(string $url, array $headers, array $policy, int $limit): array
{
    $curl = curl_init($url);
    $data = '';
    $proxy = $policy['proxy_host'];
    curl_setopt_array($curl, [
        CURLOPT_HTTPHEADER=>$headers, CURLOPT_USERAGENT=>'ThinkBeyond-Updater/1',
        CURLOPT_FOLLOWLOCATION=>false, CURLOPT_CONNECTTIMEOUT=>8, CURLOPT_TIMEOUT=>90,
        CURLOPT_SSL_VERIFYHOST=>2, CURLOPT_SSL_VERIFYPEER=>true,
        CURLOPT_PROXY=>$proxy, CURLOPT_NOPROXY=>'', CURLOPT_PROXYTYPE=>CURLPROXY_SOCKS5_HOSTNAME,
        CURLOPT_PROXYPORT=>$policy['proxy_port'],
        CURLOPT_WRITEFUNCTION=>static function ($handle, string $chunk) use (&$data,$limit) {
            if (strlen($data)+strlen($chunk)>$limit) {
                return 0;
            }
            $data .= $chunk;
            return strlen($chunk);
        },
    ]);
    check(curl_exec($curl) !== false, '访问 GitHub 失败，请检查网络、代理和下载大小', 502);
    return [curl_getinfo($curl,CURLINFO_RESPONSE_CODE),$data,curl_getinfo($curl,CURLINFO_REDIRECT_URL)];
}

function github(string $path, array $policy, callable $send, ?array $asset=null): mixed
{
    $headers = ['Accept: '.($asset ? 'application/octet-stream' : 'application/vnd.github+json')];
    $token = githubToken();
    if ($token) {
        $headers[] = 'Authorization: Bearer '.$token;
    }
    $limit = $asset['size'] ?? 2097152;
    [$status,$bytes,$redirect] = $send(GITHUB_API.$path,$headers,$policy,max($limit,4096));
    if ($asset && $status === 302) {
        check(is_string($redirect) && preg_match('~^https://(?:release-assets|objects)\.githubusercontent\.com/[^\s]+$~D',$redirect),
            '升级包下载地址不受信任',502);
        [$status,$bytes] = $send($redirect, [], $policy, $limit);
    }
    check($status === 200, in_array($status,[401,403,404],true)
        ? '请检查 GitHub 私仓读取权限、访问限额和正式版本' : 'GitHub 下载失败', 502);
    if (!$asset) {
        $result = json_decode($bytes,true,64);
        check(is_array($result), 'GitHub 返回的数据无效',502);
        return $result;
    }
    check(strlen($bytes) === $asset['size'] && hash_equals('sha256:'.hash('sha256',$bytes),$asset['digest']),
        '下载文件与 GitHub 摘要不符',502);
    return $bytes;
}

function latestRelease(array $current, array $policy, callable $send): array
{
    $release = github('/releases/latest',$policy,$send);
    $sha = $release['target_commitish'] ?? '';
    $tag = $release['tag_name'] ?? '';
    check(($release['draft'] ?? true) === false && ($release['prerelease'] ?? true) === false
        && is_string($sha) && preg_match('/^[a-f0-9]{40}$/D',$sha) && $tag === 'main-'.substr($sha,0,12),
        '未找到有效正式版',502);
    $ref = github('/git/ref/tags/'.$tag,$policy,$send);
    check(($ref['object']['sha'] ?? null) === $sha, '正式版标签与提交不符',502);
    $revision = $current['revision'];
    $available = false;
    $assets = [];
    if ($sha !== $current['sha']) {
        $comparison = github('/compare/'.$current['sha'].'...'.$sha.'?per_page=1',$policy,$send);
        check(in_array($comparison['status'] ?? '', ['ahead','behind'],true), '版本历史不一致，无法自动升级',409);
        if ($comparison['status'] === 'ahead') {
            $revision += number($comparison['ahead_by'] ?? null,1);
            $available = true;
            foreach ($release['assets'] ?? [] as $asset) {
                $name = $asset['name'] ?? '';
                if (!in_array($name,[ADMIN_ASSET,CHECKSUMS],true)) {
                    continue;
                }
                check(!isset($assets[$name]) && ($asset['state'] ?? '') === 'uploaded'
                    && is_int($asset['id'] ?? null) && $asset['id']>0 && is_int($asset['size'] ?? null)
                    && $asset['size']>0 && $asset['size']<=($name===CHECKSUMS ? 16384 : 33554432)
                    && preg_match('/^sha256:[0-9a-f]{64}$/D',$asset['digest'] ?? ''), '发布文件信息无效',502);
                $assets[$name] = $asset;
            }
            check(count($assets) === 2,'正式版尚未提供管理后台和校验清单',502);
        }
    }
    return compact('available','revision','sha','tag','assets');
}

function fetchPackage(array $assets, array $policy, callable $send): string
{
    $download = fn($a)=>github('/releases/assets/'.$a['id'],$policy,$send,$a);
    $checks = $download($assets[CHECKSUMS]);
    $matches = preg_grep('/  ThinkBeyond-Admin\.zip$/D',explode("\n",str_replace("\r",'',$checks)));
    check(count($matches) === 1 && reset($matches) === substr($assets[ADMIN_ASSET]['digest'],7).'  '.ADMIN_ASSET,
        '发布清单与升级包摘要不符',502);
    return $download($assets[ADMIN_ASSET]);
}
