<?php
declare(strict_types=1);
namespace ThinkBeyond;

const ASSET_FORMATS = [
    'effects'=>['png','jpg','jpeg','webp','gif','json'],
    'actions'=>['glb','json'], 'models'=>['glb'], 'ui'=>['png','jpg','jpeg','webp'],
];
const ASSET_FIELDS = 'id,category,name,tags,description,usage_notes,files,enabled,revision,updated';
const ASSET_LIMIT = 12 * 1024 * 1024;

function assetCategory(mixed $value): string
{
    check(is_string($value) && isset(ASSET_FORMATS[$value]),'请选择素材类目');
    return $value;
}

function assetUnique(string $value, array &$used): string
{
    $key = mb_strtolower($value);
    check(!isset($used[$key]),'标签、组件标识或文件名重复');
    $used[$key] = true;
    return $value;
}

function assetFormat(string $ext, string $bytes): bool
{
    return match ($ext) {
        'png'=>str_starts_with($bytes,"\x89PNG\r\n\x1a\n") && substr($bytes,12,4) === 'IHDR',
        'jpg','jpeg'=>str_starts_with($bytes,"\xff\xd8\xff"),
        'webp'=>str_starts_with($bytes,'RIFF') && substr($bytes,8,4) === 'WEBP',
        'gif'=>in_array(substr($bytes,0,6),['GIF87a','GIF89a'],true),
        'glb'=>strlen($bytes) >= 20 && str_starts_with($bytes,"glTF\x02\0\0\0")
            && unpack('V',$bytes,8)[1] === strlen($bytes) && substr($bytes,16,4) === 'JSON'
            && unpack('V',$bytes,12)[1] <= strlen($bytes)-20,
        'json'=>in_array(substr(ltrim($bytes),0,1),['{','['],true) && json_validate($bytes),
        default=>false,
    };
}

function prepareAssetFiles(string $category, mixed $items, ?array $old): array
{
    $ui = $category === 'ui';
    check(is_array($items) && array_is_list($items)
        && ($ui ? count($items) >= 2 && count($items) <= 32 : count($items) === 1),
        $ui ? '一套 UI 需要 2 至 32 个组件' : '请选择一个素材文件');
    $replace = array_any($items,fn($file)=>isset($file['data']));
    check($replace || ($old && count($old) === count($items)),'请选择完整的素材文件');
    $files = $contents = $names = $roles = [];
    $total = 0;
    foreach ($items as $i=>$file) {
        $name = assetUnique(text($file['name'] ?? null,120),$names);
        $ext = strtolower(pathinfo($name,PATHINFO_EXTENSION));
        check(!preg_match('~[\\\\/:*?"<>|\r\n]~',$name) && strrpos($name,'.') > 0
            && in_array($ext,ASSET_FORMATS[$category],true),'文件名或格式不支持');
        $meta = $ui ? ['role'=>assetUnique(text($file['role'] ?? null,40),$roles),
            'description'=>text($file['description'] ?? null,160)] : [];
        if (!$replace) {
            check($name === $old[$i]['name'],'更换文件时请重新上传整套素材');
            $files[] = $meta + $old[$i];
            continue;
        }
        $data = $file['data'] ?? null;
        check(is_string($data) && strlen($data) > 0 && strlen($data) <= ASSET_LIMIT*4/3,'文件为空、缺失或过大');
        $bytes = base64_decode($data,true);
        check($bytes !== false && base64_encode($bytes) === $data && assetFormat($ext,$bytes),'请检查文件内容与扩展名是否一致');
        $total += strlen($bytes);
        check($total <= ASSET_LIMIT,'素材总大小不能超过 12 MiB',413);
        $contents[] = $bytes;
        $files[] = ['name'=>$name,'size'=>strlen($bytes),'sha256'=>hash('sha256',$bytes)] + $meta;
    }
    return [$files,$contents];
}

// The parent row protects the entire set, including replacements and concurrent reads.
function saveAsset(array $body, int $actor): array
{
    $id = isset($body['id']) ? number($body['id'],1,2147483647) : null;
    $category = assetCategory($body['category'] ?? null);
    $old = null;
    if ($id) {
        $old = one('SELECT category,files,revision FROM asset_catalog WHERE id=? FOR UPDATE',[$id]);
        check($old && $old['category'] === $category,'找不到该素材',404);
        check($old['revision'] === ($body['revision'] ?? null),'素材已变更，请刷新后再编辑',409);
    } else {
        check(!isset($body['revision']),'新素材不应指定版本');
    }
    $name = text($body['name'] ?? null,80);
    $description = text($body['description'] ?? null,500);
    $usage = text($body['usage'] ?? null,500);
    $enabled = flag($body['enabled'] ?? null);
    $tags = $body['tags'] ?? null;
    check(is_array($tags) && array_is_list($tags) && count($tags) >= 1 && count($tags) <= 12,'请填写 1 至 12 个标签');
    $seen = [];
    foreach ($tags as $i=>$tag) {
        $value = assetUnique(text($tag,24),$seen);
        check(!preg_match('/[,，、\r\n]/u',$value),'请分开填写标签');
        $tags[$i] = $value;
    }
    [$files,$contents] = prepareAssetFiles($category,$body['files'] ?? null,
        $old ? json_decode($old['files'],true,8,JSON_THROW_ON_ERROR) : null);
    $search = [$name,...$tags,$description,$usage];
    foreach ($files as $file) {
        array_push($search,$file['name'],$file['role'] ?? '',$file['description'] ?? '');
    }
    $values = [$name,encode($tags),$description,$usage,encode($files),implode("\n",$search),$enabled,now()];
    $revision = ($old['revision'] ?? 0) + 1;
    if ($id) {
        sql('UPDATE asset_catalog SET name=?,tags=?,description=?,usage_notes=?,files=?,search_text=?,enabled=?,updated=?,
            revision=revision+1 WHERE id=?',[...$values,$id]);
        if ($contents) {
            sql('DELETE FROM asset_parts WHERE asset_id=?',[$id]);
        }
    } else {
        sql('INSERT INTO asset_catalog(name,tags,description,usage_notes,files,search_text,enabled,updated,category,revision)
            VALUES(?,?,?,?,?,?,?,?,?,1)',[...$values,$category]);
        $id = (int)db()->lastInsertId();
    }
    foreach ($contents as $slot=>$bytes) {
        storeAssetParts($id,$slot,$bytes);
    }
    audit($actor,$old ? '编辑素材' : '新增素材',$category.' #'.$id.' · v'.$revision.($enabled ? ' · 启用' : ' · 停用'));
    return compact('id','revision');
}

// Keep both uploads and SQLite imports below MySQL 5.7's default packet limit.
function storeAssetParts(int $id, int $slot, string $bytes): void
{
    check(strlen($bytes) > 0 && strlen($bytes) <= ASSET_LIMIT, '素材文件大小不符合要求');
    for ($i=0; $i*1048576 < strlen($bytes); ++$i) {
        sql('INSERT INTO asset_parts(asset_id,slot,part_no,content) VALUES(?,?,?,?)',
            [$id,$slot,$i,substr($bytes,$i*1048576,1048576)]);
    }
}

function assetManifest(array $row): array
{
    $row['tags'] = json_decode($row['tags'],true,8,JSON_THROW_ON_ERROR);
    $row['files'] = json_decode($row['files'],true,8,JSON_THROW_ON_ERROR);
    $row['enabled'] = (bool)$row['enabled'];
    $row['usage'] = $row['usage_notes'];
    unset($row['usage_notes']);
    return $row;
}

function listAssets(bool $forAgent): array
{
    $args = [assetCategory($_GET['category'] ?? null)];
    $q = text($_GET['q'] ?? '',80,0);
    $filter = $forAgent ? '1' : ($_GET['filter'] ?? '');
    check(in_array($filter,['','0','1'],true));
    $where = ' FROM asset_catalog WHERE category=?';
    if ($filter !== '') {
        $where .= ' AND enabled=?';
        $args[] = (int)$filter;
    }
    if ($q !== '') {
        $where .= ' AND INSTR(LOWER(search_text),LOWER(?))>0';
        $args[] = $q;
    }
    $size = 12;
    $total = scalar('SELECT COUNT(*)'.$where,$args);
    $page = min(param('page',1,1000000),max(1,(int)ceil($total/$size)));
    $rows = array_map(__NAMESPACE__.'\assetManifest',sql('SELECT '.ASSET_FIELDS.$where
        .' ORDER BY updated DESC,id DESC LIMIT ? OFFSET ?',[...$args,$size,($page-1)*$size])->fetchAll());
    return compact('rows','page','size','total');
}

function readAsset(): array
{
    $id = param('id',0,2147483647);
    $row = one('SELECT '.ASSET_FIELDS.' FROM asset_catalog WHERE id=? AND revision=? LOCK IN SHARE MODE',
        [$id,param('revision',0,2147483647)]);
    check($row,'该版本不可用，请刷新后再试',404);
    $item = assetManifest($row);
    foreach ($item['files'] as $slot=>&$file) {
        $bytes = implode('',sql('SELECT content FROM asset_parts WHERE asset_id=? AND slot=? ORDER BY part_no',
            [$id,$slot])->fetchAll(\PDO::FETCH_COLUMN));
        check(strlen($bytes) === $file['size'],'素材文件不完整',500);
        $file['data'] = base64_encode($bytes);
    }
    return $item;
}
