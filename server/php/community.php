<?php
declare(strict_types=1);
namespace ThinkBeyond;

// Only immutable, server-validated release snapshots enter this private bare repo.
// The review state, not the existence of a ref, controls every public read.
function gameGit(string $repo, array $args, string $input = ''): string
{
    $error = '暂时无法读取 Git 版本库，请检查 Git 和存储权限';
    $io = [0=>['pipe','r'], 1=>['pipe','w'], 2=>['file',PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null','a']];
    $process = @proc_open(['git','--git-dir='.$repo,...$args], $io, $pipes, null, null, ['bypass_shell'=>true]);
    check(is_resource($process),$error,503,'git');
    $written = $input === '' ? 0 : @fwrite($pipes[0],$input);
    fclose($pipes[0]);
    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    check(proc_close($process) === 0 && $written === strlen($input) && is_string($output),$error,503,'git');
    return $output;
}

function gameBranch(array $game): string
{
    check(preg_match('/^[a-zA-Z0-9_-]{1,80}$/D',$game['id']), '无效的版本号');
    return ($game['line'] ? 'fork/' : 'main/').$game['id'];
}

function gameRefs(string $repo, array $branches): array
{
    $names = array_map(fn($b)=>'refs/heads/'.$b, $branches);
    $refs = [];
    $rows = gameGit($repo,['for-each-ref','--format=%(refname:strip=2) %(objectname) %(parent)',...$names]);
    foreach (array_filter(explode("\n",trim($rows))) as $row) {
        [$branch,$sha,$parent] = array_pad(explode(' ',trim($row)),3,null);
        $refs[$branch] = compact('branch','sha','parent');
    }
    return $refs;
}

function gameVersion(string $id, bool $historical = false): array
{
    $seed = publicOptions()['seeds'][$id] ?? null;
    if ($seed) {
        return $seed;
    }
    if (!$historical) {
        return snapshot($id);
    }
    // Only used to reconstruct an already published child's original parent.
    $raw = scalar("SELECT snapshot FROM reviews WHERE public_id=? AND status IN ('approved','removed','withdrawn')",[$id]);
    check($raw,'原版本记录缺失',409);
    return json_decode($raw,true,64,JSON_THROW_ON_ERROR);
}

function gameVersions(array $games): array
{
    $repo = getenv('TB_GAME_GIT') ?: privateDirectory().'/games.git';
    if (!is_file($repo.'/HEAD')) {
        if (!is_dir($repo)) {
            @mkdir($repo,0700,true);
        }
        gameGit($repo,['init','--bare','--quiet']);
    }
    $branches = array_map(__NAMESPACE__.'\gameBranch',$games);
    $refs = gameRefs($repo,$branches);
    if (array_diff($branches,array_keys($refs))) {
        // A single atomic import per ref. Old approved games are backfilled on first access.
        $chain = array_map(fn($p)=>gameVersion($p['id'],true),$games[0]['line']);
        $batch = [...$chain,...$games];
        $refs = gameRefs($repo,array_map(__NAMESPACE__.'\gameBranch',$batch));
        $parents = [];
        $stream = '';
        foreach ($batch as $i=>$game) {
            $branch = gameBranch($game);
            $id = $game['id'];
            if (isset($refs[$branch])) {
                $parents[$id] = $refs[$branch]['sha'];
                continue;
            }
            $source = $game['line'] ? $game['line'][count($game['line'])-1]['id'] : null;
            $base = $source ? "from ".$parents[$source]."\n" : '';
            $mark = $parents[$id] = ':'.($i+1);
            $time = str_starts_with($id,'shared-')
                ? intdiv((int)scalar('SELECT created FROM reviews WHERE public_id=?',[$id]),1000) : 946684800;
            $data = encode(array_intersect_key($game,array_flip(['id','v','title','author','intro','allow','cfg','ui','line'])));
            $stream .= "commit refs/heads/$branch\nmark $mark\ncommitter ThinkBeyond <games@localhost> $time +0000\n"
                ."data 0\n\n".$base."M 100644 inline game.json\ndata ".strlen($data)."\n$data\n\n";
        }
        if ($stream !== '') {
            gameGit($repo,['fast-import','--quiet'],$stream."done\n");
        }
        $refs = gameRefs($repo,$branches);
    }
    // Read the exact committed files for the comparison, never arbitrary client-supplied refs.
    $queries = '';
    foreach ($branches as $branch) {
        check(isset($refs[$branch]),'版本记录不完整',503,'git');
        $queries .= $refs[$branch]['sha'].":game.json\n";
    }
    $blobs = gameGit($repo,['cat-file','--batch'],$queries);
    $result = [];
    foreach ($branches as $i=>$branch) {
        [$header,$json,$blobs] = array_pad(explode("\n",$blobs,3),3,'');
        check(str_contains($header,' blob '),'版本快照不可用',503,'git');
        $game = json_decode($json,true,64,JSON_THROW_ON_ERROR);
        check($game['id'] === $games[$i]['id'] && (!$i || $refs[$branch]['parent'] === $result[0]['sha']),
            '版本来源不匹配',503,'git');
        $result[] = $refs[$branch]+$game;
    }
    return $result;
}

function gameCommunity(string $key, bool $comments, ?array $user): array
{
    $game = gameVersion($key);
    $before = param('before',2147483647,2147483647);
    if ($comments) {
        $items = sql("SELECT c.id,c.owner,c.byline,c.body,c.created FROM game_comments c
            JOIN accounts u ON u.id=c.owner WHERE c.game=? AND c.id<? AND u.enabled=1 ORDER BY c.id DESC LIMIT 11",
            [$key,$before])->fetchAll();
        foreach ($items as &$row) {
            $row['canDelete'] = $user && ($row['owner'] === $user['id'] || $user['role'] === 'admin');
            unset($row['owner']);
        }
        return ['items'=>array_slice($items,0,10),'next'=>count($items)>10 ? $items[9]['id'] : null];
    }
    $rows = sql("SELECT r.id,r.snapshot FROM game_forks f JOIN reviews r ON r.id=f.review
        JOIN accounts u ON u.id=r.owner WHERE f.parent_id=? AND f.review<? AND u.enabled=1 AND r.status='approved'
        AND JSON_TYPE(JSON_EXTRACT(r.snapshot,'$.listed'))='BOOLEAN' AND JSON_UNQUOTE(JSON_EXTRACT(r.snapshot,'$.listed'))='true'
        ORDER BY f.review DESC LIMIT 7",[$key,$before])->fetchAll();
    $games = [$game];
    foreach (array_slice($rows,0,6) as $row) {
        $games[] = json_decode($row['snapshot'],true,64,JSON_THROW_ON_ERROR);
    }
    $items = gameVersions($games);
    $current = array_shift($items);
    return ['current'=>$current,'items'=>$items,'next'=>count($rows)>6 ? $rows[5]['id'] : null];
}

function gameComment(array $user, array $body): array
{
    check(($body['owner'] ?? null) === $user['id'],'账号已切换',409);
    $key = text($body['game'] ?? null,80);
    gameVersion($key);
    if (isset($body['remove'])) {
        $id = number($body['remove'],1,2147483647);
        $owner = scalar('SELECT owner FROM game_comments WHERE game=? AND id=?',[$key,$id]);
        check($owner && ($owner === $user['id'] || $user['role']==='admin'),'无权删除这条评论',403);
        sql('DELETE FROM game_comments WHERE game=? AND id=?',[$key,$id]);
        audit($user['id'],'删除游戏评论',"#$id");
        return ['ok'=>true];
    }
    $byline = text($body['byline'] ?? null,24);
    $message = text($body['body'] ?? null,500);
    $request = requestId($body['request'] ?? null);
    sql('INSERT INTO game_comments(game,owner,byline,body,created,request_id) VALUES(?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE id=id',[$key,$user['id'],$byline,$message,now(),$request]);
    $row = one('SELECT id,game,body,byline FROM game_comments WHERE owner=? AND request_id=?',[$user['id'],$request]);
    check($row['game']===$key && $row['body']===$message && $row['byline']===$byline,'请重新提交评论',409);
    return ['id'=>$row['id']];
}
