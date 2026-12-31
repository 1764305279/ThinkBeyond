<?php
declare(strict_types=1);
namespace ThinkBeyond;

function onlyFields(mixed $object, array $fields): void
{
    check(is_array($object) && !array_is_list($object) && !array_diff(array_keys($object), $fields), '请只提交公开作品字段');
}

function snapshot(int|string $key, bool $admin = false): array
{
    $raw = $admin ? scalar('SELECT snapshot FROM reviews WHERE id=?', [$key])
        : scalar("SELECT r.snapshot FROM reviews r JOIN accounts u ON u.id=r.owner
            WHERE u.enabled=1 AND r.status='approved' AND r.public_id=?", [$key]);
    check($raw, '未找到公开版本', 404);
    $game = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
    unset($game['listed']);
    return $game;
}

function gameCatalog(): array
{
    $limit = param('limit', 12, 50);
    $after = '';
    $args = [];
    if (isset($_GET['cursor'])) {
        $cursor = $_GET['cursor'];
        check(is_string($cursor) && preg_match('/^([0-9]{1,15})\.(shared-[a-f0-9-]{36})$/D', $cursor, $parts),
            '分页位置无效');
        $after = ' AND (r.decided < ? OR (r.decided = ? AND r.public_id < ?))';
        $args = [(int)$parts[1], (int)$parts[1], $parts[2]];
    }
    // Old link-only shares have no listed field. Require a JSON boolean, never a truthy string.
    $rows = sql("SELECT r.public_id,r.decided,r.snapshot FROM reviews r JOIN accounts u ON u.id=r.owner
        WHERE r.status='approved' AND u.enabled=1 AND r.decided IS NOT NULL
        AND JSON_EXTRACT(r.snapshot, '$.listed') = CAST('true' AS JSON)
        $after ORDER BY r.decided DESC, r.public_id DESC LIMIT ?", [...$args,$limit+1])->fetchAll();
    $items = [];
    $next = null;
    foreach ($rows as $row) {
        if (count($items) === $limit) {
            $next = $last;
            break;
        }
        $s = json_decode($row['snapshot'], true, 64, JSON_THROW_ON_ERROR);
        $items[] = ['releaseId'=>$row['public_id'], 'title'=>$s['title'], 'author'=>$s['author'],
            'intro'=>$s['intro'], 'v'=>$s['v'], 'mode'=>$s['cfg']['mode'], 'allow'=>(bool)$s['allow']];
        $last = $row['decided'].'.'.$row['public_id'];
    }
    return ['items'=>$items,'nextCursor'=>$next];
}

function publicOptions(): array
{
    static $catalog;
    return $catalog ??= json_decode(file_get_contents(dirname(__DIR__,2).'/outputs/service-catalog.json'), true, 64, JSON_THROW_ON_ERROR);
}

function lineage(?string $key, int $owner): array
{
    if ($key === null) {
        return [];
    }
    $key = text($key, 80);
    $source = publicOptions()['seeds'][$key] ?? null;
    if (!$source) {
        if (str_starts_with($key, 'shared-')) {
            $source = snapshot($key);
        } else {
            $s = scalar("SELECT snapshot FROM reviews WHERE owner=? AND `release`=? AND status='approved'", [$owner,$key]);
            $source = $s ? json_decode($s, true, 64, JSON_THROW_ON_ERROR) : null;
        }
    }
    check(!empty($source['allow']) && count($source['line']) < 32, '来源不可用或没有二创许可', 409);
    return [...$source['line'], array_intersect_key($source, array_flip(['id','title','v','author']))];
}

function shareId(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 15) | 64);
    $bytes[8] = chr((ord($bytes[8]) & 63) | 128);
    return 'shared-' . vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}

function submitReview(array $user, array $body): array
{
    check(demo() || $user['role'] === 'user', '请使用创作者账号', 403);
    onlyFields($body, ['owner','release']);
    $r = $body['release'] ?? null;
    onlyFields($r, ['id','v','title','intro','author','allow','cfg','ui','source','listed']);
    $key = text($r['id'] ?? null, 80, 6);
    check(preg_match('/^[a-zA-Z0-9_-]+$/D', $key) && !str_starts_with($key, 'shared-'));
    $owner = $user['id'];
    $old = one('SELECT id,public_id,snapshot,status FROM reviews WHERE owner=? AND `release`=?', [$owner,$key]);
    $id = $old['public_id'] ?? shareId();
    $cfg = $r['cfg'] ?? null;
    check(is_array($cfg) && !array_is_list($cfg));
    if (($cfg['mode'] ?? null) === 'scene') {
        check(is_array($cfg['entities'] ?? null) && !array_filter($cfg['entities'], 'array_is_list'));
    }
    validateGame($cfg, true);
    $snap = ['id'=>$id,'pid'=>$id,'v'=>number($r['v'] ?? null,1),'title'=>text($r['title'] ?? null,24),
        'intro'=>text($r['intro'] ?? null,160),'author'=>text($r['author'] ?? null,24),'avatar'=>0,
        'allow'=>flag($r['allow'] ?? null),'cfg'=>$cfg,'line'=>lineage($r['source'] ?? null,$owner),'plays'=>0,'forks'=>0];
    if (array_key_exists('listed', $r) && flag($r['listed'])) {
        $snap['listed'] = true;
    }
    if (array_key_exists('ui', $r)) {
        $design = publicOptions()['designOptions'];
        onlyFields($r['ui'], array_keys($design));
        foreach ($design as $name=>$choices) {
            $value = $r['ui'][$name] ?? null;
            check(is_string($value) && array_key_exists($value, $choices));
            $snap['ui'][$name] = $value;
        }
    }
    if ($old) {
        check($snap == json_decode($old['snapshot'], true, 64, JSON_THROW_ON_ERROR), '这个版本已提交，修改后请另发新版', 409);
        return ['id'=>$old['id'], 'status'=>$old['status']];
    }
    sql('INSERT INTO reviews(owner,`release`,public_id,snapshot,created) VALUES(?,?,?,?,?)', [$owner,$key,$id,encode($snap),now()]);
    $id = (int)db()->lastInsertId();
    if ($snap['line']) {
        sql('INSERT INTO game_forks(review,parent_id) VALUES(?,?)',[$id,end($snap['line'])['id']]);
    }
    audit($owner, '提交作品', "#$id");
    return ['id'=>$id,'status'=>'pending'];
}

function reviewAction(array $user, string $action, array $body, bool $admin): array
{
    $actor = $user['id'];
    check($admin || ($body['owner'] ?? null) === $actor, '账号已切换', 409);
    if (!$admin && $action === 'submit') {
        return submitReview($user, $body);
    }
    if (!$admin && $action === 'report') {
        $key = text($body['id'] ?? null, 80);
        snapshot($key);
        $id = scalar('SELECT id FROM reviews WHERE public_id=?', [$key]);
        $reason = text($body['reason'] ?? null, 240, 2);
        $repeat = one('SELECT id FROM reports WHERE review=? AND reporter=?', [$id,$actor]);
        if (!$repeat) {
            sql('INSERT INTO reports(review,reporter,reason,created) VALUES(?,?,?,?)', [$id,$actor,$reason,now()]);
        }
        return ['ok'=>true,'duplicate'=>(bool)$repeat];
    }
    $id = number($body['id'] ?? null, 1);
    $row = one('SELECT owner,status FROM reviews WHERE id=?', [$id]);
    check($row, '找不到该版本', 404);
    $reason = '';
    if (!$admin) {
        check($action === 'withdraw' && $row['owner'] === $actor, '无权操作', 403);
        $before = $body['status'] ?? null;
        check(in_array($before, ['pending','approved'], true));
        $after = 'withdrawn';
    } else {
        check(demo() || $actor !== $row['owner'], '不能审核自己的作品', 403);
        if ($action === 'dismiss') {
            $report = number($body['report'] ?? null, 1);
            check(sql('UPDATE reports SET resolved=? WHERE id=? AND review=? AND resolved IS NULL',
                [$actor,$report,$id])->rowCount() === 1, '举报已处理', 409);
            audit($actor, '驳回举报', "#$id / $report");
            return ['ok'=>true];
        }
        [$before,$after] = match ($action) {
            'approve'=>['pending','approved'], 'reject'=>['pending','rejected'], 'remove'=>['approved','removed'],
            default=>throw new Problem(400, '审核操作无效'),
        };
        if ($action === 'approve') {
            $snap = snapshot($id, true);
            check(account($row['owner'])['enabled'], '作者已停用', 409);
            validateGame($snap['cfg'], true);
            foreach ($snap['line'] as $entry) {
                lineage($entry['id'], $row['owner']);
            }
            gameVersions([$snap]);
        } else {
            $reason = text($body['reason'] ?? null, 240, 2);
        }
    }
    check(sql('UPDATE reviews SET status=?,reason=?,actor=?,decided=? WHERE id=? AND status=?',
        [$after,$reason,$actor,now(),$id,$before])->rowCount() === 1, '状态已变动，请刷新', 409);
    audit($actor, '审核状态变动', "#$id $before → $after");
    return ['id'=>$id,'status'=>$after];
}
