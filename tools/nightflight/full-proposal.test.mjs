import test from 'node:test';
import assert from 'node:assert/strict';
import {projectEvidence,routeInputs,validatePages,fullLength,fullIntact} from './full-proposal.mjs';

test('完整比稿不能把简报推断当外部研究',()=>{
  const p={fullProposal:true,research:{findings:[]},artifacts:[]};
  assert.throws(()=>projectEvidence(p),/研究/);
});
test('融合需双票，分票时主案保留原件，三案不可重复',()=>{
  const team={decision:{main:'04',backups:['05','09']},reviews:[{pick:'fusion'},{pick:'original'}]};
  assert.deepEqual(routeInputs(team),['04','05','09']);
  team.reviews[1].pick='fusion';
  assert.deepEqual(routeInputs(team),['fusion','05','09']);
  team.decision.backups[0]='04';
  assert.throws(()=>routeInputs(team));
});
test('七页、空备注、内部评语和越界出处不能入版',()=>{
  const p={title:'试一试',body:'拿起一张纸',notes:'只说明这个动作'};
  const slides=Array.from({length:fullLength},(_,i)=>({...p,title:'标题'+i}));
  assert.throws(()=>validatePages(slides.slice(0,7)));
  assert.doesNotThrow(()=>validatePages(slides));
  for(const note of ['','主推原稿 03']) assert.throws(()=>validatePages([{...p,notes:note},...slides.slice(1)]));
});
test('完整终审核验绑定三套母版和每张图，不能只验套数',()=>{
  const routes=[...'ABC'].map(key=>({key,pptx:key+'.pptx',kv:key+'.png',slides:Array.from({length:fullLength},(_,i)=>({preview:key+i+'.png'}))}));
  assert.equal(fullIntact(routes,()=>true),true);
  assert.equal(fullIntact(routes,x=>x!=='B7.png'),false);
  routes[1].slides[0].preview=routes[2].slides[0].preview;
  assert.equal(fullIntact(routes,()=>true),false);
});

import {reviseText} from './full-refine.mjs';

test('精修保护主题、数字、证据边界和原始讲稿，只替换唯一可定位的正文',()=>{
  const route={slides:Array.from({length:fullLength},(_,i)=>({
    title:'标题'+(i+1),body:'受访者有12人，试读一页。',notes:'说明范围，保留原始记录。'
  }))};
  const edit=(page,from,to)=>({page,operation:'text',target:'layout',from,to});
  const {slides,applied}=reviseText(route,[
    edit(1,'标题1','换名'),edit(2,'12人','32人'),edit(3,'受访者','大家'),
    edit(4,'试读','保证读完'),edit(5,'试读','翻开'),edit(10,'试读','翻开'),
    {...edit(6,'试读','翻开'),target:'visual'}
  ]);
  assert.deepEqual(applied.map(a=>[a.page,a.field]),[[5,'body']]);
  assert.equal(slides[4].body,'受访者有12人，翻开一页。');
  assert.equal(route.slides[4].body,'受访者有12人，试读一页。');
  assert.equal(slides[4].notes,route.slides[4].notes);
});

import {completeReview} from './full-contract.mjs';

test('三案验收拒绝截断、错版、未复验和未解决的必改项',()=>{
  const log=i=>({pptx:i+'.pptx',sha256:'a'.repeat(64),issues:[],receipts:['logic','copy','craft'].map(role=>({
    role,pages:Array.from({length:20},(_,n)=>n+1),model:'model',completionId:'call',inputSha256:'b'.repeat(64)
  }))});
  const r={first:{logs:[1,2,3].map(log)},logs:[1,2,3].map(log),refined:true,blocked:false};
  const routes=r.logs.map(({pptx})=>({pptx}));
  const ok=()=>completeReview(routes,r,()=> 'a'.repeat(64));
  assert.ok(ok());
  assert.equal(completeReview(routes,r,()=> 'c'.repeat(64)),false);
  r.logs[1].receipts[2].truncated=true;
  assert.equal(ok(),false);
  r.logs[1].receipts[2].truncated=false;
  r.logs[0].issues.push({level:'P0'});
  assert.equal(ok(),false);
  r.logs[0].issues=[];
  r.refined=false;
  assert.equal(ok(),false);
});

import {nextRepair,unresolved,canRepair} from './full-contract.mjs';
const issue17={page:17,role:'copy',level:'P0',operation:'note',target:'layout',problem:'画幅与图文标注不符'};
test('自动修复第17页正文和讲稿，同时保留产品本身的方形特征与锁定的副标',()=>{
 const route={slides:Array.from({length:20},(_,i)=>({title:'标题'+i,body:'白色方形手帕',notes:'活动为建议。'}))};
 route.slides[16].body='方形图文版采用方形手帕。';
 route.slides[16].notes='图文采用一比一。';
 const fixed=reviseText(route,[issue17]);
 assert.deepEqual(fixed.slides[16],{title:'标题16',body:'4∶5图文版采用方形手帕。',notes:'图文采用4∶5。'});
 assert.equal(route.slides[16].notes,'图文采用一比一。');
 assert.deepEqual(fixed.applied.map(r=>r.field),['body','notes']);
 assert.equal(canRepair({...issue17,target:'visual'}),false);
 assert.equal(canRepair({...issue17,page:10}),false);
});
test('首轮必改不能靠重投消失，上游问题不自动改，连续返修受限',()=>{
 const before={issues:[issue17],pages:['a']};before.pages[16]='old';
 assert.equal(unresolved(before,[],before.pages).length,1);
 const changed=[...before.pages];changed[16]='new';
 assert.equal(unresolved(before,[],changed).length,0);
 assert.equal(unresolved({...before,issues:[{...issue17,target:'visual'}]},[],changed).length,1);
 assert.equal(nextRepair([before],2),true);
 assert.equal(nextRepair([before],4),false);
 assert.equal(nextRepair([{issues:[]}],2),false);
 assert.equal(nextRepair([{issues:[{...issue17,target:'brief'}]}],2),false);
});


test('同岗位的建议不能覆盖上游阻断，未知终审版本不降级',()=>{
 const a={...issue17,target:'visual',operation:'hold'};
 const b=unresolved({issues:[a]},[issue17],[]);
 assert.ok(b.some(x=>x.target==='visual'));
 assert.equal(nextRepair([{issues:b}],2),false);
 const log={pptx:'a',issues:[],sha256:'a',receipts:['logic','copy','craft'].map(role=>({model:'m',completionId:'id',inputSha256:'a',pages:Array.from({length:20},(_,i)=>i+1),role}))};
 const logs=[log,log,log];
 assert.equal(completeReview(logs,{first:{logs},logs,protocol:91,refined:true,blocked:false},()=> 'a'),false);
});
test('返修保留单位、限定范围、否定词与备注中的待核状态',()=>{
 const route={slides:Array.from({length:20},(_,i)=>({title:'标题'+i,body:'容量12毫升，不支持热水。',notes:'待核，未实测，不适用。'}))};
 for(const [from,to] of [['12毫升','12升'],['不支持','支持'],['待核','已核'],['未实测','实测'],['不适用','适用']]){
  const edit={page:2,from,to,target:'layout',operation:'text'};
  assert.equal(reviseText(route,[edit]).applied.length,0,from);
 }
});

import {receiptScope,reviewedPage} from './full-contract.mjs';
test('每轮回执只核对本案本版，缺票、对调或改演讲备注立即失效',()=>{
 const numbers=Array.from({length:20},(_,i)=>i+1);
 const routes=Array.from('ABC',key=>({pptx:key+'.pptx',slides:numbers.map(n=>({title:key+n,body:'正文',notes:'讲稿',preview:key+n+'.png'}))}));
 const digest=()=>'a'.repeat(64);
 function round(n){
   const logs=routes.map(({pptx,slides})=>{
     const log={pptx,sha256:digest(),issues:[],pages:slides.map(s=>reviewedPage(s,digest())),previews:numbers.map(digest)};
     log.receipts=['logic','copy','craft'].map(role=>{
       const read={role,round:n,verify:n>1,model:'m',completionId:pptx+n+role,inputSha256:'b'.repeat(64),pages:numbers};
       return {...read,scope:receiptScope(log,read)};
     });
     return log;
   });
   return {protocol:2,logs,round:n,blocked:false,refined:n>1,first:n>1?round(n-1):undefined};
 }
 const proof=round(3);
 const ok=p=>completeReview(routes,p,digest);
 assert.equal(ok(proof),true);
 const carried=structuredClone(proof);
 carried.logs[0]=structuredClone(carried.first.logs[0]);
 carried.changes=[{carried:true,previousHash:digest()}];
 assert.equal(ok(carried),true);
 carried.logs[0].receipts[0].round=3;
 assert.equal(ok(carried),false);
 const swap=structuredClone(proof);swap.logs[1].receipts=swap.logs[0].receipts;
 assert.equal(ok(swap),false);
 const missing=structuredClone(proof);missing.first.first.logs[2].receipts.pop();
 assert.equal(ok(missing),false);
 routes[2].slides[1].notes='另一个版本';
 assert.equal(ok(proof),false);
});

test('一案需上游，一案合格，还有一案可以继续，不能整组停住',async()=>{
 const {routeStates}=await import('./full-contract.mjs');
 const logs=[{issues:[{...issue17,target:'visual'}]},{issues:[]},{issues:[issue17]}];
 assert.equal(nextRepair(logs,2),true);
 assert.deepEqual(routeStates(logs,1),['hold','revise','revise']);
 assert.deepEqual(routeStates(logs,2),['hold','ready','revise']);
 assert.deepEqual(routeStates(logs,4),['hold','ready','limit']);
 assert.equal(nextRepair([logs[0],logs[1],logs[1]],2),false);
});
test('叙事验图只重拍被否决镜头，复验仍不合格不得排版',async()=>{
 const {shootUntilClear}=await import('./storyboard.mjs');
 const work=[],bad={show:'有手',hide:'不露实物'};
 const draw=async names=>{work.push(Object.keys(names));return Object.keys(names).map(id=>({id,sha256:id+work.length}))};
 const check=async photos=>({result:{scene:{repair:photos[0].sha256==='scene1'?'提前露出':''},before:{repair:''}}});
 const result=await shootUntilClear({scene:bad,before:bad},draw,check,()=>{});
 assert.deepEqual(work,[['scene','before'],['scene']]);
 assert.deepEqual(result.photos.map(a=>a.sha256),['scene2','before1']);
 await assert.rejects(shootUntilClear({scene:bad},draw,async()=>({result:{scene:{repair:'提前露出'}}}),()=>{}),/未通过/);
});

test('活动图只有本案本次按页序验图通过才算有效，不接受旧图或补拍未决',async()=>{
 const {validRecheck}=await import('./full-contract.mjs');
 const {createHash}=await import('node:crypto');
 const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 const plan={origin:{images:['kv','a','b'],cue:{reveal:3}},frames:{1:'scene',20:'product'},slots:[1,4,12,18,20]};
 const prior={outputs:[],logs:[{sha256:'previous',director:{retakes:[]}}]};
 const result={view18:{seen:'顾客亲手操作',repair:''}};
 const trace={step:'shotCheck-A',calls:[{requestId:'call',model:'m',inputPacketHash:'h'}],
   sha256:hash(result),inputs:['kv','a','new','b']};
 const verified=[{trace,result,changed:[18],images:[{sha256:'new',original:'kv',calls:[{requestId:'draw'}]}]}];
 const proof={round:2,first:prior,logs:[{slots:plan.slots}],outputs:[{name:'活动示意-A.png',sha256:'new'}],
   changes:[{key:'A',redraw:true,previousHash:'previous',verified}]};
 assert.equal(validRecheck(proof,0,plan),true);
 for(const tamper of [
    t=>delete t.changes[0].verified,
    t=>t.outputs[0].sha256='other',
    t=>t.changes[0].verified[0].trace.step='shotCheck-C',
    t=>t.changes[0].verified[0].trace.inputs.reverse(),
    t=>{const v=t.changes[0].verified[0];v.result.view18.repair='换图';v.trace.sha256=hash(v.result)}
 ]){
   const copy=structuredClone(proof);tamper(copy);
   assert.equal(validRecheck(copy,0,plan),false);
 }
});

test('复核仍要求换内页照片时合并为一次重拍，不能补拍已锁海报或覆盖上游意见',async()=>{
 const {cameraRepairs}=await import('./full-contract.mjs');
 const issue={level:'P0',operation:'note',target:'layout',targets:['art'],ground:{kind:'画面'},slot:15,page:2,
   role:'craft',problem:'展示步骤缺少操作端',change:'补拍，露出操作端'};
 const log={slots:[1,15,12,18],director:{retakes:[]},plan:{origin:{camera:{frames:{15:{show:'细节',hide:'背景'}}}}},
   issues:[issue,{...issue,role:'logic'}]};
 const before=structuredClone(log);
 const fixes=cameraRepairs(log);
 assert.equal(fixes.length,1);
 assert.equal(fixes[0].slot,15);
 assert.match(fixes[0].prompt,/操作端/);
 assert.deepEqual(log,before);
 for(const v of [{operation:'hold'},{target:'visual'},{level:'P1'},{targets:['body']},{slot:12,page:3},{slot:18,page:4}]){
   assert.deepEqual(cameraRepairs({...log,issues:[{...issue,...v}]}),[]);
 }
 assert.deepEqual(cameraRepairs({...log,director:{retakes:[{slot:15,prompt:'原指令'}]}}),[{slot:15,prompt:'原指令'}]);
 assert.deepEqual(cameraRepairs({...log,plan:undefined}),[]);
});
test('相连镜头退回时顺序补拍，后一镜看到新前镜，绝不借用未过稿或泄露后段',async()=>{
 const {redrawSequence}=await import('./storyboard.mjs');
 const orders={after:{page:9,phase:'后'},scene:{page:4,phase:'前'},before:{page:2,phase:'前'},place:{page:1,phase:'前'}};
 const existing=Object.fromEntries(Object.keys(orders).map(id=>[id,{id,sha256:id}]));
 const seen=[];
 const one=async(part,refs)=>{
   const id=Object.keys(part)[0];seen.push([id,...refs.map(v=>v.sha256)]);
   return [{id,sha256:id+'2'}]
 };
 const result=await redrawSequence(orders,{before:orders.before,place:orders.place},existing,one);
 assert.deepEqual(seen,[['place','place','scene'],['before','before','place2','scene']]);
 assert.deepEqual(result.map(v=>v.id),['place','before']);assert.equal(existing.place.sha256,'place');
});
test('衔接重拍拒绝旧图，不接受换错镜头的返回值',async()=>{
 const {redrawSequence}=await import('./storyboard.mjs');
 const orders={before:{page:4,phase:'前'},after:{page:10,phase:'后'}};
 const prior={before:{id:'before',sha256:'old'},after:{id:'after',sha256:'later'}};
 for(const stale of [prior.before,prior.after]){
   await assert.rejects(redrawSequence(orders,{before:orders.before},prior,async(_,refs)=>{
    assert.deepEqual(refs.map(r=>r.id),['before']);
    return [stale]
   }),/补拍镜头未更新/);
 }
});
test('导演可先拍后页的关键动作，再以新图为准拍前一刻，放映顺序不变',async()=>{
 const {redrawSequence}=await import('./storyboard.mjs');
 const orders={establish:{page:1,phase:'前'},action:{page:2,phase:'前'}};
 const latest={establish:{id:'establish',sha256:'a'},action:{id:'action',sha256:'b'}};
 const inputs=[];
 await redrawSequence(orders,orders,latest,async(set,refs)=>{
  const id=Object.keys(set)[0];inputs.push([id,...refs.map(x=>x.sha256)]);
  return [{id,sha256:id+'new'}];
 },'action');
 assert.deepEqual(inputs,[['action','b'],['establish','a','actionnew']]);
 assert.deepEqual(Object.keys(orders),['establish','action']);
});
test('联拍机位表适配桌面与命令行同一校验器',async()=>{
 const {pickupSchema}=await import('./storyboard.mjs');
 const {valid}=await import('./book-director.mjs');
 const spec=pickupSchema(['first','last']);
 const v={lead:'last',cause:'动作衔接',setup:'近景',shots:{first:{camera:'抬手',useAdjacent:'yes'},last:{camera:'放下',useAdjacent:'no'}}};
 valid(spec,v);
 assert.throws(()=>valid(spec,{...v,lead:'third'}));
 assert.throws(()=>valid(spec,{...v,shots:{...v.shots,last:{camera:'放下',useAdjacent:true}}}));
});

test('客户稿拦截内部补证请求，保留可核实的样本限定与消费者动作',()=>{
  const slides=Array.from({length:fullLength},(_,i)=>({title:'标题'+i,body:'本次调查仅限上海受访者。',notes:'请在使用前补充清水。'}));
  assert.doesNotThrow(()=>validatePages(slides));
  for(const field of ['title','body','notes']){
    assert.throws(()=>validatePages([{...slides[0],[field]:'请客户补充检测报告'},...slides.slice(1)]),/内部质检/);
  }
});
