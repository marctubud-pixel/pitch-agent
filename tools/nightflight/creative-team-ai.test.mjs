import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import test from 'node:test';
import {crc32,deflateSync} from 'node:zlib';
import {runCreativeTeamAI} from './creative-team-ai.mjs';
import {executeVisualModel} from './brainstorm-engine.mjs';
import {codexVersion} from './runtime-dependencies.mjs';

const ids=Array.from({length:10},(_,i)=>String(i+1).padStart(2,'0'));
const plan={brand:'样品',product:'相册',insight:'希望翻看照片',strategy:'用手势展示翻页',
  concepts:ids.map(id=>({title:'方向'+id,idea:'不同发现'+id,prompt:'制作不同主题'+id}))};
async function setup(t) {
  const dir=await mkdtemp(join(tmpdir(),'creative-team-ai-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return {dir,checkpointDir:join(dir,'checkpoints'),brief:'为样品的纪念相册制作主视觉'};
}

test('策划先锁定同一个简报的十种构思，重试使用回执，简报修改后重新策划',async t=>{
  let count=0;
  const input={...await setup(t),stopAfter:'plan',execute:async({step,files})=>{
    assert.equal(step,'plan');assert.equal(files.length,0);count++;return plan;
  }};
  const result=await runCreativeTeamAI(input);
  assert.deepEqual(result.concepts.map(c=>c.id),ids);
  await runCreativeTeamAI(input);assert.equal(count,1);
  await runCreativeTeamAI({...input,brief:'另一个简报'});assert.equal(count,2);
});


function png(n) {
  function chunk(tag,data) {
    const packed=Buffer.concat([Buffer.from(tag),data]);
    const buf=Buffer.alloc(12+data.length);
    buf.writeUInt32BE(data.length);
    packed.copy(buf,4);
    buf.writeUInt32BE(crc32(packed),8+data.length);
    return buf;
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.from('00000002000000030802000000','hex')),
    chunk('IDAT',deflateSync(Buffer.from(Array(3).fill([0,...Array(6).fill(n*16)]).flat()))),
    chunk('IEND',Buffer.alloc(0)),
  ]);
}
const notes=Object.fromEntries(ids.map(id=>[id,'图'+id+'的近景很生动']));
function respond({step}) {
  if(step==='plan') return plan;
  if(step.startsWith('draw')) return png(Number(step.slice(4)));
  if(step==='brand') return {main:'08',alts:['09','03'],why:'品牌特有的动作',notes};
  if(step==='shopper') return {main:'04',alts:['08','03'],why:'更容易理解',notes};
  if(step==='decision') return {main:'08',borrow:'04',backups:['04','03'],why:'隐喻和品牌相连',keep:'保留相册',take:'提取撕开的形状',remove:'减去装饰',risk:'可能像一本书'};
  if(step==='fusion') return png(11);
  if(step.startsWith('review')) return {pick:'fusion',finding:'关系更紧密',risk:'字号还可加大'};
  if(step.startsWith('scene')) return png({sceneUser:12,sceneProduct:13,sceneBoard:14}[step]);
  if(step.startsWith('script')) {
    const theme={A:'翻动瞬间',B:'撕开回忆',C:'放在手心'}[step.at(-1)];
    return {theme,focus:'55',why:'有具体的情感',slides:Array.from({length:7},(_,i)=>({
      title:i?theme+'的瞬间'+i:theme,body:theme+'轻轻翻开',notes:'把我们珍藏的瞬间慢慢展开。'
    }))};
  }
  throw Error('unexpected step '+step);
}
test('十稿双路独立看图，融合用两张指定实图，讲稿绑定各案图片',async t=>{
  let inFlight=0,peak=0;
  const steps=[];
  const events=[];
  const result=await runCreativeTeamAI({...await setup(t),includeScenes:true,onEvent:e=>events.push(e),execute:async req=>{
    const {step,prompt,files,dir}=req;
    steps.push(step);
    inFlight++;
    peak=Math.max(peak,inFlight);
    assert(!prompt.includes(dir));
    if(step==='brand'||step==='shopper') {
      assert.deepEqual(files.map(f=>f.id).sort(),ids);
      assert(!files.some(f=>f.title||f.idea||f.prompt));
      assert.doesNotMatch(prompt,/品牌特有的动作|更容易理解|不同发现/);
    }
    if(step==='fusion') assert.deepEqual(await Promise.all(files.map(f=>readFile(f.path))),[png(8),png(4)]);
    if(step.startsWith('review')) assert.deepEqual(files.map(f=>f.id).sort(),['08','fusion']);
    if(step==='sceneBoard') assert.equal(files.length,0);
    if(step.startsWith('script')) assert.deepEqual(files.map(f=>f.id),[{A:'fusion',B:'04',C:'03'}[step.at(-1)]]);
    await new Promise(resolve=>setTimeout(resolve,2));
    inFlight--;
    return respond(req);
  }});
  assert.equal(peak,2);
  assert.equal(steps.length,23);
  assert.equal(result.receipts.length,23);
  assert.deepEqual(result.routes.map(r=>[r.key,r.kv,r.slides.length]),[['A','fusion',7],['B','04',7],['C','03',7]]);
  assert.deepEqual(result.reviews.map(r=>r.pick),['fusion','fusion']);
  assert.deepEqual(await readFile(result.scenes.user.path),png(12));
  assert.deepEqual(await readFile(result.scenes.product.path),png(13));
  assert.deepEqual(await readFile(result.scenes.board.path),png(14));
  assert.deepEqual([...new Set(events.map(e=>e.stageId))],['brief','research','strategy','copy','visual','layout']);
});


test('暂停后另开工作路径时沿用已签收原图，复核有异议就回退主推原稿，两套备选不变',async t=>{
  const fixture=await setup(t);
  const calls=[];
  const ctrl=new AbortController();
  const execute=async input=>{
    calls.push(input.step);
    if(input.step==='draw04') ctrl.abort();
    if(input.step==='review2') return {...respond(input),pick:'original'};
    return respond(input);
  };
  await assert.rejects(runCreativeTeamAI({...fixture,execute,signal:ctrl.signal}),{name:'AbortError'});
  assert(!calls.includes('draw05'));
  const next=await runCreativeTeamAI({...fixture,execute,dir:join(fixture.dir,'next')});
  assert.deepEqual(next.routes.map(r=>r.kv),['08','04','03']);
  assert.equal(calls.length,20);
  assert.equal(new Set(calls).size,20);
  assert.deepEqual(await readFile(next.concepts[0].path),png(1));
  assert.deepEqual(await readFile(next.fusion.path),png(11));
  assert(!JSON.stringify(next.receipts).includes(fixture.dir));
});

test('无效选票不会推进，文案拒收内部编号，按调用单独重试不重复出图',async t=>{
  const fixture=await setup(t);
  let blocked='decision';
  const calls=[];
  async function execute(req) {
    calls.push(req.step);
    const reply=respond(req);
    if(req.step===blocked) {
      if(blocked==='decision')return {...reply,borrow:reply.main};
      reply.slides[3].notes='经评审已选原稿 03';
    }
    return reply;
  }
  await assert.rejects(runCreativeTeamAI({...fixture,execute}),/两张不同原稿/);
  assert(!calls.includes('fusion'));
  assert.equal(calls.filter(s=>s==='decision').length,2);
  blocked='scriptA';
  await assert.rejects(runCreativeTeamAI({...fixture,execute}),/内部判断/);
  assert.equal(calls.filter(s=>s==='scriptA').length,2);
  assert.equal(calls.filter(s=>s==='scriptB').length,0);
  blocked=null;
  const result=await runCreativeTeamAI({...fixture,execute});
  assert.equal(result.routes.length,3);
  assert.equal(calls.filter(s=>s==='fusion'||s.startsWith('draw')).length,11);
});

test('两个工作组同批，失败后只补失败的那张；重复图不会被算成通过',async t=>{
  const fixture=await setup(t);
  const calls=[];
  let locked=true,duplicate=true;
  const execute=async req=>{
    calls.push(req.step);
    if(locked&&req.step==='draw03')throw Error('图像服务暂时不可用');
    if(duplicate&&req.step==='draw08')return png(3);
    return respond(req);
  };
  await assert.rejects(runCreativeTeamAI({...fixture,execute}),/图像服务暂时不可用/);
  locked=false;
  await assert.rejects(runCreativeTeamAI({...fixture,execute}),/相同的图片/);
  assert.equal(calls.filter(s=>s==='draw03').length,2);
  assert.equal(calls.filter(s=>s==='draw04').length,1);
  assert(!calls.includes('brand'));
  duplicate=false;
  await runCreativeTeamAI({...fixture,execute,stopAfter:'draw'});
  assert.equal(calls.filter(s=>s==='draw08').length,2);
  assert.equal(calls.filter(s=>s==='draw03').length,2);
  assert.equal(calls.filter(s=>s==='draw07').length,1);
});

test('已交接的原图若被改动不再送到评审',async t=>{
  const fixture=await setup(t);
  const calls=[];
  const execute=req=>{calls.push(req.step);return respond(req)};
  const onPartial=async({candidate})=>{
    if(candidate?.id==='05')await writeFile(candidate.path,png(77));
  };
  await assert.rejects(runCreativeTeamAI({...fixture,execute,onPartial}),/图片.*变动/);
  assert(!calls.includes('brand')&&!calls.includes('shopper'));
});


test('分批交接严守最小字段，回调串行落盘，单次自动修正不重复公布已交付材料',async t=>{
  const fixture=await setup(t);
  const parts=[];
  let active=false,corrected=false;
  const onPartial=async part=>{
    assert.equal(active,false);
    active=true;
    await new Promise(resolve=>setTimeout(resolve,4));
    if(part.candidate||part.fusion){
      const image=part.candidate||part.fusion;
      assert.deepEqual(await readFile(image.path),png(image.id==='fusion'?11:Number(image.id)));
    }
    parts.push(part);
    active=false;
  };
  const execute=async req=>{
    if(!corrected && req.step==='review1') {
      corrected=true;
      return {...respond(req),pick:'unverified'};
    }
    return respond(req);
  };
  const result=await runCreativeTeamAI({...fixture,execute,onPartial});
  assert.deepEqual(parts.map(p=>Object.keys(p)[0]),['summary',...ids.map(()=>'candidate'),'votes','decision','fusion','reviews']);
  assert.deepEqual(Object.keys(parts[0].summary).sort(),['brand','concepts','insight','product','strategy']);
  assert.deepEqual(parts[0].summary.concepts[0],{id:'01',title:'方向01',idea:'不同发现01'});
  const candidates=parts.filter(p=>p.candidate).map(p=>p.candidate);
  assert.deepEqual(candidates.map(c=>c.id).sort(),ids);
  assert.deepEqual(Object.keys(candidates[0]).sort(),['id','idea','path','sha256','title']);
  assert(!JSON.stringify(parts).includes('prompt'));
  assert.deepEqual(parts.at(-1).reviews,result.reviews);
});


// Run the real desktop bridge with a local executable that can only echo test
// fixtures. Verify normalized JPEG order, not just the provider's file labels.
test('离线桌面桥的实发图片次序与提名、融合、复核、成稿一致',async t=>{
  const fixture=await setup(t);
  const prior=process.env.ONEPITCH_TEXT_EXECUTABLE;
  t.after(()=>{
    if(prior===undefined) delete process.env.ONEPITCH_TEXT_EXECUTABLE;
    else process.env.ONEPITCH_TEXT_EXECUTABLE=prior;
  });
  const exe=join(fixture.dir,'offline.cjs');
  const log=join(fixture.dir,'sent.jsonl');
  const images=Array.from({length:11},(_,i)=>png(i+1).toString('base64'));
  const data=Object.fromEntries(['plan','brand','shopper','decision','review1','scriptA','scriptB','scriptC'].map(step=>[step,respond({step})]));
  await writeFile(exe,`#!${process.execPath}
const fs=require('node:fs');
const [mode,action]=process.argv.slice(2);
const send=o=>console.log(JSON.stringify(o));
if(action==='profile') {
  send({model:'offline',host:'fixture.invalid'});
} else {
  const input=JSON.parse(fs.readFileSync(0));
  const {body}=input;
  const id=require('node:crypto').randomUUID();
  const record=(type,files)=>fs.appendFileSync(${JSON.stringify(log)},JSON.stringify({mode,type,files})+'\\n');
  if(mode==='--image-model') {
    const j=input.images.length===2 ? 11 : Number(body.prompt.match(/制作不同主题([0-9]{2})/)[1]);
    if(!input.images.every(item=>item.mime==='image/jpeg')) process.exit(10);
    record(j,input.images.map(f=>f.data));
    send({requestId:id,data:[{b64_json:${JSON.stringify(images)}[j-1]}]});
  } else {
    const replies=${JSON.stringify(data)};
    const schema=JSON.parse(body.messages[0].content.split('\\n').at(-1)).properties;
    const content=body.messages[1].content;
    const parts=Array.isArray(content)?content:[];
    const step=schema.concepts?'plan':schema.backups?'decision':schema.pick?'review1':schema.slides?'script'+parts[0].text.match(/执笔顺序 ([ABC])/)[1]:
      parts[0].text.includes('消费者首读')?'shopper':'brand';
    const views=parts.slice(1).map(part=>part.image_url.url);
    if(!views.every(url=>url.startsWith('data:image/jpeg;base64,'))) process.exit(11);
    record(step,views.map(url=>url.split(',').at(-1)));
    send({model:'offline',id,choices:[{message:{content:JSON.stringify(replies[step])}}]});
  }
}`,{mode:0o700});
  process.env.ONEPITCH_TEXT_EXECUTABLE=exe;
  const result=await runCreativeTeamAI(fixture);
  const sent=(await readFile(log,'utf8')).trim().split('\n').map(row=>JSON.parse(row));
  const first=type=>sent.find(x=>x.type===type);
  assert.equal(sent.length,20);
  assert.equal(first('plan').mode,'--text-model');
  const all=first('brand').files;
  assert.equal(new Set(all).size,10);
  assert.equal(first('brand').mode,'--vision-model');
  assert.deepEqual(first('shopper').files,[...all].reverse());
  assert.deepEqual(first('decision').files,all);
  assert.equal(first(11).mode,'--image-model');
  assert.deepEqual(first(11).files,[all[7],all[3]]);
  const checks=sent.filter(x=>x.type==='review1');
  assert.equal(checks.length,2);
  assert.deepEqual(checks[0].files,[...checks[1].files].reverse());
  const fusion=checks[0].files.find(s=>s!==all[7]);
  assert(fusion && !all.includes(fusion));
  const scripts=sent.filter(x=>String(x.type).startsWith('script'));
  assert.deepEqual(scripts.map(s=>s.files[0]).sort(),[fusion,all[3],all[2]].sort());
  assert.equal(result.receipts.every(r=>r.calls.length===1),true);
  assert(!JSON.stringify(result.receipts).includes('base64'));
});

// Exercise the ten-image envelope and Codex subprocess path without credentials.
test('离线 Codex 桥在十图评审中传递十份不同原图，不受默认四图限制',async t=>{
  const fixture=await setup(t);
  const saved={...process.env};
  t.after(()=>{
    for(const k of ['ONEPITCH_TEXT_EXECUTABLE','PATH','CODEX_HOME']) {
      if(saved[k]===undefined) delete process.env[k];else process.env[k]=saved[k];
    }
  });
  const {dir}=fixture;
  await writeFile(join(dir,'config.toml'),'model = "offline-review-test"');
  await writeFile(join(dir,'codex'),`#!${process.execPath}
const fs=require('node:fs'),args=process.argv.slice(2);
if(args.join(' ')==='--version'){console.log('codex-cli ${codexVersion}');process.exit(0);}
if(args.join(' ')==='login status'){console.log('Logged in using ChatGPT');process.exit(0);}
const prompt=fs.readFileSync(0,'utf8');
if(!args.includes('offline-review-test')||!args.includes('read-only')||!args.includes('web_search="disabled"')||process.env.OPENAI_API_KEY)process.exit(1);
if(prompt.includes('不同发现') || prompt.includes('制作不同主题'))process.exit(2);
const views=args.filter((f,i)=>args[i-1]==='--image').map(f=>fs.readFileSync(f).toString('base64'));
if(views.length!==10 || new Set(views).size!==10)process.exit(3);
console.log(JSON.stringify({type:'thread.started',thread_id:'offline-brand-vote'}));
fs.writeFileSync(args[args.indexOf('-o')+1],JSON.stringify(${JSON.stringify(respond({step:'brand'}))}));
console.log(JSON.stringify({type:'turn.completed'}));
`,{mode:0o700});
  delete process.env.ONEPITCH_TEXT_EXECUTABLE;
  process.env.PATH=dir+':'+saved.PATH;
  process.env.CODEX_HOME=dir;
  const result=await runCreativeTeamAI({...fixture,
    execute:req=>req.step==='brand'?executeVisualModel(req):respond(req)});
  const vote=result.receipts.find(row=>row.step==='brand');
  assert.equal(vote.calls[0].requestId,'offline-brand-vote');
  assert.equal(vote.calls[0].images,10);
  assert.equal(vote.calls[0].model,'offline-review-test');
});

test('全自动入口从文字简报生成三套独立文件，重开不重复调用，错版下载被拦截',async t=>{
  const {createNightflight}=await import('./service.mjs');
  const {runTeamProject}=await import('./creative-team.mjs');
  const {Readable}=await import('node:stream');
  const root=await mkdtemp(join(tmpdir(),'creative-team-e2e-'));
  const calls=[];
  let svc;
  t.after(async()=>{ svc?.close();await rm(root,{recursive:true,force:true}); });
  const start=()=>createNightflight({root,runCreativeTeam:input=>runTeamProject({...input,execute:async req=>{
    calls.push(req.step);return respond(req);
  }})});
  async function send(url,data) {
    const req=Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []);
    Object.assign(req,{url,method:data?'POST':'GET',headers:{host:'localhost:4420',origin:'http://localhost:4420','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}});
    const res={writeHead(code){this.status=code},end(value){this.body=JSON.parse(value)}};
    await svc.handle(req,res);
    return res;
  }
  svc=start();
  const task={id:'new-creative-team',brief:'给相册设计一张竖版海报',mode:'auto',creativeTeam:true,proposalKind:'kv'};
  let p=(await send('/api/projects',task)).body.project;
  for(let i=0;p.status==='running' && i<600;i++){
    await new Promise(r=>setTimeout(r,100));
    p=(await send('/api/projects/'+task.id)).body.project;
  }
  assert.equal(p.status,'waiting',p.error);
  assert.equal(p.stage,'final');
  assert.equal(p.delivery.cleared,false);
  assert.equal(p.delivery.state,'unverified');
  assert.equal(calls.length,23);
  assert.equal(p.creativeTeam.candidates.length,10);
  const routes=p.creativeTeam.routes;
  assert.deepEqual(routes.map(r=>r.key),['A','B','C']);
  assert.equal(new Set(routes.map(r=>r.kv)).size,3);
  assert.equal(new Set(routes.map(r=>r.pptx)).size,3);
  assert.equal(new Set(routes.flatMap(r=>r.slides.map(s=>s.preview))).size,21);
  assert.equal(p.artifacts.length,new Set(p.artifacts.map(f=>f.name)).size);
  assert.ok(!JSON.stringify(p).includes(root));
  const file=p.artifacts.find(a=>a.name===routes[1].pptx);
  svc.close(); svc=start();
  const again=(await send('/api/projects',task)).body.project;
  assert.deepEqual(again.creativeTeam,p.creativeTeam);
  assert.equal(calls.length,23);
  await writeFile(join(root,task.id,'files',file.url.split('/').at(-1)),Buffer.from('corrupt'));
  assert.equal((await send(file.url)).status,409);
  assert.equal((await send('/api/projects/'+task.id)).body.project.delivery.state,'stale');
});


test('三套提案逐套对照，撞题或沿用同一收尾只重写当前稿，不重新生图',async t=>{
  const calls=[];
  const fixture=await setup(t);
  const result=await runCreativeTeamAI({...fixture,execute:async req=>{
    const {step,prompt}=req;
    calls.push(step);
    const reply=respond(req);
    const first=calls.filter(x=>x===step).length===1;
    if(step==='scriptB' && first) {
      assert.match(prompt,/翻动瞬间/);
      reply.theme=reply.slides[0].title='翻动，瞬间！';
    }
    if(step==='scriptC' && first) {
      assert.match(prompt,/撕开回忆/);
      reply.slides[6].title=respond({step:'scriptB'}).slides[6].title;
    }
    return reply;
  }});
  assert.deepEqual(result.routes.map(r=>r.theme),['翻动瞬间','撕开回忆','放在手心']);
  assert.equal(calls.filter(c=>c.startsWith('draw')).length,10);
  assert.deepEqual(calls.filter(c=>c.startsWith('script')),['scriptA','scriptB','scriptB','scriptC','scriptC']);
});

function visualRoutes(){
 return ['A','B','C'].map((id,i)=>({id,focalPoint:'焦点'+id,arrangement:'布局'+id,scene:'手翻开旧相册'+id,
   visualIdea:{detail:'书脊接起两间屋'+id,discovery:'两页忽然相连',effect:'一起翻到整张合影',feeling:'不在一起也能一起翻',brand:'这是一段只给创作者的解释'+i}}));
}
function shotReads(keys,revise=[]){
 return Object.fromEntries(keys.map(id=>[id,{detail:'相册书页'+id,effect:'合影展开',feeling:'人不在画面却留了印迹',brand:'换名字也许还成立',risk:'两页的手指多了一根',verdict:revise.includes(id)?'revise':'clear'}]));
}
function shotPlans(){
 return {...plan,concepts:plan.concepts.map((c,i)=>({...c,prompt:'相册书页'+ids[i]+'在桌边摊开，旧指印贴着折痕。'}))};
}
test('十稿先隐藏作者解释试读，只修误读项，按修后创意交付；相同输入不重复调用',async t=>{
 const steps=[],upstream={routes:visualRoutes(),insight:'内部洞察',strategy:'内部策略',directions:['秘密标题']};
 const first=shotPlans();
 const opts={...await setup(t),upstream,stopAfter:'plan',execute:async req=>{
   const {step,prompt}=req;steps.push(step);
   if(step==='plan')return first;
   if(step==='compareIntent')return intentChecks(ids);
   if(step==='recheckIntent')return intentChecks(['04']);
   if(step==='readFrames'||step==='recheckFrames'){
     assert.doesNotMatch(prompt,/内部洞察|新旧标题|秘密标题|只给创作者|不同发现|书脊接起两间屋/);
     if(step==='readFrames')return shotReads(ids,['04']);
     assert.match(prompt,/相册书页04铺平/);assert.doesNotMatch(prompt,/相册书页01|指印贴着/);
     return shotReads(['04']);
   }
   if(step==='fixFrames'){
     assert.match(prompt,/书脊接起两间屋B/);assert.doesNotMatch(prompt,/书脊接起两间屋[AC]|相册书页01/);
     return {'04':{title:'修正之后',idea:'两个屋檐合一',prompt:'相册书页04铺平，两间屋相接。'}};
   }
   throw Error(step);
 }};
 const result=await runCreativeTeamAI(opts);
 assert.deepEqual(steps,['plan','readFrames','compareIntent','fixFrames','recheckFrames','recheckIntent']);
 assert.equal(result.concepts[3].title,'修正之后');
 assert.equal(result.concepts[0].prompt,first.concepts[0].prompt);
 assert.equal(result.frameReview.before['04'].verdict,'revise');
 assert.equal(result.frameReview.after['04'].verdict,'clear');
 assert.equal(result.frameReview.originals['04'].title,first.concepts[3].title);
 await runCreativeTeamAI(opts);assert.equal(steps.length,6);
});

test('真图首读不接收策略暗示，画稿只领本案任务，融合丢掉人的感受即退回原图',async t=>{
 const upstream={routes:visualRoutes(),insight:'内部洞察',strategy:'内部策略',directions:['秘密标题']};
 upstream.feedback=['来自上轮的内部策略纠偏'];upstream.userFeedback=['要求保留旧书印记'];
 const rendered=[];
 const result=await runCreativeTeamAI({...await setup(t),upstream,stopAfter:'visual',execute:async req=>{
   const {step,prompt}=req;
   if(step==='plan')return shotPlans();
   if(step==='readFrames')return shotReads(ids);
   if(step==='compareIntent')return intentChecks(ids);
   if(step.startsWith('draw')){
     const id=step.slice(4),key=Number(id)<=3?'A':Number(id)<=6?'B':'C';
     for(const k of 'ABC')assert.equal(prompt.includes('书脊接起两间屋'+k),k===key);
     rendered.push(id);
   }
   if(['brand','shopper','review1','review2'].includes(step)){
     assert.match(prompt,/纪念相册/);assert.match(prompt,/要求保留旧书印记/);
     assert.doesNotMatch(prompt,/内部洞察|内部策略|秘密标题|只给创作者|书脊接起两间屋|指印贴着|不同发现/);
     if(step.startsWith('review'))return {...respond(req),loss:step==='review2'?'feeling':'none'};
     return {...respond(req),notes:Object.fromEntries(ids.map(id=>[id,{detail:'折角'+id,effect:'相册合页',reading:'手印留下不在场的家人',risk:'可能误认'}]))};
   }
   if(step==='decision')assert.match(prompt,/手印留下不在场的家人/);
   if(step==='fusion')assert.match(prompt,/书脊接起两间屋C/);
   return respond(req);
 }});
 assert.deepEqual(rendered.sort(),ids);
 assert.match(result.votes[0].notes['02'],/折角02/);
 assert.equal(result.reviews[1].loss,'feeling');
 assert.equal(result.reviews[1].suggested,'fusion');
 assert.equal(result.reviews[1].pick,'original');
 const {routeInputs}=await import('./full-proposal.mjs');
 assert.deepEqual(routeInputs(result),['08','04','03']);
});

function intentChecks(keys,missed=[]){
 return Object.fromEntries(keys.map(id=>[id,{link:'shared',value:'visible',feeling:missed.includes(id)?'missed':'matched',experience:'无',
   brand:'linked',reason:missed.includes(id)?'只读到整理书本，没想到两个人在同一页相见。':'手指在两页的同一处相遇。'}]));
}
test('即使首读自认清楚，仍须对照原定感受；只在新稿兑现原意后替换',async t=>{
 for(const success of [false,true]){
   const frames=shotPlans();const calls=[];
   const result=await runCreativeTeamAI({...await setup(t),upstream:{routes:visualRoutes()},stopAfter:'plan',execute:async req=>{
     calls.push(req.step);
     if(req.step==='plan')return frames;
     if(req.step==='readFrames')return shotReads(ids);
     if(req.step==='compareIntent'){
       assert.match(req.prompt,/手印留下不在场|手印|人不在画面/);
       assert.match(req.prompt,/不在一起也能一起翻/);
       return intentChecks(ids,['02']);
     }
     if(req.step==='fixFrames')return {'02':{...frames.concepts[1],prompt:'相册书页02上两人的指印隔页相对。'}};
     if(req.step==='recheckFrames')return shotReads(['02']);
     if(req.step==='recheckIntent'){
       assert.doesNotMatch(req.prompt,/相册书页01|相册书页04/);
       return intentChecks(['02'],success?[]:['02']);
     }
     throw Error(req.step);
   }});
   assert.deepEqual(calls,['plan','readFrames','compareIntent','fixFrames','recheckFrames','recheckIntent']);
   assert.equal(result.concepts[1].prompt.includes('隔页相对'),success);
   assert.equal(result.frameReview.choices['02'],success?'repaired':'control');
   assert.equal(result.frameReview.intent['02'].feeling,'missed');
 }
});

test('生图只执行最后试读的画面，参考策略的旧场景及误读原因不应作为制图指令',async t=>{
 const calls=[];
 const result=await runCreativeTeamAI({...await setup(t),upstream:{routes:visualRoutes()},stopAfter:'draw',execute:async req=>{
   calls.push(req.step);
   if(req.step==='plan')return shotPlans();
   if(req.step==='readFrames')return shotReads(ids,['04']);
   if(req.step==='compareIntent')return intentChecks(ids);
   if(req.step==='fixFrames')return {'04':{title:'书脊对着指印',idea:'两处相遇',prompt:'相册书页04平展，指印隔页相对。'}};
   if(req.step==='recheckFrames')return shotReads(['04']);
   if(req.step==='recheckIntent')return intentChecks(['04']);
   if(req.step==='draw04'){
     assert.match(req.prompt,/指印隔页相对/);
     assert.doesNotMatch(req.prompt,/旧指印贴着|手翻开旧相册|只给创作者|多了一根/);
   }
   return respond(req);
 }});
 assert.equal(calls.filter(x=>x.startsWith('draw')).length,10);
 assert.equal(result.concepts[3].title,'书脊对着指印');
});
test('修后仍误导不得花费生图请求',async t=>{
 const called=[];
 await assert.rejects(runCreativeTeamAI({...await setup(t),upstream:{routes:visualRoutes()},stopAfter:'draw',execute:async req=>{
   called.push(req.step);
   if(req.step==='plan')return shotPlans();
   if(req.step==='readFrames')return shotReads(ids,['03']);
   if(req.step==='compareIntent')return intentChecks(ids);
   if(req.step==='fixFrames')return {'03':{title:'书页',idea:'印迹',prompt:'相册书页03铺平，两双手相遇'}};
   if(req.step==='recheckFrames')return shotReads(['03'],['03']);
   if(req.step==='recheckIntent')return intentChecks(['03']);
   return respond(req);
 }}),/03稿.*未生图/);
 assert.ok(called.every(step=>!step.startsWith('draw')));
});

test('能从痕迹想起一段生活也值得保留，必须逐字引自首读，不能套用作者的心理主张',async t=>{
 const initial=shotPlans(),ctx=await setup(t);let attempts=0;
 const opts={...ctx,upstream:{routes:visualRoutes()},stopAfter:'plan',execute:async req=>{
   if(req.step==='plan')return initial;
   if(req.step==='readFrames')return shotReads(ids);
   if(req.step==='compareIntent')return intentChecks(ids,['02']);
   if(req.step==='fixFrames')return {'02':{...initial.concepts[1],prompt:'相册书页02两页各有半个同样的掌印。'}};
   if(req.step==='recheckFrames')return shotReads(['02']);
   if(req.step==='recheckIntent'){
     attempts++;
     const check=intentChecks(['02']);
     Object.assign(check['02'],{feeling:'evoked',experience:attempts===1?'观众一定会付钱':'人不在画面却留了印迹'});
     return check;
   }
   throw Error(req.step);
 }};
 const result=await runCreativeTeamAI(opts);
 assert.equal(attempts,2);
 assert.equal(result.frameReview.choices['02'],'repairedEcho');
 assert.match(result.concepts[1].prompt,/掌印/);
 assert.equal(result.frameReview.recheck['02'].feeling,'evoked');
});

test('先看十稿：三组并行发散共 24 条，独立归并，重复选择不会进入绘图或无限重问',async t=>{
  const calls=[];
  const upstream={routes:visualRoutes(),strategy:'机密的上游提名'};
  const execute=async({step,prompt})=>{
    calls.push(step);
    assert(!prompt.includes('机密的上游提名'));
    if(step.startsWith('pool'))return {ideas:Array.from({length:8},(_,i)=>({
      hook:step+'目击'+i, use:'手里一份礼物'+i, form:'摄影'+i
    }))};
    if(step==='curate'){
      assert(prompt.includes('poolC目击7'));
      const families=Object.fromEntries('ABC'.split('').flatMap(l=>ids.slice(0,8).map(id=>[l+Number(id),{family:'A1',risk:'同一行动'}])));
      return {families,selected:Array.from({length:10},(_,i)=>i<8?'A'+(i+1):'B'+(i-7))};
    }
    throw Error('不应进入 '+step);
  };
  await assert.rejects(runCreativeTeamAI({...await setup(t),upstream,explore:true,stopAfter:'plan',execute}),/重复的构思/);
  assert.deepEqual(calls.sort(),['curate','curate','poolA','poolB','poolC']);
});

function sprintAnswers(req) {
 const {step}=req;
 if(step.startsWith('pool'))return {ideas:ids.slice(0,8).map(i=>({hook:step+i,use:'打开相册',form:'剪纸'}))};
 if(step==='curate'){
   const all='ABC'.split('').flatMap(l=>ids.slice(0,8).map(id=>l+Number(id)));
   return {families:Object.fromEntries(all.map(k=>[k,{family:k,risk:'边界'}])),selected:all.slice(0,10)};
 }
 if(step==='plan')return shotPlans();
 if(step==='readFrames')return shotReads(ids);
 if(step==='compareIntent')return intentChecks(ids);
 if(step.startsWith('draw'))return png(+step.slice(-2));
 if(['brand','shopper'].includes(step)){
    assert.doesNotMatch(req.prompt,/书脊接起两间屋|不同发现|poolA/);
    return {main:'无',alts:['无','无'],why:'不足以提案',notes:shotReadsForVotes()};
 }
 if(step==='shortlist')return {main:'无',backups:['无','无'],why:'只作参考',potential:'02',revision:'重排人物',families:Object.fromEntries(ids.map(k=>[k,k]))};
 throw Error('不应启动 '+step);
}
function shotReadsForVotes(){
 return Object.fromEntries(ids.map(id=>[id,{detail:'角度很小',reading:'看不清',issue:'白纸',verdict:'repair'}]));
}
test('十稿试选可整组不推，保留原图和两路首读，不制作融合稿或演示文档',async t=>{
 const steps=[],opts={...await setup(t),upstream:{routes:visualRoutes()},explore:true,stopAfter:'shortlist',execute:async r=>{steps.push(r.step);return sprintAnswers(r)}};
 const v=await runCreativeTeamAI(opts);
 assert.equal(v.shortlist.main,'无');assert.equal(v.votes.length,2);
 assert.equal(v.concepts.length,10);assert.equal(v.fusion,undefined);assert.equal(steps.filter(k=>k.startsWith('draw')).length,10);
 const count=steps.length;
 await runCreativeTeamAI(opts);assert.equal(steps.length,count);
});
