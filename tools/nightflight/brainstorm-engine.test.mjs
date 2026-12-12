import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {codexVersion} from './runtime-dependencies.mjs';
import {createBrainstormEngine} from './brainstorm-engine.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC','base64');
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
const files = (n,prefix) => Array.from({length:n},(_,i)=>({id:prefix+i,path:'/private/source/'+prefix+i,title:prefix+'方向'+i}));
const items = files(12,'g');
const picks = items.slice(0,4).map(({id})=>({id,take:'从左下向上生长',avoid:'避开原包装上的吉祥物'}));
const input = {mode:'free',brief:'冬日茶饮推广',seed:'一口看见春天',target:'kv',roundNumber:1};
const concepts = (parents=[],refs=[]) => Array.from({length:10},(_,i)=>({
  title:'主题'+i,idea:'故事'+i,prompt:'构图'+i,parentIds:parents,refIds:refs,
}));

test('推荐逐张送图，限制候选编号、数量和理由，模型看不到本地路径',async()=>{
  const request = {...input,breadth:'cross',items};
  const engine = createBrainstormEngine({execute:async ({prompt,files,outputSchema})=>{
    assert.equal(files.length,12);
    assert.match(prompt,/跨行业/);
    assert.match(prompt,/一口看见春天/);
    assert.doesNotMatch(prompt,/\/private\/source/);
    assert.deepEqual(outputSchema.properties.picks.items.properties.id.enum,items.map(f=>f.id));
    return {picks};
  }});
  assert.deepEqual(await engine.recommend(request),picks);
  for (const bad of [picks.slice(0,2),[...picks,picks[0]],[...picks,{...picks[0],id:'外部'}],[...picks,{id:'g9',take:'',avoid:'名称'}]]) {
    await assert.rejects(createBrainstormEngine({execute:async()=>({picks:bad})}).recommend(request));
  }
});

test('短编号只在本次策划生效，作品关联使用原始图库编号及母图编号',async()=>{
  const originals=files(12,'catalog-hash-').map(item=>({...item,title:'候选'}));
  const parents=files(1,'user-uuid-').map(item=>({...item,title:'方向'}));
  const engine=createBrainstormEngine({execute:async({prompt,outputSchema})=>{
    assert.doesNotMatch(prompt,/catalog-hash|user-uuid/);
    return outputSchema.properties.picks ? {picks} : {concepts:concepts(['p0'],['g0'])};
  }});
  const selected=await engine.recommend({...input,items:originals,breadth:'adjacent'});
  assert.equal(selected[0].id,originals[0].id);
  const [first]=await engine.plan({...input,mode:'extend',parents,refs:[originals[5]]});
  assert.deepEqual(first.refIds,[originals[5].id]);
  assert.deepEqual(first.parentIds,[parents[0].id]);
});

test('收藏后独立发散，策划和绘制都不带入旧作品或其信息，长文保留头尾',async()=>{
  const request = {...input,brief:'原文开头'+'文'.repeat(149900)+'最后约束',parents:files(4,'old'),roundNumber:9};
  let calls=0;
  const engine=createBrainstormEngine({execute:async({files,prompt,outputSchema})=>{
    calls++;
    assert.equal(files.length,0);
    assert.match(prompt,/原文开头.*已截断.*最后约束/s);
    assert.doesNotMatch(prompt,/old/);
    if (outputSchema) {
      assert.match(prompt,/"roundNumber":9/);
      return {concepts:concepts()};
    }
    return png;
  }});
  const drafts=await engine.plan(request);
  assert.deepEqual(await engine.draw({...request,concept:drafts[0]}),png);
  assert.equal(calls,2);
});

test('融合与出图按本张关联取母图、供图和图库图，保留借鉴及避让说明',async()=>{
  const parents=files(3,'p'),refs=files(2,'g').map((f,i)=>({...f,...picks[i]}));
  const request={...input,target:'packaging',mode:'mix',parents,refs,uploads:files(1,'u')};
  const drafts=concepts(['p1','p2'],['g0']);
  drafts[0]={...drafts[0],parentIds:['p0','p1'],refIds:['g1']};
  const engine=createBrainstormEngine({execute:async({prompt,files,outputSchema})=>{
    assert.match(prompt,/包装只印/);
    assert.match(prompt,/吉祥物/);
    if (outputSchema) {
      assert.equal(files.length,6);
      assert.match(prompt,/跨图融合/);
      return {concepts:drafts};
    }
    assert.deepEqual(files.map(f=>f.id),['u0','p0','p1','g1']);
    assert.doesNotMatch(prompt,/p2|g0|故事1/);
    return png;
  }});
  const [concept]=await engine.plan(request);
  assert.deepEqual(await engine.draw({...request,concept}),png);
  await assert.rejects(engine.draw({...request,concept,parents:[parents[0]]}),/母图/);
});

test('缺稿、近似命名、重复构图、错误关联或未覆盖勾选图均不能进入出图',async()=>{
  const parents=files(2,'p');
  const plan = (rows,args={})=>createBrainstormEngine({execute:async()=>({concepts:rows})}).plan({...input,...args});
  await assert.rejects(plan(concepts().slice(1)),/十个/);
  const variants=concepts();
  const background='桌面尽头一扇小窗升起初日，光穿过一杯茶把墙面投成林间小路。后景仅保留窗框，玻璃杯占据前景右下角，标题排在左上方。';
  variants[0].prompt=background+'暖色调';
  variants[1].prompt=background+'冷色调';
  await assert.rejects(plan(variants),/重复/);
  for (const patch of [{title:'主题 １。'},{prompt:'构图1'},{parentIds:['p0']},{refIds:['x']}]) {
    const rows=concepts();
    Object.assign(rows[0],patch);
    await assert.rejects(plan(rows),/重复|编号无效/);
  }
  await assert.rejects(plan(concepts(['p0']),{parents,mode:'extend'}),/未覆盖/);
  await assert.rejects(plan(concepts(['p0']),{parents,mode:'mix'}),/母图/);
  await assert.rejects(plan(concepts(['p0']),{parents,mode:'deepen'}),/母图/);
  const rows=concepts(['p0']);
  assert.deepEqual(await plan(rows,{parents:parents.slice(0,1),mode:'deepen'}),rows);
  rows[1].parentIds=['p1'];
  assert.deepEqual(await plan(rows,{parents,mode:'extend'}),rows);
});

test('取消可阻止调用及丢弃迟到结果，模型失败不会回退到示例',async()=>{
  const controller=new AbortController();
  let calls=0;
  const engine=createBrainstormEngine({execute:async({signal})=>{
    calls++;
    assert.equal(signal,controller.signal);
    controller.abort();
    return {concepts:concepts()};
  }});
  for (let i=0;i<2;i++) await assert.rejects(engine.plan({...input,signal:controller.signal}),{name:'AbortError'});
  assert.equal(calls,1);
  await assert.rejects(createBrainstormEngine({execute:async()=>{throw Error('未配置服务')}}).plan(input),/未配置服务/);
  await assert.rejects(createBrainstormEngine({execute:async()=>null}).draw({...input,concept:concepts()[0]}),/未返回图片/);
});

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(),'nightflight-brainstorm-model-'));
  const previous = {...process.env};
  t.after(async()=>{
    for (const key of ['ONEPITCH_TEXT_EXECUTABLE','PATH','CODEX_HOME']) {
      if (key in previous) process.env[key]=previous[key];
      else delete process.env[key];
    }
    await rm(dir,{recursive:true,force:true});
  });
  const path=join(dir,'test.webp');
  await writeFile(path,webp);
  return {dir,items:items.map(f=>({...f,path}))};
}

test('离线桌面适配器按有无附件切换能力，WebP 转换后实际附图，请求单张 PNG',async t=>{
  const {dir,items}=await fixture(t);
  const desktop=join(dir,'desktop.cjs');
  await writeFile(desktop, `#!${process.execPath}
const [mode,action]=process.argv.slice(2);
if (action==='profile') {
  console.log(JSON.stringify({model:'test',host:'fixture.invalid'}));
} else {
  const {body,images}=JSON.parse(require('node:fs').readFileSync(0));
  if (mode==='--image-model') {
    const blank=body.prompt.includes('摄影底图');
    if(body.n!==1 || body.size!=='1536x1024' || (blank ? images.length!==0 :
      images.length!==1 || images[0].mime!=='image/jpeg')) process.exit(2);
    console.log(JSON.stringify({data:[{b64_json:'${png.toString('base64')}'}]}));
  } else {
    const content=body.messages[1].content;
    const vision=mode==='--vision-model';
    if(vision!==Array.isArray(content)) process.exit(3);
    if(vision && (content.length!==13 || !content.slice(1).every(i=>i.image_url.url.startsWith('data:image/jpeg;base64,')))) process.exit(4);
    const result=vision ? ${JSON.stringify({picks})} : ${JSON.stringify({concepts:concepts()})};
    console.log(JSON.stringify({model:'test',id:'offline',choices:[{message:{content:JSON.stringify(result)}}]}));
  }
}`,{mode:0o700});
  process.env.ONEPITCH_TEXT_EXECUTABLE=desktop;
  const engine=createBrainstormEngine();
  assert.deepEqual(await engine.recommend({...input,dir,items,breadth:'close'}),picks);
  const [concept]=await engine.plan({...input,dir});
  const result=await engine.draw({...input,brief:'横版海报',uploads:items.slice(0,1),dir,concept});
  assert.deepEqual(result,png);
  assert.deepEqual(await engine.photoScene({target:'kv',scene:'rail',dir}),png);
});

test('离线 Codex 适配器使用隔离的视觉请求，原生生图缺文字时按会话验收唯一 PNG',async t=>{
  const {dir,items}=await fixture(t);
  await writeFile(join(dir,'config.toml'),'model = "offline-test"');
  await writeFile(join(dir,'codex'), `#!${process.execPath}
const fs=require('node:fs'),path=require('node:path');
const args=process.argv.slice(2);
if (args.join(' ')==='--version') {console.log('codex-cli ${codexVersion}');process.exit(0);}
if (args.join(' ')==='login status') {console.log('Logged in using ChatGPT');process.exit(0);}
const prompt=fs.readFileSync(0,'utf8');
if(!args.includes('read-only') || !args.includes('web_search="disabled"') || !args.includes('offline-test') || process.env.OPENAI_API_KEY) process.exit(5);
const id=require('node:crypto').randomUUID();
console.log(JSON.stringify({type:'thread.started',thread_id:id}));
const output=args[args.indexOf('-o')+1];
if (args.includes('--output-schema')) {
  if(args.filter(x=>x==='--image').length!==12) process.exit(6);
  fs.writeFileSync(output,JSON.stringify(${JSON.stringify({picks})}));
} else {
  if(!prompt.includes('image_generation') || args[args.indexOf('image_generation')-1]!=='--enable') process.exit(7);
  const generated=path.join(process.env.CODEX_HOME,'generated_images',id);
  fs.mkdirSync(generated,{recursive:true});
  fs.writeFileSync(path.join(generated,'generated.png'),Buffer.from('${png.toString('base64')}','base64'));
  fs.writeFileSync(output,'');
}
console.log(JSON.stringify({type:'turn.completed'}));`,{mode:0o700});
  delete process.env.ONEPITCH_TEXT_EXECUTABLE;
  process.env.PATH=dir+':'+process.env.PATH;
  process.env.CODEX_HOME=dir;
  const engine=createBrainstormEngine();
  assert.deepEqual(await engine.recommend({...input,dir,items,breadth:'random'}),picks);
  assert.deepEqual(await engine.draw({...input,dir,concept:concepts()[0]}),png);
  assert.deepEqual(await engine.photoScene({target:'packaging',scene:'carry',dir}),png);
});

test('摄影底图单次请求只含场景，广告位和包装正面留白，模型不接触源稿',async()=>{
  const calls=[];
  const engine=createBrainstormEngine({execute:async options=>{calls.push(options);return png;}});
  const unsafe={...input,uploads:items,refs:items,parents:items,scene:'rail',description:'落日余晖'};
  await assert.rejects(engine.photoScene({...unsafe,scene:'carry'}),/场景/);
  assert.deepEqual(await engine.photoScene(unsafe),png);
  assert.deepEqual(await engine.photoScene({...unsafe,target:'packaging',scene:'carry'}),png);
  assert.equal(calls.length,2);
  assert.match(calls[0].prompt,/高铁站台/);
  assert.match(calls[0].prompt,/灯箱/);
  assert.match(calls[1].prompt,/自立袋/);
  assert.match(calls[1].prompt,/热封边/);
  for(const call of calls){
    assert.deepEqual(call.files,[]);
    assert.equal(call.imageSize,'1536x1024');
    assert.equal(call.outputSchema,undefined);
    assert.match(call.prompt,/落日余晖/);
    assert.match(call.prompt,/纯白/);
    assert.doesNotMatch(call.prompt,/冬日茶饮推广|一口看见春天|\/private\/source|g方向/);
  }
});

test('包装摄影底图按指定形态留出贴合区域，手势和陈列不改变载体',async()=>{
  const calls=[];
  const engine=createBrainstormEngine({execute:async options=>{calls.push(options);return png;}});
  await assert.rejects(engine.photoScene({target:'kv',scene:'rail',form:'box'}),/场景/);
  await assert.rejects(engine.photoScene({target:'packaging',scene:'carry',form:'__proto__'}),/场景/);
  assert.equal(calls.length,0);
  const surfaces={
    pouch:[/自立袋/,/平直/,/乳白|纯白/],
    bottle:[/饮料瓶/,/平直.*圆柱.*贴标区/,/纯白/],
    box:[/立方礼盒/,/正面.*右侧面.*顶面/,/适度透视/,/纯白/],
  };
  for(const [form,required] of Object.entries(surfaces)){
    for(const scene of ['carry','use','gifting','store','cooler','shelf','gift']){
      await engine.photoScene({...input,uploads:items,target:'packaging',scene,form});
      const {prompt,files}=calls.pop();
      assert.deepEqual(files,[]);
      assert.doesNotMatch(prompt,/冬日茶饮推广|一口看见春天|\/private\/source/);
      for(const rule of required) assert.match(prompt,rule);
      if(form!=='pouch') assert.doesNotMatch(prompt,/袋|热封/);
      if(form!=='bottle') assert.doesNotMatch(prompt,/瓶/);
      if(form!=='box') assert.doesNotMatch(prompt,/礼盒/);
      if(['carry','use','gifting'].includes(scene)) assert.match(prompt,/手指.*外沿.*中央/);
      if(scene==='cooler') assert.match(prompt,/冷藏柜/);
      if(scene==='shelf'||scene==='store') assert.match(prompt,/货架/);
    }
  }
});

test('旧版包装摄影底图未指定形态时保留冷柜饮料和赠礼礼盒',async()=>{
  const engine=createBrainstormEngine({execute:async({prompt})=>prompt});
  for(const [scene,subject] of [['cooler',/饮料瓶/],['gift',/礼盒/],['gifting',/礼盒/]]){
    const prompt=await engine.photoScene({target:'packaging',scene});
    assert.match(prompt,subject);
    assert.doesNotMatch(prompt,/自立袋/);
  }
});
