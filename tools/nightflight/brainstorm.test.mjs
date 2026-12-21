import test from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable, Writable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as wait } from 'node:timers/promises';
import { createBrainstormEngine } from './brainstorm-engine.mjs';
import { createNightflight } from './service.mjs';
import { pythonBinary } from './runtime-dependencies.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC','base64');
// Valid single-pixel PNGs, each with distinct RGB data.
function swatch(red) {
  if (red===4) return png;
  const data=Buffer.concat([Buffer.from('IDAT'),deflateSync(Buffer.from([0,red,5,7]))]);
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
  return Buffer.concat([png.subarray(0,33),u32(data.length-4),data,u32(crc32(data)),png.subarray(-12)]);
}
const items = [1,2,3].map(i => ({id:'gallery'+i, title:'参考'+i, take:'借构图', avoid:'避开标志'}));
const brief = '茶礼盒', seed = '倒影';
const base = '/api/brainstorm';
const upload = (name, data) => ({name, data:Buffer.from(data).toString('base64')});
function setup(t, custom = {}) {
  const root = mkdtempSync(join(tmpdir(),'nightflight-ideas-'));
  const plans = [], draws = [];
  const brainstormCatalog = {
    search:async() => ({items,available:true,total:items.length}),
    recommend:async() => ({items,available:true}),
    read:async id => {
      const item = items.find(i => i.id === id);
      return item && {item,bytes:png};
    }, close() {},
  };
  const brainstormEngine = {
    async plan(options) {
      plans.push(options);
      return Array.from({length:10},(_,i) => ({
        title:'方向'+i,idea:'画面'+i,prompt:'执行'+i,
        refIds:options.refs.slice(0,1).map(r => r.id), parentIds:options.parents.map(p => p.id),
      }));
    },
    async draw(options) {
      draws.push(options);
      return swatch(draws.length);
    },
    ...custom,
  };
  const open = () => createNightflight({root,brainstormCatalog,brainstormEngine});
  let service = open();
  t.after(() => { service?.close(); rmSync(root,{recursive:true,force:true}); });
  async function request(url = base, data, expected = 200, origin = 'http://localhost:4420') {
    const req = Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []);
    Object.assign(req,{url, method:data?'POST':'GET', socket:{remoteAddress:'127.0.0.1'},
      headers:{host:'localhost:4420',origin,'content-type':'application/json'}});
    const chunks = [];
    const res = new Writable({write(chunk,_encoding,callback){ chunks.push(chunk); callback(); }});
    res.writeHead = (status,headers) => Object.assign(res,{status,headers});
    const finish = once(res,'finish');
    await service.handle(req,res);
    await finish;
    const bytes = Buffer.concat(chunks);
    assert.equal(res.status,expected,bytes.toString().slice(0,180));
    return res.headers['Content-Type'].startsWith('image') ? bytes : JSON.parse(bytes);
  }
  const create = async (data = {brief,seed}) => base + '/' + (await request(base,data,201)).session.id;
  async function settled(url) {
    for (let i=0;i<200;i++) {
      const {session} = await request(url);
      if (!session.rounds.some(r => r.status === 'running')) return session;
      await wait(5);
    }
    assert.fail('round did not settle');
  }
  return {root,plans,draws,request,create,settled,brainstormCatalog,
    close(){ service.close(); service=null; }, reopen(){ service=open(); }};
}

test('local origin, gallery, supported inputs and AI selection stay scoped to the session', async t => {
  let used;
  const {request,create,plans,draws} = setup(t,{async recommend(input) {
    used = input;
    return [{...items[0],take:'新角度'}, items[0], {id:'unknown'}];
  }});
  await request(base,{brief},403,'https://other.invalid');
  await request(base,{uploads:[upload('../a.txt',brief)]},400);
  await request(base,{uploads:[upload('a.png','bad')]},400);
  await request(base,{uploads:Array.from({length:5},(_,i)=>upload(i+'.png',png))},400);
  const url = await create({uploads:[upload('brief.txt',brief),upload('图.png',png)]});
  const {session} = await request(url);
  assert.ok(session.brief.includes(brief));
  assert.deepEqual(await request(session.uploads[0].url),png);
  assert.deepEqual(await request((await request(base+'/catalog')).items[0].url),png);
  const picked = await request(base+'/recommend',{sessionId:session.id,brief,seed,breadth:'cross'});
  assert.equal(used.uploads.length,1);
  assert.equal(used.items.length,3);
  assert.equal(picked.items.length,1);
  assert.equal(picked.items[0].take,'新角度');
  assert.ok(!JSON.stringify(picked).includes('path'));
  const other = await create();
  await request(other+'/files/'+session.uploads[0].id,undefined,404);
  await request(url,{action:'save',refs:[{id:'invalid'}]},404);
  assert.equal(plans.length+draws.length,0);
});

test('brief preview reads only documents in order, with no session, saved files or model calls', async t => {
  let recommendations = 0;
  const {request,root,plans,draws} = setup(t,{async recommend() { recommendations++; return items; }});
  const path = base+'/brief';
  const doc = upload('原始简报.txt','  '+brief+'\n');
  const uploads = [doc,upload('说明.MD','## 秋天')];
  await request(path,{uploads},403,'https://other.invalid');
  await request(path,undefined,405);
  assert.deepEqual(await request(path,{uploads}),{brief:'原始简报.txt\n茶礼盒\n\n说明.MD\n## 秋天'});
  for (const invalid of [[],[null],[doc,doc],[upload('../a.txt',brief)],[upload('照片.png',png)],
    [doc,upload('图.webp',png)],[upload('假文档.txt',png)],[upload('空白.md',' \n\t ')],
    [upload('空白.txt','\u200b')],[upload('过长.txt','文'.repeat(150000))]]) {
    await request(path,{uploads:invalid},400);
  }
  assert.deepEqual((await request()).sessions,[]);
  assert.deepEqual(readdirSync(join(root,'brainstorm')),[]);
  assert.equal(plans.length+draws.length+recommendations,0);
});

test('Office preview and legacy intake do not count part names or image statistics as a brief', async t => {
  const {request,create,settled,plans} = setup(t);
  const {zipSync,strToU8} = createRequire(new URL('../../apps/workbench-preview/package.json',import.meta.url))('fflate');
  const office = (name,part,body) => upload(name,zipSync({
    [part]:strToU8('<x:root xmlns:x="urn:test"><x:pic/><x:p><x:t>'+body+'</x:t></x:p></x:root>'),
  }));
  for (const [name,part] of [['文档.docx','word/document.xml'],['提案.PPTX','ppt/slides/slide1.xml']]) {
    const uploads = [office(name,part,'   ')];
    assert.match((await request(base+'/brief',{uploads},400)).error,/正文/);
    await request(base,{uploads},400);
    assert.deepEqual(await request(base+'/brief',{uploads:[office(name,part,brief)]}),{brief:name+'\n'+brief});
  }
  const url = await create({uploads:[office('简报.docx','word/document.xml',brief)]});
  await request(url,{action:'start',mode:'free'});
  await settled(url);
  assert.equal(plans[0].brief,'简报.docx\n'+brief);
});

test('PDF preview returns the real page text and rejects blank pages alone',
  {skip:process.env.NIGHTFLIGHT_TEST_PDF!=='1' && 'requires a local PDF runtime and owned-child RSS monitoring'}, async t => {
    const {request} = setup(t);
    const mixed = readFileSync(new URL('../workbench/fixtures/intake/mixed.pdf',import.meta.url));
    const {brief:text} = await request(base+'/brief',{uploads:[upload('资料.pdf',mixed)]});
    assert.equal(text,'资料.pdf\nPackaging\nExplore blue packaging\nAge 25\nLight style');
    const blank = execFileSync(await pythonBinary(),['-I','-B','-c',
      'import io,sys,pypdf; w=pypdf.PdfWriter(); w.add_blank_page(100,100); out=io.BytesIO(); w.write(out); sys.stdout.buffer.write(out.getvalue())']);
    await request(base+'/brief',{uploads:[upload('空页.pdf',blank)]},400);
  });

test('pictures and supplemental direction can be saved but cannot start or recommend without brief text', async t => {
  const picks = [];
  const {request,create,settled,plans,draws,brainstormCatalog} = setup(t,{async recommend(x) { picks.push(x); return items; }});
  const uploads = [upload('供图.png',png)];
  const url = await create({seed,uploads});
  const {session} = await request(url,{action:'save',refs:[items[0]]});
  assert.equal(session.uploads.length,1);
  assert.equal(session.refs.length,1);
  const lookup = brainstormCatalog.read;
  let reads = 0;
  brainstormCatalog.read = id => { reads++; return lookup(id); };
  for (const empty of ['', ' \t\n ', '\u200b']) {
    const refused = await request(url,{action:'start',mode:'free',brief:empty,refs:[items[1]]},400);
    assert.match(refused.error,/想法或简报/);
    await request(base+'/recommend',{brief:empty,seed,uploads},400);
  }
  assert.equal((await request(url)).session.rounds.length,0);
  assert.equal(plans.length+draws.length+picks.length+reads,0);
  await request(base+'/recommend',{uploads:[upload('简报.txt',brief)]});
  assert.equal(picks[0].brief,'简报.txt\n'+brief);
  await request(url,{action:'start',mode:'free',brief});
  await settled(url);
  assert.equal(plans[0].uploads.length,1);
  assert.equal(plans[0].refs.length,1);
});

test('favorites are not parents, one-shot and locked references are distinct, free has no history', async t => {
  const {request,create,plans,draws,settled,close,reopen,brainstormCatalog} = setup(t);
  const url = await create({});
  const refs = [items[0],{...items[1],locked:true,take:'只借光影',title:'spoof'}];
  await request(url,{action:'start',mode:'free',refs},400);
  await request(url,{action:'start',mode:'free',brief,refs});
  const first = await settled(url);
  assert.equal(first.rounds[0].images.length,10);
  assert.equal(first.refs.length,1);
  assert.equal(first.refs[0].take,'只借光影');
  assert.equal(first.refs[0].title,items[1].title);
  assert.equal(draws[0].refs.length,1);
  const parents = [3,5,8,9].map(i => first.rounds[0].images[i].id);
  for (const id of parents) await request(url,{action:'favorite',id,selected:true});
  close(); reopen();
  brainstormCatalog.read = async() => null;
  await request(url,{action:'start',mode:'free',brief:'',parentIds:parents});
  const second = await settled(url);
  assert.deepEqual(second.favorites,parents);
  assert.deepEqual(second.rounds[1].parentIds,[]);
  assert.deepEqual(plans[1].parents,[]);
  assert.equal(plans[1].brief,'');
  assert.equal(plans[1].refs.length,1);
  assert.deepEqual(await request(first.refs[0].url),png);
  assert.deepEqual(await request(first.rounds[0].images[3].url),png);
  assert.equal((await request()).sessions.length,1);
  assert.deepEqual((await request('/api/projects')).projects,[]);
  for (const [mode,parentIds] of [['deepen',parents],['mix',parents.slice(0,1)],['extend',[]],['mix',[parents[0],parents[0]]],['extend',['other']]])
    await request(url,{action:'start',mode,parentIds},400);
  for (const mode of ['mix','extend','deepen']) {
    const parentIds = mode==='deepen' ? parents.slice(0,1) : parents;
    await request(url,{action:'start',mode,parentIds,refs:[],target:'packaging'});
    await settled(url);
    assert.deepEqual(plans.at(-1).parents.map(p=>p.id),parentIds);
    assert.deepEqual(readFileSync(draws.at(-1).parents[0].path),png);
    assert.equal(draws.at(-1).target,'packaging');
  }
  assert.equal(draws.length,50);
});

test('partial failure retries only requested failed work using its original snapshot', async t => {
  let count = 0;
  const {create,request,settled,plans} = setup(t,{async draw() {
    if (++count === 3 || count === 4) throw Error('sk-do-not-leak');
    return swatch(count);
  }});
  const url = await create();
  await request(url,{action:'start',mode:'free'});
  const round = (await settled(url)).rounds[0];
  assert.equal(round.status,'partial');
  assert.doesNotMatch(JSON.stringify(round),/sk-do/);
  const retry = {action:'retry',roundId:round.id};
  await request(url,{...retry,id:round.images[0].id},409);
  await request(url,{...retry,id:round.images[2].id});
  assert.equal((await settled(url)).rounds[0].status,'partial');
  await request(url,retry);
  assert.equal((await settled(url)).rounds[0].status,'done');
  assert.equal(count,12);
  assert.equal(plans.length,1);
});

test('missing model credentials stop the batch without losing completed images', async t => {
  let count = 0;
  const {request,create,settled} = setup(t,{async draw() {
    if (++count === 2) throw Error('请填写这个服务的 API Key。');
    return swatch(count);
  }});
  const url = await create();
  await request(url,{action:'start',mode:'free'});
  const [r] = (await settled(url)).rounds;
  assert.equal(count,2);
  assert.match(r.error,/模型与 API/);
  assert.equal(r.images[0].status,'done');
  assert.equal(r.images[2].status,'stopped');
  await request(url,{action:'retry',roundId:r.id});
  assert.equal((await settled(url)).rounds[0].status,'done');
  assert.equal(count,11);
});

test('stop, interrupted reopen and late results cannot trigger or overwrite another run', async t => {
  const gate = Promise.withResolvers(), drawing = Promise.withResolvers();
  let count = 0;
  const {request,create,close,reopen,root,settled} = setup(t,{async draw() {
    if (++count===2) { drawing.resolve(); await gate.promise; }
    return swatch(count);
  }});
  const url = await create({brief,uploads:[upload('原图.png',png)]});
  const start = {action:'start',mode:'free'};
  await request(url,start);
  await drawing.promise;
  await request(url,start,409);
  const {session:s} = await request(url);
  const id = s.rounds[0].images[0].id;
  await request(url,{action:'favorite',selected:true,id});
  await request(url,{action:'stop'});
  gate.resolve();
  const stopped = await settled(url);
  assert.equal(stopped.rounds[0].images[1].status,'stopped');
  assert.deepEqual(stopped.favorites,[id]);
  close();
  const db = new DatabaseSync(join(root,'nightflight.sqlite'));
  // Sessions from before the text requirement could begin with an image alone.
  s.brief = s.rounds[0].brief = '';
  db.prepare('UPDATE brainstorm_sessions SET state=?').run(JSON.stringify(s));
  db.close();
  reopen();
  const [r] = (await settled(url)).rounds;
  assert.equal(r.status,'stopped');
  assert.equal(r.brief,'');
  assert.equal(count,2);
  await request(url,{action:'retry',roundId:r.id});
  assert.equal((await settled(url)).rounds[0].status,'done');
  assert.equal(count,11);
});

test('identical files never count as ten works, including retries after restart',async t=>{
  let i=0;
  const {request,create,settled,close,reopen}=setup(t,{async draw(){return ++i<=11 ? png : swatch(i)}});
  const url=await create();
  await request(url,{action:'start',mode:'free'});
  const [r]=(await settled(url)).rounds;
  assert.equal(r.status,'partial');
  assert.equal(r.images.filter(x=>x.status==='done').length,1);
  assert.match(r.images[1].error,/完全重复/);
  close();reopen();
  const retry={action:'retry',roundId:r.id};
  await request(url,{...retry,id:r.images[1].id});
  assert.equal((await settled(url)).rounds[0].images[1].status,'failed');
  await request(url,retry);
  const [final]=(await settled(url)).rounds;
  assert.equal(final.status,'done');
  assert.equal(new Set(final.images.map(x=>x.sha256)).size,10);
  assert.equal(final.images[0].url,r.images[0].url);
});

const photoPath = base+'/photo-scene';
const photoInput = {target:'kv',scene:'rail',description:'  黄昏的侧光  ',confirm:true};
test('摄影底图仅接受确认过的目标、场景和补充说明，无需原稿和简报', async t => {
  const calls=[];
  const {request,root}=setup(t,{async photoScene(options){calls.push(options);return png;}});
  await request(photoPath,undefined,405);
  await request(photoPath,photoInput,403,'https://other.invalid');
  for(const change of [
    {confirm:undefined},{confirm:false},{confirm:'yes'}, {target:'other'},
    {scene:'carry'}, {target:'packaging'}, {scene:'__proto__'}, {scene:['rail']},
    {description:'a'.repeat(241)}, {description:1}, {brief:'原始简报'}, {uploads:[upload('原图.png',png)]},
  ]) await request(photoPath,{...photoInput,...change},400);
  assert.equal(calls.length,0);
  assert.deepEqual(await request(photoPath,photoInput),{dataUrl:'data:image/png;base64,'+png.toString('base64')});
  assert.equal(calls.length,1);
  const {dir,signal,...payload}=calls[0];
  assert.deepEqual(payload,{target:'kv',scene:'rail',description:'黄昏的侧光'});
  assert.deepEqual((await request()).sessions,[]);
  assert.deepEqual(readdirSync(join(root,'brainstorm')),[]);
});

test('摄影底图仅允许包装按需指定袋、瓶、盒，形态不放宽确认和素材隔离',async t=>{
  const calls=[];
  const {request}=setup(t,{async photoScene({dir,signal,...payload}){calls.push(payload);return png;}});
  const packaging={target:'packaging',scene:'carry',form:'bottle',confirm:true};
  await request(photoPath,{...photoInput,form:'box'},400);
  for(const change of [
    ...['',null,'can','__proto__',['box']].map(form=>({form})),
    {confirm:false},{brief:'原始简报'},{uploads:[upload('原图.png',png)]},
  ]) await request(photoPath,{...packaging,...change},400);
  assert.deepEqual(calls,[]);
  for(const form of ['pouch','bottle','box',undefined]){
    await request(photoPath,{...packaging,form});
    assert.deepEqual(calls.pop(),{target:'packaging',scene:'carry',description:'',...(form?{form}:{})});
  }
});

test('摄影底图并发受限，错误不泄漏且不重试，关闭工作台会丢弃迟到的底图', async t=>{
  let calls=0;
  const started=Promise.withResolvers(),finish=Promise.withResolvers();
  const {request,root,close}=setup(t,{async photoScene({signal}){
    calls++;
    if(calls===1) throw Error('secret sk-12345 /private/temp');
    if(calls===2) return Buffer.from('invalid');
    if(calls>3) return png;
    started.resolve(signal);
    return finish.promise;
  }});
  const failed=await request(photoPath,photoInput,502);
  assert.doesNotMatch(failed.error,/secret|sk-|private/);
  assert.equal(calls,1);
  await request(photoPath,photoInput,502);
  const pending=request(photoPath,photoInput,499);
  const signal=await started.promise;
  await request(photoPath,{target:'packaging',scene:'carry',confirm:true},409);
  close();
  assert.equal(signal.aborted,true);
  finish.resolve(png);
  assert.match((await pending).error,/取消/);
  assert.equal(calls,3);
  assert.deepEqual(readdirSync(join(root,'brainstorm')),[]);
});

const directorStart={action:'start',mode:'free',director:true};
function directorEngine(options={}) {
  const calls={direct:0,review:0};
  const engine={
    async direct(input) {
      calls.direct++;
      const concepts=Array.from({length:10},(_,i)=>({
        title:'标题'+i,idea:'构思'+i,prompt:'画面'+i,refIds:[],parentIds:[],
      }));
      const plan={benefit:input.brief,features:['细节'],referenceCount:0,conventions:'推测',
        shortlist:concepts.map(c=>({reason:c.idea})),rejected:[]};
      return {plan,concepts};
    },
    async review(input) {
      calls.review++;
      return options.judge?.(input,calls.review) ?? {ballots:[],verdict:{}};
    },
  };
  return {calls,engine};
}

test('总监版本跟随当轮，旧客户端与显式经典模式均保留 2.3',async t=>{
  const versions=[];
  const {engine}=directorEngine({judge({reviewVersion}){ versions.push(reviewVersion); }});
  const {create,request,settled}=setup(t,engine);
  const url=await create();
  for (const directorVersion of ['2.5','2.4',undefined,'2.3']) {
    await request(url,{...directorStart,directorVersion});
    const round=(await settled(url)).rounds.at(-1);
    assert.equal(round.director.version,directorVersion ?? '2.3');
    assert.equal(round.director.stage,'ready');
  }
  assert.deepEqual(versions,['2.5','2.4','2.3','2.3']);
});

test('总监版本只允许在启用总监的轮次开始时指定，重开后重评不换版或重画',async t=>{
  const versions=[];
  const {engine,calls}=directorEngine({judge({reviewVersion},n){
    versions.push(reviewVersion);
    if(n===1) throw Error('评审中断');
  }});
  const {create,request,settled,draws,close,reopen}=setup(t,engine);
  const url=await create();
  for (const directorVersion of ['2.6',2.5,2.4,null]) {
    await request(url,{...directorStart,directorVersion},400);
  }
  await request(base,{brief,directorVersion:'2.4'},400);
  await request(url,{action:'save',directorVersion:'2.4'},400);
  await request(url,{...directorStart,director:false,directorVersion:'2.4'},400);
  await request(url,{...directorStart,directorVersion:'2.4'});
  const [failed]=(await settled(url)).rounds;
  assert.equal(failed.director.stage,'failed');
  close();reopen();
  const review={action:'review',roundId:failed.id};
  await request(url,{...review,directorVersion:'2.3'},400);
  await request(url,review);
  const [retried]=(await settled(url)).rounds;
  assert.equal(retried.director.stage,'ready');
  assert.equal(retried.director.version,'2.4');
  assert.deepEqual(versions,['2.4','2.4']);
  assert.deepEqual(calls,{direct:1,review:2});
  assert.equal(draws.length,10);
});

test('V2.5 原稿复核中断时不发布半份建议，重开后沿用同版简报与十张原稿',async t=>{
  const {engine,calls}=directorEngine();
  let blind=0,potential=0,original=0;
  const {review}=createBrainstormEngine({execute:async({prompt,files,outputSchema})=>{
    const schema=outputSchema.properties;
    if(schema.impressions) {
      blind++;
      return {impressions:files.map(({id})=>({id,detail:'先看见茶杯倒影'}))};
    }
    assert.ok(prompt.includes(brief));
    assert.ok(!prompt.includes('后来改写的简报'));
    const code=n=>files.find(f=>readFileSync(f.path).equals(swatch(n))).id;
    if(schema.works) {
      potential++;
      const lead=code(8);
      return {lead,reason:'保留杯口与倒影的关系',works:files.map(({id})=>({
        id,action:id===lead?'revise':'drop',detail:'核对倒影与品名的位置',
      }))};
    }
    if(++original===2) throw Error('复核中断');
    const pick={id:code(3),reason:'看得清茶杯与标识'};
    return {idea:pick,benefit:pick,pitch:pick,risk:'缩小再看',violations:[],
      proposal:{memory:code(3),demo:null,reason:'只带一稿'}};
  }});
  const {create,request,settled,draws,close,reopen}=setup(t,{...engine,review});
  const url=await create();
  await request(url,{...directorStart,directorVersion:'2.5'});
  const [failed]=(await settled(url)).rounds;
  assert.equal(failed.director.stage,'failed');
  assert.equal(failed.director.review,undefined);
  assert.deepEqual([blind,potential,original],[4,4,2]);
  await request(url,{action:'save',brief:'后来改写的简报'});
  close();reopen();
  const retry={action:'review',roundId:failed.id};
  await request(url,{...retry,directorVersion:'2.4'},400);
  await request(url,retry);
  const session=await settled(url),[round]=session.rounds;
  assert.equal(round.director.stage,'ready',round.director.error);
  assert.equal(round.director.version,'2.5');
  assert.deepEqual([calls.direct,draws.length,blind,potential,original],[1,10,8,8,6]);
  assert.deepEqual(round.images,failed.images);
  const result=round.director.review;
  assert.deepEqual(result.originals,round.images.map(({id,sha256})=>({id,sha256})));
  assert.deepEqual(result.potential.verdict,{ids:[round.images[7].id],votes:4});
  assert.deepEqual(result.verdict.pitch,{ids:[round.images[2].id],votes:4});
  assert.deepEqual(result.proposal,{options:[{memory:round.images[2].id,demo:null}],votes:4});
  assert.deepEqual(session.favorites,[]);
  close();reopen();
  assert.deepEqual((await request(url)).session.rounds[0].director.review,result);
  await request(url,retry,409);
});

test('总监仅单轮生效，结果绑定当轮原稿，重启不重跑或自动收藏',async t=>{
  const {engine,calls}=directorEngine();
  const {create,request,settled,draws,plans,close,reopen}=setup(t,engine);
  const url=await create();
  await request(url,{...directorStart,director:'yes'},400);
  await request(url,directorStart);
  const s=await settled(url), [r]=s.rounds;
  assert.deepEqual(calls,{direct:1,review:1});
  assert.equal(draws.length,10);
  assert.equal(r.director.stage,'ready');
  assert.deepEqual(r.director.plan.shortlist.map(item=>item.id),r.images.map(item=>item.id));
  assert.deepEqual(r.director.review.originals,r.images.map(({id,sha256})=>({id,sha256})));
  assert.deepEqual(s.favorites,[]);
  close();reopen();
  await request(url,{action:'review',roundId:r.id},409);
  await request(url,{action:'start',mode:'free'});
  const next=await settled(url);
  assert.deepEqual(next.rounds[0],r);
  assert.equal(next.rounds[1].director,undefined);
  assert.equal(plans.length,1);
  assert.deepEqual(calls,{direct:1,review:1});
  assert.deepEqual((await request('/api/projects')).projects,[]);
});

test('缺图不投票，重试只补缺，评审异常只重评且沿用快照',async t=>{
  const {engine,calls}=directorEngine({judge({brief:task,images},n){
    assert.equal(task,brief);
    assert.equal(images.length,10);
    assert.deepEqual(readFileSync(images[0].path),swatch(1));
    if(n===1) throw Error('HTTP 401 /private/secret');
    return {ballots:[],verdict:{}};
  }});
  let draws=0;
  const {create,request,settled}=setup(t,{...engine,async draw(){
    if(++draws===6)throw Error('单张出图失败');
    return swatch(draws);
  }});
  const url=await create();
  await request(url,directorStart);
  const [partial]=(await settled(url)).rounds;
  assert.equal(partial.status,'partial');
  assert.equal(calls.review,0);
  const roundId=partial.id;
  await request(url,{action:'review',roundId},409);
  await request(url,{action:'save',brief:'后续改写的简报'});
  await request(url,{action:'retry',roundId});
  const [r]=(await settled(url)).rounds;
  assert.equal(r.status,'done');
  assert.equal(r.director.stage,'failed');
  assert.doesNotMatch(r.director.error,/secret/);
  assert.equal(r.director.review,undefined);
  await request(url,{action:'retry',roundId},409);
  await request(url,{action:'review',roundId});
  const [retried]=(await settled(url)).rounds;
  assert.equal(retried.director.stage,'ready');
  assert.deepEqual(retried.images,r.images);
  assert.deepEqual(calls,{direct:1,review:2});
  assert.equal(draws,11);
});

test('停止及意外重开时只恢复评审，迟到结果和被换掉的原图不能产生建议',async t=>{
  const gate=Promise.withResolvers(),entry=Promise.withResolvers();
  const {engine,calls}=directorEngine({judge:async(input,n)=>{
    if(n===1){entry.resolve();await gate.promise}
    return {ballots:[],verdict:{},n};
  }});
  const {root,create,request,draws,close,reopen,settled}=setup(t,engine);
  const url=await create();
  await request(url,directorStart);
  await entry.promise;
  await request(url,{action:'stop'});
  const s=await settled(url),[r]=s.rounds;
  assert.equal(r.status,'done');
  assert.equal(r.director.stage,'stopped');
  gate.resolve();
  close();
  // Simulate loss of power just after the last 'done' write.
  const db=new DatabaseSync(join(root,'nightflight.sqlite'));
  r.status='running';r.director.stage='drawing';
  db.prepare('UPDATE brainstorm_sessions SET state=? WHERE id=?').run(JSON.stringify(s),s.id);
  db.close();reopen();
  const review={action:'review',roundId:r.id};
  const path=join(root,'brainstorm',s.id,r.images[0].assetId+'.png');
  writeFileSync(path,swatch(97));
  await request(url,review);
  const failed=(await settled(url)).rounds[0];
  assert.equal(failed.director.stage,'failed');
  assert.equal(failed.director.review,undefined);
  assert.equal(calls.review,1);
  writeFileSync(path,swatch(1));
  await request(url,review);
  const final=(await settled(url)).rounds[0];
  assert.equal(final.director.review.n,2);
  assert.deepEqual(await request(r.images[0].url),swatch(1));
  writeFileSync(path,swatch(92));
  await request(r.images[0].url,undefined,409);
  assert.equal(draws.length,10);
});

test('折晴新简报走完整调度，十四选十后，匿名评审只看十张实际回传图',async t=>{
  const fresh='折晴口袋伞。给雨天搭地铁的通勤者看，卖点是收起来就能放进外套口袋。';
  const concepts=['口袋剪影','伞骨折尺','零钱对照','一掌量伞','通勤卡刻度','伞柄负形','雨停收纳','折线变衣缝',
    '衣架倒影','拉链路径','雨滴装饰','同色街景','拥挤车厢','标语叠排'];
  let draws=0,blind=0,votes=0;
  const engine=createBrainstormEngine({execute:async({prompt,files,outputSchema})=>{
    const schema=outputSchema?.properties;
    if (schema?.candidates) {
      assert.ok(prompt.includes(fresh));
      return {benefit:'折起来能放口袋',features:['收拢的伞骨','衣袋的开口'],conventions:'路人撑伞是可能的常用做法',
        candidates:concepts.map(title=>({title,idea:'以'+title+'表现折叠',mechanism:title+'的尺度关系',parentIds:[],refIds:[]}))};
    }
    if (schema?.shortlist) {
      assert.ok(prompt.includes(concepts[13]));
      return {shortlist:concepts.slice(0,10).map((name,i)=>({id:'C'+(i+1),reason:'突出'+name,prompt:'定格'+name})),
        rejected:concepts.slice(10).map((name,i)=>({id:'C'+(i+11),reason:name+'看不出收纳变化'}))};
    }
    if (!schema) {
      assert.ok(prompt.includes('定格'+concepts[draws]));
      return swatch(++draws);
    }
    assert.equal(draws,10);
    assert.equal(files.length,10);
    assert.ok(!prompt.includes(concepts[0]));
    const match=n=>files.find(f=>readFileSync(f.path).equals(swatch(n))).id;
    if (schema.impressions) {
      assert.equal(votes,0);
      assert.ok(!prompt.includes(fresh));
      blind++;
      return {impressions:files.map(({id})=>({id,detail:'看见不同色块'}))};
    }
    assert.equal(blind,4);
    assert.ok(prompt.includes(fresh));
    votes++;
    const pick=n=>({id:match(n),reason:'离线样本第'+n+'张'});
    return {idea:pick(2),benefit:pick(7),pitch:pick(4),violations:[],risk:'离线色块仅核验编号与顺序'};
  }});
  const {create,request,settled}=setup(t,engine);
  const url=await create({brief:fresh});
  await request(url,directorStart);
  const [r]=(await settled(url)).rounds;
  assert.equal(r.director.stage,'ready',r.director.error || r.error);
  assert.deepEqual([draws,blind,votes],[10,4,4]);
  assert.deepEqual(r.images.map(i=>i.title),concepts.slice(0,10));
  assert.deepEqual(r.director.plan.rejected.map(c=>c.title),concepts.slice(10));
  for (const [axis,n] of Object.entries({idea:2,benefit:7,pitch:4}))
    assert.deepEqual(r.director.review.verdict[axis],{ids:[r.images[n-1].id],votes:4});
});
