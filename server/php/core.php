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

function demo(): bool
{
    return getenv('TB_DEMO') === '1';
}

const SCHEMA_VERSION = 2;

function db(bool $create = false): PDO
{
    static $pdo;
    if ($pdo) {
        return $pdo;
    }
    $host = getenv('TB_DB_HOST') ?: '127.0.0.1';
    $port = getenv('TB_DB_PORT') ?: '3306';
    $name = getenv('TB_DB_NAME');
    $user = getenv('TB_DB_USER');
    $pass = getenv('TB_DB_PASSWORD');
    check($name && $user && $pass && preg_match('/^[a-zA-Z0-9_]+$/D', $name)
        && preg_match('/^[a-zA-Z0-9.:-]+$/D', $host) && ctype_digit($port), '请先配置 MySQL 连接', 503);
    $dsn = "mysql:host=$host;port=$port;charset=utf8mb4";
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_STRINGIFY_FETCHES => false,
        \Pdo\Mysql::ATTR_MULTI_STATEMENTS => false,
    ];
    try {
        $pdo = new PDO("$dsn;dbname=$name", $user, $pass, $options);
    } catch (\PDOException $e) {
        if (!$create || ($e->errorInfo[1] ?? null) !== 1049) {
            throw $e;
        }
        $pdo = new PDO($dsn, $user, $pass, $options);
        $pdo->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs");
        $pdo->exec("USE `$name`");
    }
    $pdo->exec("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED");
    return $pdo;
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

function ready(): void
{
    $meta = one('SELECT schema_version, mode FROM service_meta WHERE id=1');
    check($meta && $meta['schema_version'] === SCHEMA_VERSION && $meta['mode'] === (demo() ? 'demo' : 'live'),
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
