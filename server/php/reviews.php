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
    // Older PHP snapshots stored this flag as 0/1. The player accepts booleans only.
    $game['allow'] = in_array($game['allow'] ?? null, [true,1], true);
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
    $work = $_GET['workId'] ?? null;
    $view = $_GET['view'] ?? null;
    check($view === null || ($view === 'works' && $work === null), '目录视图无效');
    check($work === null || (is_string($work) && preg_match('/^work-[0-9a-f-]{36}$/D',$work)), '作品编号无效');
    $grouped = $view === 'works' || $work !== null;
    $workId = "COALESCE(w.work_id,REPLACE(r.public_id,'shared-','work-'))";
    $siblings = " FROM work_versions v JOIN reviews s ON s.id=v.review WHERE v.work_id=w.work_id
        AND s.owner=r.owner AND s.status='approved' AND s.decided IS NOT NULL
        AND JSON_TYPE(JSON_EXTRACT(s.snapshot,'$.listed'))='BOOLEAN' AND JSON_UNQUOTE(JSON_EXTRACT(s.snapshot,'$.listed'))='true'";
    $extra = $grouped ? ", $workId AS work_id, CASE WHEN w.review IS NULL THEN 1 ELSE (SELECT COUNT(*)$siblings) END AS versions" : '';
    $join = $grouped ? 'LEFT JOIN work_versions w ON w.review=r.id' : '';
    // Choose the highest public edition before applying the page cursor and filters.
    if ($view) {
        $after .= " AND NOT EXISTS (SELECT 1$siblings AND (v.edition>w.edition OR (v.edition=w.edition AND v.review>w.review)))";
    }
    if ($work) {
        $after .= " AND $workId=?";
        $args[] = $work;
    }
    // Match String.trim() in the editor and SQLite service, including full-width spaces.
    $query = $_GET['q'] ?? '';
    check(is_string($query), '搜索内容无效');
    $q = text(preg_replace('/^[\p{Z}\x{FEFF}\x09-\x0D]+|[\p{Z}\x{FEFF}\x09-\x0D]+$/u', '', $query),64,0);
    check(!preg_match('/[\x00-\x1f]/',$q),'搜索内容无效');
    if ($q !== '') {
        $matches = [];
        foreach (['title','intro','author'] as $field) {
            $matches[] = "INSTR(LOWER(JSON_UNQUOTE(JSON_EXTRACT(r.snapshot,'$.$field'))) COLLATE utf8mb4_bin, LOWER(?))>0";
            $args[] = $q;
        }
        $after .= ' AND ('.implode(' OR ',$matches).')';
    }
    if (isset($_GET['mode'])) {
        check(is_string($_GET['mode']) && preg_match('/^[a-z][a-z0-9_-]{0,31}$/D',$_GET['mode']), '玩法无效');
        $after .= " AND JSON_UNQUOTE(JSON_EXTRACT(r.snapshot,'$.cfg.mode'))=?";
        $args[] = $_GET['mode'];
    }
    if (isset($_GET['remix'])) {
        check(in_array($_GET['remix'],['0','1'],true),'二创筛选无效');
        // Older PHP snapshots encode the permission as 0/1, Node snapshots use booleans.
        $after .= " AND JSON_UNQUOTE(JSON_EXTRACT(r.snapshot,'$.allow')) IN (?,?)";
        $args[] = $_GET['remix'] === '1' ? 'true' : 'false';
        $args[] = $_GET['remix'];
    }
    $rows = sql("SELECT r.public_id,r.decided,r.snapshot$extra FROM reviews r JOIN accounts u ON u.id=r.owner $join
        WHERE r.status='approved' AND u.enabled=1 AND r.decided IS NOT NULL
        AND JSON_TYPE(JSON_EXTRACT(r.snapshot,'$.listed'))='BOOLEAN' AND JSON_UNQUOTE(JSON_EXTRACT(r.snapshot,'$.listed'))='true'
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
            'intro'=>$s['intro'], 'v'=>$s['v'], 'mode'=>$s['cfg']['mode'], 'allow'=>(bool)$s['allow']]
            + ($grouped ? ['workId'=>$row['work_id'],'versionCount'=>(int)$row['versions']] : []);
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
    onlyFields($r, ['id','v','title','intro','author','allow','cfg','ui','source','listed','workKey']);
    $key = text($r['id'] ?? null, 80, 6);
    check(preg_match('/^[a-zA-Z0-9_-]+$/D', $key) && !str_starts_with($key, 'shared-'));
    $owner = $user['id'];
    $grouped = array_key_exists('workKey',$r);
    if ($grouped) {
        check(($r['listed'] ?? false) === true && is_string($r['workKey']) &&
            preg_match('/^[a-zA-Z0-9_-]{6,80}$/D',$r['workKey']), '作品编号无效');
        // Serialize simultaneous first submissions for the same creator inside reviewAction.
        scalar('SELECT id FROM accounts WHERE id=? FOR UPDATE',[$owner]);
    }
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
        'allow'=>(bool)flag($r['allow'] ?? null),'cfg'=>$cfg,'line'=>lineage($r['source'] ?? null,$owner),'plays'=>0,'forks'=>0];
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
    $parent = $snap['line'] ? end($snap['line'])['id'] : '';
    $group = $grouped ? hash('sha256', implode("\0",[$owner,$r['workKey'],$parent])) : null;
    if ($old) {
        $saved = one('SELECT group_key FROM work_versions WHERE review=?',[$old['id']]);
        check(!$saved || $saved['group_key'] === $group, '已送审版本不能更换所属作品',409);
        check($snap == json_decode($old['snapshot'], true, 64, JSON_THROW_ON_ERROR), '这个版本已提交，修改后请另发新版', 409);
        return ['id'=>$old['id'], 'status'=>$old['status']];
    }
    sql('INSERT INTO reviews(owner,`release`,public_id,snapshot,created) VALUES(?,?,?,?,?)', [$owner,$key,$id,encode($snap),now()]);
    $id = (int)db()->lastInsertId();
    if ($group !== null) {
        $prior = one('SELECT work_id FROM work_versions WHERE group_key=? LIMIT 1 FOR UPDATE',[$group]);
        $work = $prior['work_id'] ?? ('work-'.substr(shareId(),7));
        sql('INSERT INTO work_versions(review,work_id,group_key,edition) VALUES(?,?,?,?)',[$id,$work,$group,$snap['v']]);
    }
    if ($parent !== '') {
        sql('INSERT INTO game_forks(review,parent_id) VALUES(?,?)',[$id,$parent]);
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
