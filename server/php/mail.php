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

// Pass all validated addresses in a single transfer. cURL can try a different
// address during connection without replaying AUTH or DATA on a failed send.
function smtpAddresses(string $host): string
{
    $records = function_exists('dns_get_record') ? @dns_get_record($host, DNS_A | DNS_AAAA) : false;
    $addresses = [];
    foreach ($records ?: [] as $record) {
        $ip = $record['ip'] ?? $record['ipv6'] ?? '';
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE)) {
            $addresses[$ip] = str_contains($ip, ':') ? "[$ip]" : $ip;
        }
    }
    check($addresses, '无法解析 SMTP 公网地址，请检查站点的 DNS 和服务器域名', 503, 'mail');
    return implode(',', $addresses);
}

// Only expose numeric status codes to administrators. Provider messages can contain private data.
function smtpFailure(int $error, int $status): string
{
    $reason = match (true) {
        $status === 535 || $error === 67 => 'SMTP 认证失败，请检查 SMTP 是否已开启、账号和客户端授权码是否有效',
        $status === 530 || $status === 538 => '服务器要求认证或加密，请核对 SMTP 账号、端口和加密方式',
        $status === 534 => '邮件服务商限制了登录方式，请检查客户端授权和账号安全设置',
        $status >= 400 && $status < 500 => '邮件服务器暂时拒绝请求，请检查发送频率和服务商限额，稍后再试',
        $status === 550 || $status === 551 || $status === 553 => '邮件服务器拒绝地址，请核对发件权限、收件地址和域名验证',
        $status >= 500 && $status < 600 => '邮件服务器拒绝了请求，请检查发件权限、域名验证和服务商的投递限制',
        $error === 6 => '无法解析 SMTP 服务器，请检查站点的 DNS 和服务器域名',
        $error === 7 => '无法连接 SMTP 服务器，请检查站点的出站端口、防火墙和云主机发信限制',
        $error === 28 => 'SMTP 通信超时，请检查服务器网络及端口，先确认邮件是否送达再重试',
        in_array($error,[51,60,77,83],true) => 'SMTP 证书校验失败，请检查服务器域名、系统时间和站点 PHP 的 CA 证书链',
        $error === 35 || $error === 64 => 'SMTP 加密协商失败，请按服务商要求选择 TLS（通常 465）或 STARTTLS（通常 587）',
        default => '未能确认邮件服务器已接收，请检查站点网络、端口和加密方式，先确认收件情况再重试',
    };
    return $reason.($status >= 400 && $status < 600 ? "（SMTP {$status}）" : "（cURL {$error}）");
}

// Track only protocol milestones. Never retain reply lines, message content or addresses.
final class MailDeliveryProgress
{
    private const STEPS = ['dns','connect','tls','login','submit'];
    private int $step = -1;
    private bool $greeted = false;

    public function advance(int $step): void
    {
        $this->step = max($this->step, $step);
    }

    public function reply(string $line, bool $implicit): int
    {
        if (preg_match('/^([0-9]{3}) /D', $line, $matches)) {
            $code = (int)$matches[1];
            // With STARTTLS the second 220 is the invitation to negotiate TLS.
            if ($code === 220) {
                if ($implicit) {
                    $this->advance(3);
                } elseif ($this->greeted) {
                    $this->advance(2);
                }
                $this->greeted = true;
            } elseif ($code === 334 || ($code === 250 && $this->step === 2)) {
                $this->advance(3);
            } elseif (!$implicit && $this->greeted && $code === 250 && $this->step === 1) {
                $this->advance(2);
            } elseif ($code === 235 || $code === 354) {
                $this->advance(4);
            }
        }
        return strlen($line);
    }

    public function finish(int $error, int $status, bool $ok, bool $implicit, bool $connected, bool $encrypted): void
    {
        if ($ok && $status === 250) {
            $this->advance(5);
        } elseif ($error === 6) {
            $this->step = 0;
        } elseif ($this->step >= 4) {
            // A refusal after login belongs to the envelope or message transfer.
            return;
        } elseif ($error === 67 || in_array($status, [534,535,538], true)) {
            $this->advance(3);
        } elseif (in_array($error, [35,51,58,59,60,64,66,77,80,82,83,90,91], true)) {
            $this->step = 2;
        } elseif ($encrypted) {
            $this->advance(3);
        } elseif ($implicit && $connected) {
            $this->advance(2);
        }
    }

    public function report(): array
    {
        $steps = [];
        foreach (self::STEPS as $index => $name) {
            $steps[$name] = $index < $this->step ? 'passed' : ($index === $this->step ? 'failed' : 'skipped');
        }
        return $steps;
    }
}

function deliverMail(array $config, string $recipient, string $subject, string $body, ?MailDeliveryProgress $progress = null): void
{
    $protocol = $config['security'] === 'tls' ? 'smtps' : 'smtp';
    $curlInfo = curl_version();
    check(in_array($protocol, $curlInfo['protocols'], true) && ($curlInfo['features'] & CURL_VERSION_SSL),
        '请启用 cURL 的 SMTP 和 TLS 支持', 503, 'mail');
    $host = $config['host'];
    $port = $config['port'];
    $progress?->advance(0);
    $addresses = smtpAddresses($host);
    $progress?->advance(1);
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
        CURLOPT_PROXY=>'', CURLOPT_RESOLVE=>["$host:$port:$addresses"],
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
    if ($progress !== null) {
        $implicit = $protocol === 'smtps';
        check(curl_setopt($curl, CURLOPT_HEADERFUNCTION,
            static fn($handle, string $line) => $progress->reply($line, $implicit)
        ), '无法启用邮件诊断，请检查 cURL 扩展', 503, 'mail');
    }
    $ok = curl_exec($curl) !== false;
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($progress !== null) {
        $progress->finish(curl_errno($curl), $status, $ok, $implicit,
            curl_getinfo($curl, CURLINFO_CONNECT_TIME) > 0, curl_getinfo($curl, CURLINFO_APPCONNECT_TIME_T) > 0);
    }
    if (!$ok || $status !== 250) {
        throw new Problem(502, smtpFailure(curl_errno($curl), $status), 'mail');
    }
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
    $progress = ($body['diagnose'] ?? false) === true ? new MailDeliveryProgress() : null;
    try {
        deliverMail($config, $email, '思无界 · 发件测试', '这是一封来自思无界管理后台的测试邮件。收到此邮件表示发信通道可用。', $progress);
    } catch (Problem $problem) {
        if ($progress === null) {
            throw $problem;
        }
        // Only locally generated messages from deliverMail are safe to show here.
        return ['ok'=>false, 'steps'=>$progress->report(), 'error'=>$problem->getMessage()];
    }
    return $progress === null ? ['ok'=>true] : ['ok'=>true, 'steps'=>$progress->report()];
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
