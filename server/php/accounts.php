<?php
declare(strict_types=1);
namespace ThinkBeyond;

function setupNeeded(): bool
{
    return !one("SELECT id FROM accounts WHERE role='admin' LIMIT 1");
}

function catalog(?array $user): array
{
    $cfg = settings();
    $rule = null;
    $limits = [];
    if ($user) {
        $user['email'] = scalar('SELECT email FROM account_emails WHERE owner=?', [$user['id']]) ?: null;
        [,$member,$rule] = riskContext($user['id']);
        $limits = ['daily'=>min($cfg['daily'],$rule['daily']),'minute'=>$rule['minute'],
            'chars'=>$rule['chars'],'tasks'=>$rule['tasks'],'restriction'=>riskRestriction($member,now())];
    }
    $list = [];
    $channels = channels();
    foreach (sql('SELECT * FROM models WHERE enabled=1 ORDER BY price,id') as $row) {
        if ($rule && !riskAllowed($rule,$row)) {
            continue;
        }
        $ch = $channels[$row['channel']] ?? null;
        $list[] = array_intersect_key($row, array_flip(['id','name','price','description','revision']))
            + ['provider' => $ch['name'] ?? '未配置', 'ready' => $ch['ready'] ?? false];
    }
    $available = $cfg['online'] && (!$rule || ($rule['tasks'] && !$limits['restriction']));
    return $limits + ['user' => $user, 'models' => $list, 'demo' => demo(), 'setup' => setupNeeded(), 'updates'=>!demo(), 'agents'=>true, 'compute'=>true,
        'usagePolicy'=>true, 'classifyLocally'=>true, 'teams'=>$available ? publicTeams($channels,$rule) : [],
        'registration' => (bool)$cfg['registration'], 'online' => (bool)$cfg['online'],
        'emailRegistration' => !demo(), 'mailReady' => !demo() && is_readable(privateDirectory().'/'.MAIL_FILE),
        'daily' => $cfg['daily'], 'gift' => $cfg['gift']];
}

function current(): ?array
{
    $key = $_COOKIE['tb_session'] ?? '';
    if (!is_string($key) || !preg_match('/^[0-9a-f]{64}$/D', $key)) {
        return null;
    }
    $id = scalar('SELECT owner FROM sessions WHERE digest=? AND expires>?', [hash('sha256', $key), now()]);
    $user = $id ? account($id) : null;
    return ($user['enabled'] ?? false) ? $user : null;
}

function sessionFor(?int $id): array
{
    $raw = bin2hex(random_bytes(32));
    transaction(function () use ($raw, $id) {
        $old = $_COOKIE['tb_session'] ?? '';
        if (is_string($old) && $old !== '') {
            sql('DELETE FROM sessions WHERE digest=?', [hash('sha256', $old)]);
        }
        if ($id) {
            check(account($id)['enabled'] ?? false, '账号已停用', 403);
            sql('INSERT INTO sessions(digest,owner,expires) VALUES(?,?,?)', [hash('sha256', $raw), $id, now()+43200000]);
        }
        sql('DELETE FROM sessions WHERE expires<=?', [now()]);
    });
    setcookie('tb_session', $id ? $raw : '', ['expires' => $id ? time()+43200 : 1, 'path' => '/',
        'secure' => (bool)siteOrigin(), 'httponly' => true, 'samesite' => 'Strict']);
    return catalog($id ? account($id) : null);
}

function accountCredentials(array $body, bool $creating): array
{
    $input = $body['name'] ?? null;
    if (!$creating && is_string($input) && str_contains($input, '@')) {
        $name = emailAddress($input);
    } else {
        $name = text($input, 24, 2);
        check(preg_match('/^[\p{L}\p{N}_-]+$/uD', $name), '请检查账号名称');
    }
    return [$name,preparedPassword($body,$creating)];
}

function preparedPassword(array $body, bool $creating): string
{
    $pass = $body['password'] ?? null;
    check(is_string($pass) && mb_strlen($pass) <= 128 && (!$creating || mb_strlen(trim($pass)) >= 10),
        '密码须为 10 至 128 个字符');
    return base64_encode(hash('sha384', $pass, true));
}

function clientHash(): string
{
    $ip = (siteOrigin() ? $_SERVER['HTTP_X_REAL_IP'] ?? null : null) ?: $_SERVER['REMOTE_ADDR'];
    return hash('sha256', $ip);
}

function registerCreator(array $body): int
{
    $email = emailAddress($body['email'] ?? null);
    $code = $body['code'] ?? null;
    check(is_string($code) && preg_match('/^\d{6}$/D',$code), '请输入 6 位邮箱验证码');
    $prepared = preparedPassword($body,true);
    registrationMailer();
    $verifier = password_hash($prepared, PASSWORD_DEFAULT);
    $id = transaction(function () use ($email,$code,$verifier) {
        if (!consumeRegistrationCode($email,$code)) {
            return null;
        }
        check(!one('SELECT owner FROM account_emails WHERE email=?', [$email]), '该邮箱已注册，请直接登录', 409);
        $name = '创作者_'.bin2hex(random_bytes(6));
        $id = addAccount($name,$verifier,'user',settings()['gift'],null);
        sql('INSERT INTO account_emails(email,owner) VALUES(?,?)', [$email,$id]);
        return $id;
    });
    check($id, '验证码不正确或已失效，请检查邮箱或重新获取', 400, 'verification');
    return $id;
}

function loginOrCreate(string $action, array $body, ?int $actor = null): int
{
    $hash = clientHash();
    $hits = transaction(function () use ($hash) {
        sql('DELETE FROM attempts WHERE start_ms<=?', [now()-60000]);
        sql('INSERT INTO attempts(ip_hash,start_ms,hits) VALUES(?,?,1) ON DUPLICATE KEY UPDATE hits=hits+1', [$hash, now()]);
        return scalar('SELECT hits FROM attempts WHERE ip_hash=?', [$hash]);
    });
    check($hits <= 12, '请求过于频繁，请稍后再试', 429, 'limited');
    if ($action === 'register') {
        return registerCreator($body);
    }
    if ($action === 'login' && isset($body['email'])) {
        $body['name'] = emailAddress($body['email']);
    }
    [$name,$prepared] = accountCredentials($body, $action !== 'login');
    if ($action === 'login') {
        $row = str_contains($name, '@')
            ? one('SELECT id,enabled,verifier FROM accounts JOIN account_emails ON owner=id WHERE email=?', [$name])
            : one('SELECT id,enabled,verifier FROM accounts LEFT JOIN account_emails ON owner=id
                WHERE name=? AND owner IS NULL', [$name]);
        $legacy = $row && preg_match('/^[0-9a-f]{64}\.[0-9a-f]{128}$/D', $row['verifier']);
        $valid = $legacy
            ? rules(['password'=>$body['password'],'verifier'=>$row['verifier']], true) === true
            : $row && password_verify($prepared, $row['verifier']);
        check($valid, '账号或密码不正确', 401, 'login');
        check($row['enabled'], '账号已停用', 403);
        if ($legacy) {
            sql('UPDATE accounts SET verifier=? WHERE id=? AND verifier=?',
                [password_hash($prepared, PASSWORD_DEFAULT), $row['id'], $row['verifier']]);
        }
        return $row['id'];
    }
    $verifier = password_hash($prepared, PASSWORD_DEFAULT);
    return transaction(function () use ($action, $actor, $name, $verifier, $body) {
        $cfg = settings();
        $setup = $action === 'setup';
        if ($setup) {
            check(!siteOrigin() && setupNeeded(), '管理员已初始化或当前不允许初始化', 403);
        } else {
            check($action === 'create' && $actor && (account($actor)['role'] ?? null) === 'admin', '无管理权限', 403);
        }
        $gift = $actor ? number($body['gift'] ?? null, 0, 10000) : $cfg['gift'];
        return addAccount($name, $verifier, $setup ? 'admin' : 'user', $gift, $actor);
    });
}

function changeAccount(string $action, array $body, int $actor): array
{
    if ($action === 'settings') {
        $values = [flag($body['registration'] ?? null), number($body['gift'] ?? null, 0, 10000),
            number($body['daily'] ?? null, 1, 10000), flag($body['online'] ?? null), number($body['revision'] ?? null, 1)];
        check(sql('UPDATE settings SET registration=?,gift=?,daily=?,online=?,revision=revision+1 WHERE id=1 AND revision=?',
            $values)->rowCount() === 1, '设置已更新，请刷新', 409);
        audit($actor, '运营设置', '注册、赠送、每日上限、在线状态与旧版本 ' . implode(' / ', $values));
        return ['ok' => true];
    }
    $owner = number($body['owner'] ?? null, 1);
    $user = account($owner);
    check($user, '找不到账号', 404);
    if ($action === 'status') {
        check($user['role'] === 'user', '不能停用管理员', 403);
        $enabled = flag($body['enabled'] ?? null);
        sql('UPDATE accounts SET enabled=? WHERE id=?', [$enabled, $owner]);
        if (!$enabled) {
            sql('DELETE FROM sessions WHERE owner=?', [$owner]);
        }
        audit($actor, $enabled ? '启用账号' : '停用账号', $user['name']);
    } else {
        $request = requestId($body['request'] ?? null);
        $delta = number($body['delta'] ?? null, -1000000);
        check($delta !== 0, '调整金额不能为零');
        $note = text($body['note'] ?? null, 80, 2);
        $old = one('SELECT owner,actor,delta,note FROM ledger WHERE request=?', [$request]);
        if ($old) {
            check($old === compact('owner','actor','delta','note'), '编号已使用', 409);
        } else {
            post($owner, $delta, 'adjust', $note, $actor, null, $request);
            audit($actor, '调整积分', $user['name'] . " $delta $note");
        }
    }
    return ['ok' => true];
}
