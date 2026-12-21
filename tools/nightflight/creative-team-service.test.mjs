import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { createNightflight } from './service.mjs';

async function localRequest(service, path, data, origin = 'http://localhost:4420') {
  const req = Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []);
  Object.assign(req, {
    url: path,
    method: data ? 'POST' : 'GET',
    headers: { host: 'localhost:4420', origin, 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
  });
  const res = {
    writeHead(status) {
      this.status = status;
    },
    end(result) {
      this.data = JSON.parse(result);
    },
  };
  await service.handle(req, res);
  return res;
}

const input={id:'new-team',mode:'auto',creativeTeam:true,brief:'为新服务设计主视觉'};
const api='/api/projects';
const later=()=>new Promise(r=>setTimeout(r,12));
async function fixture(t,runCreativeTeam){
 const root=await mkdtemp(join(tmpdir(),'team-service-'));
 const svc=createNightflight({root,runCreativeTeam,runStage:()=>{throw Error('原单案入口')}});
 t.after(async()=>{svc.close();await later();await rm(root,{recursive:true,force:true})});
 const request=(path,data)=>localRequest(svc,api+path,data);
 const get=async()=> (await request('/new-team')).data.project;
 async function until(done){
  for(let i=0;i<120;i++){const p=await get();if(done(p))return p;await later()}
  throw Error('未收到预期状态 '+JSON.stringify((await get())?.error));
 }
 return {request,get,until};
}
test('只有全自动纯文字 KV 能开启创意团队，重复提交不重跑，旧客户端不能误接手',async t=>{
 let runs=0;
 const {request,until}=await fixture(t,async({onEvent})=>{
   runs++;onEvent({stageId:'visual',text:'核对十稿'});throw Error('图片返回中断')
 });
 for(const invalid of [{mode:'collab'},{proposalKind:'packaging'},{researchOnly:true},{outlineOptions:{singleTouchpoint:true}},{attachments:[{name:'a.txt',data:'YQ=='}]}])
  assert.equal((await request('',{...input,...invalid})).status,400);
 assert.equal((await request('',input)).status,201);
 const stopped=await until(p=>p.status==='failed');
 assert.equal(stopped.error,'图片返回中断');assert.equal(stopped.stage,'visual');
 assert.equal(stopped.creativeTeam.progress,'核对十稿');
 assert.equal((await request('',input)).status,201);
 assert.equal((await request('',{...input,creativeTeam:false})).status,409);
 assert.equal((await request('/new-team/action',{kind:'message',text:'改一下'})).status,409);
 assert.equal(runs,1);
});


test('暂停使过期写入失效，重试复用同一回执目录且原稿只入库一次',async t=>{
 const calls=[];
 const {request,until}=await fixture(t,async({dir,checkpointDir,signal,onPartial,onEvent})=>{
  calls.push(checkpointDir);
  const path=join(dir,'sample.png');
  const contents=Buffer.from('fixture');
  await writeFile(path,contents);
  await onPartial({candidate:{id:'01',title:'第一张',path,sha256:createHash('sha256').update(contents).digest('hex')}});
  onEvent({stageId:'visual',text:'开始第二张'});
  if(calls.length===1){
    await new Promise(r=>signal.addEventListener('abort',r,{once:true}));
    onEvent({stageId:'final',text:'过期写入'});
  }
  throw Error('断线');
 });
 await request('',input);
 const first=await until(p=>p.creativeTeam?.candidates?.length);
 const p=await request('/new-team/action',{kind:'pause',expectedRevision:first.revision});
 assert.equal(p.status,200);assert.equal(p.data.project.status,'failed');
 const res=await request('/new-team/action',{kind:'retry',expectedRevision:p.data.project.revision});
 assert.equal(res.status,200);
 const retry=await until(p=>p.error==='断线');
 assert.equal(calls.length,2);
 assert.equal(calls[0],calls[1]);
 assert.equal(retry.artifacts.length,1);
 assert.equal(retry.creativeTeam.candidates.length,1);
 assert.ok(!JSON.stringify(retry).includes('过期写入'));
 assert.ok(!JSON.stringify(retry).includes(calls[0]));
});

test('完整 KV 先走原简报任务，不能跳过调研或与旧创意捷径混用',async t=>{
  let calls=0;
  const {request,until}=await fixture(t,async()=>{calls++});
  const full={...input,proposalKind:'kv',creativeTeam:false,fullProposal:true};
  for(const bad of [{creativeTeam:true},{mode:'collab'},{proposalKind:'packaging'},{researchOnly:true},
    {outlineOptions:{singleTouchpoint:true}},{attachments:[{name:'a.txt',data:'YQ=='}]}]){
    assert.equal((await request('',{...full,...bad})).status,400);
  }
  assert.equal((await request('',full)).status,201);
  const p=await until(x=>x.status==='failed');
  assert.equal(p.error,'原单案入口');
  assert.equal(p.fullProposal,true);
  assert.equal(p.stage,'brief');
  assert.equal(calls,0);
  assert.equal((await request('',input)).status,409);
});

test('十稿试选是文字 KV 的独立终点，不允许静默降为完整提案',async t=>{
 const {request,until}=await fixture(t);
 const task={id:'new-team',mode:'auto',brief:input.brief,proposalKind:'kv',fullProposal:true,kvSprint:true};
 for(const invalid of [{fullProposal:false},{kvSprint:'true'},{mode:'collab'},{proposalKind:'packaging'}])
   assert.equal((await request('',{...task,...invalid})).status,400);
 assert.equal((await request('',task)).status,201);
 const p=await until(p=>p.status==='failed');
 assert.equal(p.kvSprint,true);
 assert.equal((await request('',{...task,kvSprint:false})).status,409);
});
