<?php
declare(strict_types=1);
namespace ThinkBeyond;

use PDO;
use Throwable;

final class Problem extends \RuntimeException
{
    public function __construct(public int $status, string $message, public string $tag = 'invalid')
    {
        parent::__construct($message);
    }
}

function check(mixed $ok, string $message = '请检查输入内容', int $status = 400, string $code = 'invalid'): void
{
    if (!$ok) {
        throw new Problem($status, $message, $code);
    }
}

function text(mixed $v, int $max, int $min = 1): string
{
    check(is_string($v) && !preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f]/', $v));
    $v = trim($v);
    $n = mb_strlen($v, 'UTF-8');
    check($n >= $min && $n <= $max, '请检查文本长度和内容');
    return $v;
}

function number(mixed $v, int $min = 0, int $max = 1000000): int
{
    check(is_int($v) && $v >= $min && $v <= $max, '数字超出允许范围');
    return $v;
}

function param(string $field, int $default = 1, int $max = 10000000): int
{
    $s = $_GET[$field] ?? (string)$default;
    check(is_string($s) && ctype_digit($s));
    return number((int)$s, 1, $max);
}

function flag(mixed $v): int
{
    check(is_bool($v));
    return (int)$v;
}

function requestId(mixed $v): string
{
    check(is_string($v) && preg_match('/^[\w-]{16,80}$/D', $v), '请求编号无效');
    return $v;
}

function encode(mixed $v): string
{
    return json_encode($v, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}

function now(): int
{
    return (int)floor(microtime(true) * 1000);
}

function today(): int
{
    return intdiv(now() + 28800000, 86400000) * 86400000 - 28800000;
}

function siteOrigin(): string
{
    if (defined('TB_SITE_ORIGIN')) {
        check(is_string(TB_SITE_ORIGIN) && TB_SITE_ORIGIN !== '', '请检查站点 HTTPS 来源设置', 503);
        return TB_SITE_ORIGIN;
    }
    return getenv('WEFT_ORIGIN') ?: '';
}

function demo(): bool
{
    return getenv('TB_DEMO') === '1';
}

const SCHEMA_VERSION = 8;

function privateDirectory(): string
{
    return (defined('TB_HOME') ? TB_HOME : __DIR__).'/private';
}

function storePrivateSetting(string $name, ?string $bytes): void
{
    $path = privateDirectory().'/'.$name;
    $error = '无法保存私有配置，请检查 private 目录权限';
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

function databaseEnvironment(): bool
{
    foreach (['HOST','PORT','NAME','USER','PASSWORD'] as $key) {
        if (getenv('TB_DB_'.$key) !== false) {
            return true;
        }
    }
    return false;
}

function needsInstallation(): bool
{
    return !demo() && !databaseEnvironment() && !file_exists(privateDirectory().'/installed');
}

function databaseSettings(): array
{
    if (demo() || databaseEnvironment()) {
        return [
            'host'=>getenv('TB_DB_HOST') ?: '127.0.0.1', 'port'=>getenv('TB_DB_PORT') ?: '3306',
            'name'=>getenv('TB_DB_NAME'), 'user'=>getenv('TB_DB_USER'), 'password'=>getenv('TB_DB_PASSWORD'),
        ];
    }
    $raw = @file_get_contents(privateDirectory().'/installed/database.json');
    $settings = $raw ? json_decode($raw,true,4) : null;
    check(is_array($settings), '请检查数据库配置文件或从备份恢复', 503);
    return $settings;
}

function connectMysql(?array $connection = null, bool $select = true): PDO
{
    $connection ??= databaseSettings();
    foreach (['host','port','name','user','password'] as $key) {
        check(is_string($connection[$key] ?? null) && $connection[$key] !== ''
            && !str_contains($connection[$key], "\0"), '请完整填写 MySQL 连接信息', 503);
    }
    ['host'=>$host,'port'=>$port,'name'=>$name,'user'=>$user,'password'=>$pass] = $connection;
    check(preg_match('/^[a-zA-Z0-9_]{1,64}$/D', $name), '数据库名须为 1 至 64 位英文字母、数字或下划线');
    check(preg_match('/^[a-zA-Z0-9.:-]{1,253}$/D', $host)
        && ctype_digit($port) && (int)$port >= 1 && (int)$port <= 65535, '请检查 MySQL 主机和端口');
    $dsn = "mysql:host=$host;port=$port;charset=utf8mb4";
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_STRINGIFY_FETCHES => false, PDO::ATTR_TIMEOUT => 8,
        \Pdo\Mysql::ATTR_MULTI_STATEMENTS => false,
    ];
    $pdo = new PDO($select ? "$dsn;dbname=$name" : $dsn, $user, $pass, $options);
    $pdo->exec("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED");
    return $pdo;
}

function db(?PDO $installed = null): PDO
{
    static $pdo;
    if ($installed !== null) {
        $pdo = $installed;
    }
    return $pdo ??= connectMysql();
}

function sql(string $query, array $args = []): \PDOStatement
{
    $st = db()->prepare($query);
    foreach (array_values($args) as $index => $x) {
        $type = $x === null ? PDO::PARAM_NULL : (is_int($x) ? PDO::PARAM_INT : PDO::PARAM_STR);
        $st->bindValue($index + 1, $x, $type);
    }
    $st->execute();
    return $st;
}

function one(string $query, array $args = []): ?array
{
    return sql($query, $args)->fetch() ?: null;
}

function scalar(string $query, array $args = []): mixed
{
    return sql($query, $args)->fetchColumn();
}

// All short mutations acquire the same lock before checking balances and revisions.
// Provider calls and engine execution never hold a database transaction.
function transaction(callable $work): mixed
{
    db()->beginTransaction();
    try {
        sql('SELECT id FROM settings WHERE id=1 FOR UPDATE')->fetch();
        $result = $work();
        db()->commit();
        return $result;
    } catch (Throwable $error) {
        db()->rollBack();
        throw $error;
    }
}

function ready(?string $mode = null): void
{
    $meta = one('SELECT schema_version, mode FROM service_meta WHERE id=1');
    check($meta && $meta['schema_version'] === SCHEMA_VERSION && $meta['mode'] === ($mode ?? (demo() ? 'demo' : 'live')),
        '数据库版本或演示模式不匹配', 503);
}

function settings(): array
{
    return one('SELECT * FROM settings WHERE id=1');
}

function audit(int $actor, string $action, string $detail): void
{
    sql('INSERT INTO audit(actor,action,detail,created) VALUES(?,?,?,?)', [$actor, $action, $detail, now()]);
}

function account(int $id): ?array
{
    $user = one("SELECT id,name,role,balance,enabled,
        (SELECT COALESCE(SUM(price),0) FROM jobs WHERE owner=accounts.id AND status='pending') held
        FROM accounts WHERE id=?", [$id]);
    if ($user) {
        $user['held'] = (int)$user['held'];
    }
    return $user;
}

function post(int $owner, int $delta, string $kind, string $note, int $actor, ?int $job = null, ?string $request = null): void
{
    $user = account($owner);
    check($user, '不存在此账号', 404);
    $balance = $user['balance'] + $delta;
    check($balance >= $user['held'], '可用积分不足', 409, 'balance');
    check($balance <= 1000000000, '余额超出上限');
    sql('UPDATE accounts SET balance=? WHERE id=?', [$balance, $owner]);
    sql('INSERT INTO ledger(owner,kind,delta,balance,note,actor,job,request,created) VALUES(?,?,?,?,?,?,?,?,?)',
        [$owner, $kind, $delta, $balance, $note, $actor, $job, $request, now()]);
}

function addAccount(string $name, string $verifier, string $role, int $gift, ?int $actor): int
{
    check(!one('SELECT id FROM accounts WHERE name=?', [$name]), '账号已存在', 409);
    sql('INSERT INTO accounts(name,verifier,role,created) VALUES(?,?,?,?)', [$name, $verifier, $role, now()]);
    $id = (int)db()->lastInsertId();
    if ($gift) {
        post($id, $gift, 'gift', '初始积分', $actor ?? $id);
    }
    audit($actor ?? $id, '创建账号', $name);
    return $id;
}
