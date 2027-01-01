<?php
declare(strict_types=1);
namespace ThinkBeyond;

// Test transport for the PHP CLI and local browser tests. No network calls, even on unexpected input.
function curl_init($url) { return (object)['url'=>$url]; }
function curl_setopt_array($ch,$options) { $ch->write = $options[CURLOPT_WRITEFUNCTION]; }
function curl_setopt($ch,$option,$value) { $ch->data = json_decode($value,true); }
function curl_getinfo($ch,$key) { return 200; }

function curl_exec($ch): bool
{
    $data = $ch->data;
    if (PHP_SAPI === 'cli-server') {
        if (($data['model'] ?? null) !== 'deepseek-v4-pro') {
            return false;
        }
        $cfg = ['theme'=>'sea','mode'=>'tap','time'=>60,'target'=>6,'item'=>'gem','speed'=>2,'lives'=>4];
        ($ch->write)($ch,encode(['choices'=>[['finish_reason'=>'stop','message'=>['content'=>encode($cfg)]]],
            'usage'=>['prompt_tokens'=>11,'completion_tokens'=>7]]));
        return true;
    }
    $input = json_decode($data['messages'][1]['content'],true);
    $lead = $input['agent']['id'] === 'lead';
    $id = $lead ? 2 : 1;
    if ($ch->url !== "https://route$id.invalid/chat" || $data['model'] !== "model-$id"
        || ($lead && $input['proposal']['target'] !== 7) || isset($input['group'])) {
        return false;
    }
    $cfg = $input['base'];
    $cfg['target'] = $lead ? 8 : 7;
    $mode = getenv('TB_TEST_REPLY');
    if ($lead && $mode === 'fail') {
        $cfg['unknown'] = true;
    }
    if (!$lead && $mode === 'stale') {
        sql('UPDATE compute_accounts SET revision=revision+1 WHERE id=2');
    }
    $reply = ['choices'=>[['finish_reason'=>'stop','message'=>['content'=>encode($cfg)]]]];
    if ($mode !== 'missing') {
        $reply['usage'] = ['prompt_tokens'=>$mode === 'cap' ? 9000 : 100,'completion_tokens'=>20];
    }
    if ($mode === 'inconsistent') {
        $reply['usage']['total_tokens'] = 1;
    } elseif ($mode === 'truncated') {
        $reply['choices'][0]['finish_reason'] = 'length';
    }
    ($ch->write)($ch,encode($reply));
    return true;
}

if (PHP_SAPI === 'cli-server') {
    putenv('WEFT_DEEPSEEK_KEY='.bin2hex(random_bytes(16)));
    require dirname(__DIR__).'/public/index.php';
    return;
}

foreach (['core','accounts','mail','models','reports','jobs','agents','compute','teams','budget','risk'] as $module) {
    require dirname(__DIR__)."/$module.php";
}
ready();
try {
    $body = json_decode($argv[1],true);
    if ($body === 'seed') {
        $owner = addAccount('测试管理',bin2hex(random_bytes(20)),'admin',120,null);
        sql("INSERT INTO compute_pricing VALUES
            (1,'按量','token','response',11,10001,1000,1,1,1,1),
            (2,'按次','call','response',12,0,0,1,1,1,1)");
        foreach ([1,2] as $id) {
            sql("INSERT INTO compute_accounts VALUES(?,?,'compatible',?,UUID(),1,1,1,1)",
                [$id,"模拟$id","https://route$id.invalid/chat"]);
            saveCompute('compute/group',['name'=>"算力$id",'members'=>[['accountId'=>$id]],'pricingId'=>$id,
                'upstream'=>"model-$id",'enabled'=>true],$owner);
        }
        saveTeam(['name'=>'小组','model'=>1,'roles'=>['game-designer'],'enabled'=>true,
            'bindings'=>[['role'=>'lead','group'=>2],['role'=>'game-designer','group'=>1]]],$owner);
        echo encode(publicTeams(channels())[0]);
    } elseif ($body === 'report') {
        $_GET = ['channel'=>'compute:2'];
        echo encode(costs());
    } else {
        echo encode(executeJob($body['owner'],$body));
    }
} catch (Problem $problem) {
    echo encode(['error'=>$problem->tag]);
}
