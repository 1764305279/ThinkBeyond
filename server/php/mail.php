<?php
declare(strict_types=1);
namespace ThinkBeyond;

const MAIL_FILE = 'mail.json';
const CODE_TTL = 600000;
const CODE_COOLDOWN = 60000;

function emailAddress(mixed $raw): string
{
    check(is_string($raw) && !preg_match('/[\x00-\x1f\x7f]/', $raw), '请输入有效的邮箱地址');
    $email = strtolower(trim($raw));
    check(strlen($email) <= 254 && filter_var($email, FILTER_VALIDATE_EMAIL)
        && preg_match('/^[^"\\\\<>@\s]+@[a-z0-9.-]+\.[a-z]{2,}$/D', $email), '请输入有效的邮箱地址');
    return $email;
}

function mailConfig(): ?array
{
    $path = privateDirectory().'/'.MAIL_FILE;
    if (!is_file($path)) {
        return null;
    }
    $data = json_decode((string)@file_get_contents($path), true, 4);
    check(isset($data['host'],$data['port'],$data['security'],$data['from'],$data['sender'],$data['username'],
        $data['password'],$data['revision'],$data['key']), '发件配置无法读取，请检查 private 目录', 503);
    return $data;
}

function mailSettings(): array
{
    check(!demo(), '演示环境不发送邮件', 403);
    $config = mailConfig();
    return ['configured'=>$config !== null, 'registration'=>(bool)settings()['registration']]
        + ($config ? array_intersect_key($config, array_flip(['host','port','security','from','sender','username','revision']))
            : ['revision'=>'','host'=>'','port'=>465,'security'=>'tls','from'=>'','sender'=>'思无界','username'=>'']);
}

function saveMailSettings(array $body, int $actor): array
{
    check(!demo(), '演示环境不发送邮件', 403);
    return transaction(function () use ($body, $actor) {
        $old = mailConfig();
        check(($body['revision'] ?? null) === ($old['revision'] ?? ''), '发件设置已变更，请刷新后重试', 409);
        if (($body['clear'] ?? false) === true) {
            audit($actor, '清除发件邮箱', '暂停邮箱注册');
            storePrivateSetting(MAIL_FILE, null);
            return ['ok'=>true];
        }
        $host = strtolower(text($body['host'] ?? null, 253));
        check(filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME)
            && preg_match('/\.[a-z]{2,}$/D', $host), '请填写 SMTP 服务器域名，不含协议、端口或路径');
        $port = number($body['port'] ?? null, 1, 65535);
        $security = $body['security'] ?? null;
        check(in_array($security,['tls','starttls'],true), '请选择 TLS 或 STARTTLS');
        $from = emailAddress($body['from'] ?? null);
        $sender = text($body['sender'] ?? '思无界', 40);
        $username = text($body['username'] ?? '', 254, 0) ?: $from;
        $password = $body['password'] ?? '';
        if ($password === '') {
            check($old && $old['host'] === $host && $old['port'] === $port && $old['security'] === $security
                && $old['username'] === $username, '首次配置或更换服务器、端口、加密方式、账号时，请重新填写授权码');
            $password = $old['password'];
        }
        check(is_string($password) && trim($password) !== '' && strlen($password) <= 512
            && !preg_match('/[\x00-\x1f\x7f]/', $username.$sender.$password), '请检查发件人名称、账号和授权码');
        $revision = bin2hex(random_bytes(16));
        $key = bin2hex(random_bytes(32));
        $config = compact('host','port','security','from','sender','username','password','revision','key');
        $dir = privateDirectory();
        check(is_dir($dir) || @mkdir($dir,0700), '请检查 private 目录权限', 503);
        audit($actor, '设置发件邮箱', '更新 SMTP 配置');
        storePrivateSetting(MAIL_FILE, encode($config)."\n");
        return ['ok'=>true];
    });
}

// Resolve once, then pin cURL to a public address. Never use an ambient HTTP proxy for SMTP.
function smtpAddress(string $host): string
{
    $records = @dns_get_record($host, DNS_A | DNS_AAAA);
    foreach ($records ?: [] as $record) {
        $ip = $record['ip'] ?? $record['ipv6'] ?? '';
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE)) {
            return str_contains($ip, ':') ? "[$ip]" : $ip;
        }
    }
    throw new Problem(503, '无法解析 SMTP 公网地址，请检查服务器域名');
}

function deliverMail(array $config, string $recipient, string $subject, string $body): void
{
    $protocol = $config['security'] === 'tls' ? 'smtps' : 'smtp';
    check(in_array($protocol, curl_version()['protocols'], true), '请启用 cURL 的 SMTP 和 TLS 支持', 503);
    $host = $config['host'];
    $port = $config['port'];
    $ip = smtpAddress($host);
    $from = $config['from'];
    $header = fn(string $value) => '=?UTF-8?B?'.base64_encode($value).'?=';
    $payload = implode("\r\n", [
        'Date: '.gmdate(DATE_RFC2822),
        'Message-ID: <'.bin2hex(random_bytes(16)).'@'.explode('@',$from)[1].'>',
        'From: '.$header($config['sender'])." <$from>",
        "To: <$recipient>",
        'Subject: '.$header($subject),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '', chunk_split(base64_encode($body)),
    ]);
    $offset = 0;
    $curl = curl_init("$protocol://$host:$port");
    check(curl_setopt_array($curl, [
        CURLOPT_PROXY=>'', CURLOPT_RESOLVE=>["$host:$port:$ip"],
        CURLOPT_USE_SSL=>CURLUSESSL_ALL, CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
        CURLOPT_CONNECTTIMEOUT=>6, CURLOPT_TIMEOUT=>15, CURLOPT_RETURNTRANSFER=>true,
        CURLOPT_USERNAME=>$config['username'], CURLOPT_PASSWORD=>$config['password'],
        CURLOPT_MAIL_FROM=>"<$from>", CURLOPT_MAIL_RCPT=>["<$recipient>"],
        CURLOPT_UPLOAD=>true, CURLOPT_INFILESIZE=>strlen($payload),
        CURLOPT_READFUNCTION=>function ($curl, $file, $size) use ($payload, &$offset) {
            $part = substr($payload, $offset, $size);
            $offset += strlen($part);
            return $part;
        },
    ]), '无法配置 SMTP 连接，请检查 cURL 扩展', 503);
    $ok = curl_exec($curl) !== false;
    check($ok && curl_getinfo($curl, CURLINFO_RESPONSE_CODE) === 250,
        '发信失败，请核对 SMTP 服务器、加密方式、发件邮箱和授权码', 502, 'mail');
}

function requireMailer(): array
{
    $config = mailConfig();
    check($config, '发件邮箱尚未配置，请联系管理员', 503, 'mail');
    return $config;
}

function registrationMailer(): array
{
    check(!demo() && settings()['registration'] && !setupNeeded(), '暂未开放注册', 403);
    return requireMailer();
}

// Reserve a slot under the same lock as account creation. Never hold that lock during SMTP I/O.
function reserveMail(string $recipient, string $ip, bool $test): int
{
    $time = now();
    sql('DELETE FROM mail_attempts WHERE created<=?', [$time-3600000]);
    $count = one('SELECT COUNT(*) total, COUNT(IF(ip_hash=?,1,NULL)) per_ip,
        COUNT(IF(recipient=?,1,NULL)) per_email, MAX(IF(recipient=?,created,0)) last_sent FROM mail_attempts',
        [$ip,$recipient,$recipient]);
    check($count['total'] < 300 && $count['per_ip'] < 20 && $count['per_email'] < 6,
        '发信次数已达每小时上限，请稍后再试', 429, 'limited');
    $wait = (int)$count['last_sent'] + ($test ? 10000 : CODE_COOLDOWN) - $time;
    if ($wait > 0) {
        header('Retry-After: '.ceil($wait/1000));
        throw new Problem(429, '请等待 '.ceil($wait/1000).' 秒后再发送', 'limited');
    }
    sql('INSERT INTO mail_attempts(recipient,ip_hash,created) VALUES(?,?,?)', [$recipient,$ip,$time]);
    return (int)db()->lastInsertId();
}

function testMail(array $body, int $actor): array
{
    check(!demo(), '演示环境不发送邮件', 403);
    $email = emailAddress($body['email'] ?? null);
    $config = transaction(function () use ($body,$actor,$email) {
        $config = requireMailer();
        check(($body['revision'] ?? null) === $config['revision'], '请刷新后测试最新发件设置', 409);
        reserveMail(hash('sha256','test:'.$email), hash('sha256','admin:'.$actor), true);
        audit($actor, '测试发件邮箱', '请求发送测试邮件');
        return $config;
    });
    deliverMail($config, $email, '思无界 · 发件测试', '这是一封来自思无界管理后台的测试邮件。收到此邮件表示发信通道可用。');
    return ['ok'=>true];
}

function sendRegistrationCode(array $body): array
{
    $email = emailAddress($body['email'] ?? null);
    $recipient = hash('sha256',$email);
    [$id,$config,$exists] = transaction(function () use ($email,$recipient) {
        $config = registrationMailer();
        $id = reserveMail($recipient, clientHash(), false);
        $exists = scalar('SELECT owner FROM account_emails WHERE email=?', [$email]);
        return [$id,$config,$exists];
    });
    $code = sprintf('%06d', random_int(0,999999));
    try {
        // Use the same public response for registered and unregistered addresses.
        if ($exists) {
            deliverMail($config, $email, '思无界 · 注册提醒', '此邮箱已注册思无界，请直接登录。如非本人操作，请忽略此邮件。');
        } else {
            deliverMail($config, $email, '思无界 · 注册验证码',
                "你的注册验证码是 {$code}，10 分钟内有效。\r\n请勿向他人透露验证码。如非本人操作，请忽略此邮件。");
            $digest = hash_hmac('sha256', "$id:$recipient:$code", $config['key']);
            transaction(function () use ($id,$recipient,$digest) {
                sql('UPDATE mail_attempts SET digest=NULL WHERE recipient=? AND id<?', [$recipient,$id]);
                sql('UPDATE mail_attempts SET digest=? WHERE id=?', [$digest,$id]);
            });
        }
    } catch (Problem $e) {
        throw new Problem(503, '验证码暂时无法发送，请稍后再试或联系管理员', 'mail');
    }
    return ['ok'=>true,'retryAfter'=>CODE_COOLDOWN/1000];
}

// Return false so a wrong guess commits its attempt counter instead of rolling it back.
function consumeRegistrationCode(string $email, string $code): bool
{
    $config = registrationMailer();
    $recipient = hash('sha256',$email);
    $row = one('SELECT id,digest FROM mail_attempts WHERE recipient=? AND created>? AND failures<5
        AND digest IS NOT NULL ORDER BY id DESC LIMIT 1', [$recipient,now()-CODE_TTL]);
    if (!$row) {
        return false;
    }
    $id = $row['id'];
    if (!hash_equals($row['digest'], hash_hmac('sha256', "$id:$recipient:$code", $config['key']))) {
        sql('UPDATE mail_attempts SET failures=failures+1 WHERE id=?', [$id]);
        return false;
    }
    sql('UPDATE mail_attempts SET digest=NULL WHERE recipient=?', [$recipient]);
    return true;
}
