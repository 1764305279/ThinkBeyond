<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    exit(1);
}
require __DIR__.'/core.php';
$demo = ($argv[1] ?? '') === '--demo';
putenv('TB_DEMO='.($demo ? '1' : '0'));
$port = getenv('WEFT_PORT') ?: ($demo ? '4174' : '4173');
if (!ctype_digit($port) || (int)$port < 1 || (int)$port > 65535) {
    exit(1);
}
$public = __DIR__.'/public';
$commands = [];
if ($demo || ThinkBeyond\databaseEnvironment()) {
    $commands[] = [PHP_BINARY,__DIR__.'/install.php'];
}
$commands[] = [PHP_BINARY,'-S',"127.0.0.1:$port",'-t',$public,$public.'/index.php'];
foreach ($commands as $cmd) {
    $process = proc_open($cmd, [STDIN,STDOUT,STDERR], $pipes);
    if (!is_resource($process) || proc_close($process) !== 0) {
        exit(1);
    }
}
