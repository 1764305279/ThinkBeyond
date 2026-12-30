<?php
declare(strict_types=1);
// Stable entry points resolve the active application once per request.
define('TB_HOME', __DIR__);
$active = __DIR__.'/current';
$release = is_file($active) ? trim((string)file_get_contents($active)) : 'app';
if (!preg_match('~^(app|versions/[a-f0-9]{40}-[a-f0-9]{16})$~D', $release)) {
    http_response_code(503);
    exit(1);
}
define('TB_APP', __DIR__.'/'.$release);
