import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable, Writable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as wait } from 'node:timers/promises';
import { createNightflight } from './service.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC','base64');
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
      return png;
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

test('favorites are not parents, one-shot and locked references are distinct, free has no history', async t => {
  const {request,create,plans,draws,settled,close,reopen,brainstormCatalog} = setup(t);
  const url = await create({});
  const refs = [items[0],{...items[1],locked:true,take:'只借光影',title:'spoof'}];
  await request(url,{action:'start',mode:'free',refs});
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
  await request(url,{action:'start',mode:'free',parentIds:parents});
  const second = await settled(url);
  assert.deepEqual(second.favorites,parents);
  assert.deepEqual(second.rounds[1].parentIds,[]);
  assert.deepEqual(plans[1].parents,[]);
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
    return png;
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
    return png;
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
    return png;
  }});
  const url = await create();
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
  db.prepare('UPDATE brainstorm_sessions SET state=?').run(JSON.stringify(s));
  db.close();
  reopen();
  const [r] = (await settled(url)).rounds;
  assert.equal(r.status,'stopped');
  assert.equal(count,2);
  await request(url,{action:'retry',roundId:r.id});
  assert.equal((await settled(url)).rounds[0].status,'done');
  assert.equal(count,11);
});
