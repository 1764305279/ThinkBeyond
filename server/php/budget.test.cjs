'use strict'

const {test} = require('node:test')
const assert = require('node:assert/strict')
const {lab} = require('./lab.cjs')

test('PHP reserves procurement per currency, retains uncertain calls and requires review for overruns', async t => {
  const {php,query} = await lab(t)
  php(['server/php/install.php'])
  const evaluate = (code,body={}) => JSON.parse(php(['-r',String.raw`
    namespace ThinkBeyond;
    foreach (['core','models','budget'] as $file) require "server/php/$file.php";
    $body = json_decode($argv[1],true);
    $model = one('SELECT * FROM models WHERE id=1');
    $purchase = currentPrice($model);
    try {
      echo encode(transaction(function () use ($body,$model,$purchase) { ` + code + String.raw` }));
    } catch (Problem $e) {
      echo encode([$e->status,$e->tag]);
    }
  `,JSON.stringify(body)]))
  evaluate("return addAccount('预算测试',bin2hex(random_bytes(16)),'admin',120,null);")
  const plan = {currency:'CNY',single:'100',account:'100',day:'100',month:'100',
    channels:{deepseek:'100'},revision:0,note:'模拟预算'}
  const set = patch => evaluate('return configureBudget($body,1);',{...plan,...patch})
  const quote = patch => evaluate(`return pricing($body+['model'=>1,'revision'=>1,
    'previous'=>$purchase['id'] ?? null,'billing'=>'mock','currency'=>'CNY',
    'unit'=>'call','event'=>'response','note'=>'模拟合同'],1);`,patch)
  const reserve = () => evaluate("return reserveBudget(1,$model,['prompt'=>'测试'],$purchase,now());")
  const settle = usage => evaluate(`[$cap] = reserveBudget(1,$model,[],$purchase,now());
    return settle($purchase['terms'],$body,'success',$cap);`,usage)
  const report = () => evaluate('return budgets()[0];')
  const day = () => report().scopes.find(s=>s.scope==='day')
  const review = (call,amount) => evaluate('return reconcile($body,1);',{call,amount,note:'模拟账单'})
  const denied = [429,'budget']
  assert.deepEqual(reserve(),denied)
  assert.deepEqual(quote({perCall:'4'}),{id:1})
  assert.deepEqual(reserve(),denied)
  assert.equal(set({currency:'ZZZ'})[0],400)
  assert.equal(set({single:'0.0000000000001'})[0],400)
  assert.deepEqual(set({}),{revision:1})
  assert.equal(set({})[0],409)
  assert.deepEqual(reserve(),['4000000000000',1])
  assert.deepEqual(settle({}),[null,null,0])
  assert.deepEqual(settle({complete:true}),['4000000000000','4000000000000',0])
  assert.deepEqual(evaluate(`return [generationPayload($model,[])['max_tokens'],
    generationPayload(['channel'=>'openai','upstream'=>'mock'],[])['max_completion_tokens']];`),[1024,1024])

  // Simulate calls in different states without dispatching anything to the upstream.
  const record = (status,held,posted=null) => evaluate(`
    sql("INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created)
      VALUES(1,UUID(),'mock','probe',1,'mock','deepseek','mock',0,?,?)",[$body['status'],now()]);
    sql("INSERT INTO calls(job,attempt,started,status,currency,reserved_pico,posted_pico,budget_revision)
      VALUES(?,1,?,?,'CNY',?,?,1)",[db()->lastInsertId(),now(),$body['status'],pico($body['held']),
      isset($body['posted']) ? pico($body['posted']) : null]);
    return (int)db()->lastInsertId();
  `,{status,held,posted})
  record('success','72','72')
  const pending = record('pending','15')
  const unknown = record('failed','8')
  assert.deepEqual(day(),{scope:'day',limit:'100',confirmed:'72',pending:'15',review:'8',remaining:'5',state:'warning'})
  assert.deepEqual(reserve(),['4000000000000',1])
  record('pending','4')
  assert.deepEqual(reserve(),denied)
  assert.equal(review(pending,'0')[0],409)
  assert.deepEqual(review(unknown,'1'),{ok:true})
  assert.deepEqual(review(unknown,'1.00'),{ok:true})
  assert.equal(review(unknown,'2')[0],409)
  assert.equal(day().remaining,'8')
  const over = record('failed','1')
  assert.deepEqual(review(over,'2'),{ok:true})
  assert.deepEqual(report().paused,['deepseek'])
  assert.deepEqual(reserve(),denied)
  assert.deepEqual(set({revision:1}),{revision:2})
  assert.deepEqual(reserve(),['4000000000000',2])
  assert.equal(query("SELECT COUNT(*) FROM calls WHERE budget_revision=1"),'[[5]]')
  assert.equal(query("SELECT COUNT(*) FROM audit WHERE action='核销采购调用'"),'[[2]]')
  for (const patch of [{single:'3'},{account:'97'},{day:'97'},{month:'97'},{channels:{}},{channels:{deepseek:'97'}}]) {
    assert.ok(set({...patch,revision:report().revision}).revision)
    assert.deepEqual(reserve(),denied)
  }
  set({revision:report().revision})
  const terms = {unit:'million',input:'1',output:'5',read:'12',write:''}
  quote(terms)
  assert.deepEqual(reserve(),denied)
  quote({...terms,inputLimit:100})
  assert.deepEqual(reserve(),denied)
  quote({...terms,inputLimit:10000})
  assert.deepEqual(reserve(),['130000000000',report().revision])
  assert.deepEqual(settle({complete:true,input:100,output:2}),[null,null,0])
  assert.deepEqual(settle({complete:true,input:100,output:2,read:50}),['660000000','660000000',0])
  assert.deepEqual(settle({complete:true,input:10001,output:2,read:0}),['10011000000',null,1])
  assert.deepEqual(settle({complete:true,input:0,output:1025,read:0}),['5125000000',null,1])
  assert.deepEqual(settle({complete:true,input:0,output:0,read:0,inconsistent:true}),['0',null,1])
  for (const [currency,expected] of [['USD','10000000000'],['JPY','1000000000000'],['KWD','1000000000']]) {
    quote({currency,perCall:'0.000001'})
    assert.deepEqual(set({currency}),{revision:1})
    assert.deepEqual(reserve(),[expected,1])
  }
  assert.equal(day().confirmed,'75')
})
