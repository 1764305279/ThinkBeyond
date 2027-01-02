<?php
declare(strict_types=1);
namespace ThinkBeyond;

use Throwable;

ini_set('display_errors', '0');
foreach (['core','accounts','mail','models','reports','jobs','reviews','community','updates','agents','compute','teams','budget','risk','assets'] as $module) {
    require dirname(__DIR__)."/$module.php";
}

function serveAsset(string $path, bool $head=false): never
{
    $files = [
        '/' => ['text/html','outputs/ThinkBeyond-Service.html'],
        '/download' => ['text/html','server/php/download.php'],
        '/download/' => ['text/html','server/php/download.php'],
        '/admin' => ['text/html','server/admin/index.html'],
        '/admin/' => ['text/html','server/admin/index.html'],
        '/admin/ui.js' => ['text/javascript','server/admin/ui.js'],
        '/admin/ui.css' => ['text/css','server/admin/ui.css'],
        '/admin/ThinkBeyond.svg' => ['image/svg+xml','work/art/ThinkBeyond.svg'],
    ];
    $preview = preg_match('~^/admin/preview/([0-9]+)$~D', $path, $match);
    $play = preg_match('~^/play/(shared-[0-9a-f-]{36})$~D', $path, $shared);
    $gift = null;
    if ($preview || $play) {
        ready();
        if ($preview) {
            check((current()['role'] ?? null) === 'admin', '无管理权限', 403);
        }
        $gift = $preview ? snapshot((int)$match[1], true) : snapshot($shared[1]);
        [$type,$file] = ['text/html', $preview ? 'outputs/ThinkBeyond.html' : 'outputs/ThinkBeyond-Service.html'];
    } else {
        check(isset($files[$path]), '未找到页面', 404);
        [$type,$file] = $files[$path];
    }
    $full = dirname(__DIR__, 3).'/'.$file;
    check(is_file($full), '请先构建服务页面', 503);
    $content = file_get_contents($full);
    if ($gift) {
        $marker = 'id="gift">null</script>';
        check(str_contains($content, $marker), '分享页面版本不匹配', 503);
        $content = str_replace($marker, 'id="gift">'.json_encode($gift, JSON_HEX_TAG | JSON_THROW_ON_ERROR).'</script>', $content);
    }
    $script = $path === '/' || $gift ? " 'unsafe-inline' 'wasm-unsafe-eval'" :
        ($file === 'server/php/download.php' ? " 'unsafe-inline'" : '');
    header("Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
        ."form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'$script");
    header("Content-Type: $type; charset=utf-8");
    if ($file === 'server/php/download.php') {
        sendDownloadText($content,$head);
    }
    echo $content;
    exit;
}

function requestBody(string $path): array
{
    check(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]) === 'application/json', '请使用 JSON', 415);
    $limit = in_array($path,['/api/admin/agents/settings','/api/admin/agents/role','/api/admin/agents/lead-skill'],true)
        ? 128 * 1024 : 16384;
    if ($path === '/api/admin/assets') {
        $limit = 17 * 1024 * 1024;
    }
    $raw = file_get_contents('php://input', false, null, 0, $limit+1);
    check(strlen($raw) <= $limit, '请求过大', 413);
    $payload = json_decode($raw, true, 64);
    check(is_array($payload) && str_starts_with(ltrim($raw), '{'), 'JSON 格式有误');
    return $payload;
}

function adminGet(string $page): array
{
    if ($page === 'reports') {
        $rows = sql('SELECT id,created,reason FROM reports WHERE review=? AND resolved IS NULL ORDER BY id LIMIT 6 OFFSET ?',
            [param('id'),(param('page')-1)*5])->fetchAll();
        return ['rows'=>array_slice($rows,0,5),'more'=>count($rows)>5];
    }
    if ($page === 'models') {
        $models = sql('SELECT * FROM models ORDER BY price,id')->fetchAll();
        foreach ($models as &$row) {
            $row['purchase'] = currentPrice($row);
        }
        return ['models'=>$models,'channels'=>array_values(channels())];
    }
    return match ($page) {
        'assets','agents/assets'=>listAssets($page === 'agents/assets'),
        'assets/item'=>transaction(fn()=>readAsset()),
        'budgets'=>['policies'=>budgets(),'channels'=>array_keys(channelOptions())],
        'risk'=>riskConfig(),
        'compute'=>computeConfig(true),
        'agents'=>agentConfig() + adminTeams(), 'agents/context'=>agentContext(text($_GET['id'] ?? null,48)),
        'mail'=>mailSettings(),
        'updates'=>updateSettings(),
        'settings'=>settings(), 'overview'=>overview(), 'costs'=>costs(), 'costs.csv'=>costs(true),
        default=>records($page),
    };
}

function adminWrite(string $page, array $user, array $body): array
{
    $id = $user['id'];
    if ($page === 'mail') {
        return saveMailSettings($body, $id);
    }
    if ($page === 'mail-test') {
        return testMail($body, $id);
    }
    if ($page === 'sync-downloads') {
        return syncDownloads($id,$body['sha'] ?? null);
    }
    if ($page === 'update-check' || $page === 'update-install') {
        $progress = null;
        if ($page === 'update-install' && ($_SERVER['HTTP_ACCEPT'] ?? '') === 'application/x-ndjson') {
            header('Content-Type: application/x-ndjson; charset=utf-8');
            header('X-Accel-Buffering: no');
            $progress = static function(int $percent, string $stage): void {
                echo encode(['progress'=>$percent,'stage'=>$stage])."\n";
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            };
        }
        return updateService($page === 'update-check' ? 'check' : 'install',$id,$body['sha'] ?? null,progress:$progress);
    }
    if ($page === 'create-user') {
        loginOrCreate('create', $body, $id);
        return ['ok'=>true];
    }
    if ($page === 'directory') {
        return directory(text($body['channel'] ?? null,24));
    }
    if ($page === 'probe') {
        return executeJob($id, $body, true);
    }
    if ($page === 'updates') {
        return savePolicy($body,$id);
    }
    if ($page === 'compute/test') {
        return testComputeAccount($body, $id);
    }
    return transaction(fn()=>match ($page) {
        'compute/account','compute/pricing','compute/group'=>saveCompute($page,$body,$id),
        'risk'=>configureRisk($body,$id), 'risk-account'=>reviewRisk($body,$id),
        'budgets'=>configureBudget($body,$id), 'reconcile'=>reconcile($body,$id),
        'agents/team'=>saveTeam($body,$id),
        'assets'=>saveAsset($body,$id),
        'agents/settings','agents/role','agents/role-status','agents/lead-skill','agents/skill-status'=>saveAgent($page,$body,$id),
        'adjust','settings','status'=>changeAccount($page,$body,$id),
        'models'=>saveModel($body,$id), 'channels'=>changeChannel($body,$id),
        'preview-price'=>pricing($body,null), 'purchase'=>pricing($body,$id),
        'preview-import'=>importModels($body,null), 'import'=>importModels($body,$id),
        'reviews'=>reviewAction($user, text($body['action'] ?? null,20),$body,true),
        default=>throw new Problem(404, '找不到接口'),
    });
}

function dispatch(): array
{
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $origin = siteOrigin();
    if ($origin) {
        check(!demo() && secureUrl($origin) && $origin === 'https://'.$host, '站点不匹配', 403);
    } else {
        check(in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'], true)
            && preg_match('/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/D', $host), '仅供本机使用', 403);
        $origin = 'http://'.$host;
    }
    $path = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
    $get = $_SERVER['REQUEST_METHOD'] === 'GET';
    $installer = in_array($path, ['/api/install','/api/install/check'], true);
    if (needsInstallation()) {
        if ($get && in_array($path, ['/','/admin','/admin/','/install'], true)) {
            require dirname(__DIR__).'/setup.php';
            installationPage();
        }
        check($installer || ($get && $path === '/admin/ThinkBeyond.svg'),
            '请先在站点首页完成安装', 503);
    } else {
        check(!$installer && $path !== '/install', '安装入口已关闭', 409);
    }
    if ($get || $_SERVER['REQUEST_METHOD'] === 'HEAD') {
        if ($path === '/download' || $path === '/download/') {
            serveAsset($path,!$get);
        }
        if (str_starts_with($path,'/download/')) {
            serveDownload(substr($path,10),!$get);
        }
    }
    if ($get && !str_starts_with($path, '/api/')) {
        serveAsset($path);
    }
    check(str_starts_with($path, '/api/'), '找不到接口', 404);
    check($get || $_SERVER['REQUEST_METHOD'] === 'POST', '不支持该请求方式', 405);
    check($get || ($_SERVER['HTTP_ORIGIN'] ?? '') === $origin, '站点不匹配', 403);
    if (!$get && $path === '/api/admin/assets') {
        ready();
        $u = current();
        check(($u['role'] ?? null) === 'admin','请使用管理员账号', $u ? 403 : 401);
    }
    $body = $get ? [] : requestBody($path);
    if ($installer) {
        check(!$get, '请提交安装表单', 405);
        require dirname(__DIR__).'/setup.php';
        return $path === '/api/install/check' ? checkInstallation($body) : installFromBrowser($body);
    }
    ready();
    if ($get && $path === '/api/v1/catalog') {
        return gameCatalog();
    }
    $user = current();
    $route = substr($path, 5);
    if ($get && in_array($route, ['v1/forks','v1/comments'], true)) {
        return gameCommunity(text($_GET['id'] ?? null,80), $route === 'v1/comments', $user);
    }
    if ($get && $route === 'agent') {
        return publicAgent();
    }
    if ($get && $route === 'catalog') {
        return catalog($user);
    }
    if ($get && $route === 'admin/compute/usage') {
        check($user['role'] === 'admin', '无管理权限', 403);
        return computeConfig(true)['usage'] ?? [];
    }
    if (!$get) {
        if ($route === 'logout') {
            return sessionFor(null);
        }
        if ($route === 'demo' && demo()) {
            return sessionFor((int)scalar("SELECT id FROM accounts WHERE role='admin' ORDER BY id LIMIT 1"));
        }
        if ($route === 'register-code') {
            return sendRegistrationCode($body);
        }
        if (in_array($route, ['setup','register','login'], true)) {
            return sessionFor(loginOrCreate($route, $body));
        }
    }
    check($user, '请先登录', 401, 'login');
    $actor = $user['id'];
    if (str_starts_with($route, 'admin/')) {
        check($user['role'] === 'admin', '无管理权限', 403);
        $page = substr($route, 6);
        return $get ? adminGet($page) : adminWrite($page,$user,$body);
    }
    if ($get) {
        return match ($route) {
            'history'=>records('jobs',$actor), 'ledger','reviews'=>records($route,$actor),
            'progress'=>jobProgress($actor, $_GET['request'] ?? null),
            'result'=>receipt($actor,param('id')), default=>throw new Problem(404, '找不到接口'),
        };
    }
    if ($route === 'v1/comments') {
        return transaction(fn()=>gameComment($user,$body));
    }
    if ($route === 'generate') {
        return executeJob($actor,$body);
    }
    $action = match ($route) {
        'reviews'=>'submit', 'reviews/report'=>'report', 'reviews/withdraw'=>'withdraw',
        default=>throw new Problem(404, '找不到接口'),
    };
    return transaction(fn()=>reviewAction($user,$action,$body,false));
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
try {
    echo encode(dispatch())."\n";
} catch (Throwable $e) {
    $error = $e instanceof Problem ? $e : new Problem(500, '服务暂时不可用', 'internal');
    if (!$e instanceof Problem) {
        error_log('ThinkBeyond '.get_class($e).' '.basename($e->getFile()).':'.$e->getLine().' '.$e->getCode());
    }
    // After a progress frame the HTTP status is fixed. The last frame carries the outcome.
    if (!headers_sent()) {
        http_response_code($error->status);
    }
    echo encode(['error'=>$error->getMessage(),'code'=>$error->tag])."\n";
}
