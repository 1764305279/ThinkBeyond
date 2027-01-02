<?php
declare(strict_types=1);
namespace ThinkBeyond;
if (PHP_SAPI !== 'cli') {
    exit(1);
}
require __DIR__.'/core.php';
require __DIR__.'/updates.php';
try {
    ready();
    $result = updateService('scheduled',null);
    echo match ($result['status']) {
        'disabled'=>"已关闭自动升级。\n",
        'unavailable'=>$result['message']."\n",
        'current'=>!isset($result['downloadsSynced']) ? "当前没有可用的新版本。\n" :
            ($result['downloadsSynced'] ? "后台已是当前版本，网站安装包已就绪。\n" :
                "安装包同步未完成，已保留原下载版本。下次计划任务将重试，也可在后台点击「同步安装包」。\n"),
        'installed'=>"后台已升级至 ".$result['tag'].($result['downloadsSynced']
            ? "，网站安装包已同步。\n" : "，安装包同步未完成，请在后台重新同步。\n"),
        default=>"当前没有可用的新版本。\n",
    };
} catch (\Throwable $e) {
    fwrite(STDERR,($e instanceof Problem ? $e->getMessage() : '后台升级未完成，请检查配置和权限')."\n");
    exit(1);
}
