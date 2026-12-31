<?php
declare(strict_types=1);
namespace ThinkBeyond;

const GITHUB_API = 'https://api.github.com/repos/1764305279/ThinkBeyond';
const ADMIN_ASSET = 'ThinkBeyond-Admin.zip';
const CHECKSUMS = 'SHA256SUMS.txt';
const GITHUB_TOKEN_FILE = 'github-token';
const UPDATE_PROXY_FILE = 'update-proxy.json';

function normalizeGitHubToken(mixed $value): string
{
    check(is_string($value) && $value !== '' && strlen($value) <= 255
        && !preg_match('/[\x00-\x20\x7f]/', $value), 'GitHub 授权配置无效', 503);
    return $value;
}

function readUpdateFile(string $name): ?string
{
    $path = privateDirectory().'/'.$name;
    if (!is_file($path)) {
        return null;
    }
    $bytes = @file_get_contents($path);
    check(is_string($bytes), '无法读取升级配置，请检查 private 目录权限', 503);
    return $bytes;
}

function readPrivateGitHubToken(): ?string
{
    $token = trim(readUpdateFile(GITHUB_TOKEN_FILE) ?? '');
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

function writeUpdateFile(string $name, ?string $bytes): void
{
    $path = privateDirectory().'/'.$name;
    $error = '无法保存升级配置，请检查 private 目录权限';
    if ($bytes === null) {
        check(!is_file($path) || @unlink($path), $error, 503);
        return;
    }
    $tmp = $path.'.'.bin2hex(random_bytes(8));
    $file = @fopen($tmp, 'xb');
    check($file, $error, 503);
    try {
        check(chmod($tmp,0600) && fwrite($file,$bytes) === strlen($bytes) && fflush($file), $error, 503);
        fclose($file);
        check(@rename($tmp,$path), $error, 503);
    } finally {
        if (is_resource($file)) {
            fclose($file);
        }
        if (is_file($tmp)) {
            unlink($tmp);
        }
    }
}

// Legacy policies have only a host and port. Never reuse credentials for a different endpoint.
function updateProxy(array $policy): array
{
    $legacy = ['type'=>'socks5','user'=>'','password'=>''];
    $raw = readUpdateFile(UPDATE_PROXY_FILE);
    if ($raw === null || $policy['proxy_host'] === '') {
        return $legacy;
    }
    $proxy = json_decode($raw,true,8);
    check(is_array($proxy) && in_array($proxy['type'] ?? null,['http','socks5'],true)
        && is_string($proxy['user'] ?? null) && is_string($proxy['password'] ?? null),
        '代理配置无效，请检查 private 目录',503);
    return ($proxy['host'] ?? null) === $policy['proxy_host'] && ($proxy['port'] ?? null) === $policy['proxy_port']
        ? $proxy : $legacy;
}

// Use independent handles. Neither ambient HTTP proxies nor API credentials
// should follow a redirect to the release storage service.
function updateRequest(string $url, array $headers, array $policy, int $limit): array
{
    $curl = curl_init($url);
    $data = '';
    $onDownload = $policy['onDownload'] ?? null;
    $options = [
        CURLOPT_HTTPHEADER=>$headers, CURLOPT_USERAGENT=>'ThinkBeyond-Updater/1',
        CURLOPT_FOLLOWLOCATION=>false, CURLOPT_CONNECTTIMEOUT=>8, CURLOPT_TIMEOUT=>90,
        CURLOPT_SSL_VERIFYHOST=>2, CURLOPT_SSL_VERIFYPEER=>true,
        CURLOPT_PROXY=>$policy['proxy_host'], CURLOPT_NOPROXY=>'',
        CURLOPT_WRITEFUNCTION=>static function ($handle, string $chunk) use (&$data,$limit,$onDownload) {
            if (strlen($data)+strlen($chunk)>$limit) {
                return 0;
            }
            $data .= $chunk;
            $onDownload?->__invoke(strlen($data));
            return strlen($chunk);
        },
    ];
    if ($policy['proxy_host'] !== '') {
        $proxy = $policy['proxy'];
        $options[CURLOPT_PROXYPORT] = $policy['proxy_port'];
        $options[CURLOPT_PROXYTYPE] = $proxy['type'] === 'http' ? CURLPROXY_HTTP : CURLPROXY_SOCKS5_HOSTNAME;
        if ($proxy['type'] === 'http') {
            // Keep GitHub headers inside the tunnel and proxy authentication on CONNECT only.
            $options[CURLOPT_HTTPPROXYTUNNEL] = true;
            $options[CURLOPT_HEADEROPT] = CURLHEADER_SEPARATE;
            $options[CURLOPT_PROXYAUTH] = CURLAUTH_BASIC;
        }
        if ($proxy['user'] !== '') {
            $options[CURLOPT_PROXYUSERNAME] = $proxy['user'];
            $options[CURLOPT_PROXYPASSWORD] = $proxy['password'];
        }
    }
    check(curl_setopt_array($curl,$options), '无法设置升级网络参数', 503);
    check(curl_exec($curl) !== false, '访问 GitHub 失败，请检查网络、代理和下载大小', 502, 'github_network');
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
    if ($status !== 200) {
        [$message,$code] = match ($status) {
            401 => ['GitHub 授权失败，请检查令牌是否有效。','github_auth'],
            403 => ['GitHub 拒绝访问，请检查私仓读取权限和访问限额。','github_access'],
            404 => ['无法读取 GitHub 资源，请确认私仓读取权限和正式版是否可用。','github_access'],
            429 => ['已达到 GitHub 访问限额，请稍后重试。','github_limit'],
            default => ['GitHub 请求失败，请稍后重试。','github_http'],
        };
        throw new Problem(502,$message,$code);
    }
    if (!$asset) {
        $result = json_decode($bytes,true,64);
        check(is_array($result), 'GitHub 返回的数据无效',502);
        return $result;
    }
    check(strlen($bytes) === $asset['size'] && hash_equals('sha256:'.hash('sha256',$bytes),$asset['digest']),
        '下载文件与 GitHub 摘要不符',502);
    return $bytes;
}

function verifiedRelease(array $policy, callable $send): array
{
    $release = github('/releases/latest',$policy,$send);
    $sha = $release['target_commitish'] ?? '';
    $tag = $release['tag_name'] ?? '';
    check(($release['draft'] ?? true) === false && ($release['prerelease'] ?? true) === false
        && is_string($sha) && preg_match('/^[a-f0-9]{40}$/D',$sha) && $tag === 'main-'.substr($sha,0,12),
        '未找到有效正式版',502);
    $ref = github('/git/ref/tags/'.$tag,$policy,$send);
    check(($ref['object']['sha'] ?? null) === $sha, '正式版标签与提交不符',502);
    return $release;
}

function latestRelease(array $current, array $policy, callable $send): array
{
    $release = verifiedRelease($policy,$send);
    $sha = $release['target_commitish'];
    $tag = $release['tag_name'];
    $result = ['available'=>false,'revision'=>$current['revision'],'sha'=>$sha,'tag'=>$tag];
    if ($sha === $current['sha']) {
        return $result;
    }

    // Older desktop releases may have a checksums file but no admin package.
    check(is_array($release['assets'] ?? null) && array_is_list($release['assets']), '发布文件列表无效',502);
    $assets = [];
    foreach ($release['assets'] as $asset) {
        $name = $asset['name'] ?? null;
        check(is_string($name) && $name !== '', '发布文件名无效',502);
        if (!in_array($name,[ADMIN_ASSET,CHECKSUMS],true)) {
            continue;
        }
        check(!isset($assets[$name]), '发布文件重复',502);
        $assets[$name] = $asset;
    }
    if (!isset($assets[ADMIN_ASSET])) {
        return $result + ['reason'=>'missing_package',
            'message'=>"正式版 $tag 未提供管理后台包。已保留当前版本，请等待兼容的正式版。"];
    }
    check(isset($assets[CHECKSUMS]), '正式版缺少后台包的校验清单，无法安全升级。',502);
    foreach ($assets as $name=>$asset) {
        check(($asset['state'] ?? '') === 'uploaded'
            && is_int($asset['id'] ?? null) && $asset['id']>0 && is_int($asset['size'] ?? null)
            && $asset['size']>0 && $asset['size']<=($name===CHECKSUMS ? 16384 : 33554432)
            && is_string($asset['digest'] ?? null) && preg_match('/^sha256:[0-9a-f]{64}$/D',$asset['digest']),
            '发布文件信息无效',502);
    }

    $comparison = github('/compare/'.$current['sha'].'...'.$sha.'?per_page=1',$policy,$send);
    $status = $comparison['status'] ?? null;
    if ($status === 'behind') {
        return $result;
    }
    if ($status === 'diverged') {
        return $result + ['reason'=>'diverged',
            'message'=>"正式版 $tag 与当前后台的版本历史已分叉。已保留当前版本，请等待包含当前提交的正式版。"];
    }
    $ahead = $comparison['ahead_by'] ?? null;
    check($status === 'ahead' && is_int($ahead) && $ahead>0 && $ahead<=1000000,
        '无法确认正式版的提交历史，已停止升级。',502);
    // Keep release metadata inside the server-only field removed before API responses.
    $assets['release'] = $release;
    return [...$result,'available'=>true,'revision'=>$current['revision']+$ahead,'assets'=>$assets];
}

function fetchPackage(array $assets, array $policy, callable $send, ?\Closure $progress=null): string
{
    $list = $assets[CHECKSUMS];
    $checks = github('/releases/assets/'.$list['id'],$policy,$send,$list);
    $matches = preg_grep('/  ThinkBeyond-Admin\.zip$/D',explode("\n",str_replace("\r",'',$checks)));
    check(count($matches) === 1 && reset($matches) === substr($assets[ADMIN_ASSET]['digest'],7).'  '.ADMIN_ASSET,
        '发布清单与升级包摘要不符',502);
    $package = $assets[ADMIN_ASSET];
    if ($progress) {
        // Weight the archive by actual bytes received, emitting at most one frame per percent.
        $last = 25;
        $progress($last,'正在下载更新包…');
        $policy['onDownload'] = static function(int $bytes) use ($progress,$package,&$last): void {
            $percent = 25 + intdiv(45 * min($bytes,$package['size']),$package['size']);
            if ($percent > $last) {
                $last = $percent;
                $progress($percent,'正在下载更新包…');
            }
        };
    }
    return github('/releases/assets/'.$package['id'],$policy,$send,$package);
}
