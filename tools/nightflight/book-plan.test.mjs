import test from 'node:test';
import assert from 'node:assert/strict';
import {planFor,validPlan,writeOrder} from './book-plan.mjs';
import {nextSlots,directorEvidence,directorScope,bookIdentity,baseSlots} from './whole-book.mjs';
import {checkScript} from './full-layout.mjs';
const seed={include:[5],peak:12,opening:'低处的招牌',turn:'看见完整产品',payoff:'透过杯底看见街景',finish:'动手去试',reason:'只有这条证据与行动相关',photos:['place','product','scene','before','after']};
const make=(patch={})=>planFor({...seed,...patch},'s1','a'.repeat(64));
const pages=[1,3,5,7,8,10,12,15,16,17,18,19,20];
test('write only the selected pages and preserve locked components, citations and a distinct peak',()=>{
 const plan=make();
 assert.deepEqual(plan.slots,pages);
 assert.equal(writeOrder(plan).length,13);
 assert.equal(plan.frames[7],'scene');
 assert(validPlan(plan,'s1'));
 assert(!validPlan({...plan,peak:15},'s1'));
 assert(!validPlan(plan,'another'));
 const s={why:'动作和品牌相连',focus:'15',slides:pages.map(n=>({slot:n,title:'稿件'+n,body:'看动作',notes:'完整句。'}))};
 const facts=['市场','受众','同类'].map((subject,i)=>({subject,source:'城报'+i,conclusion:'市场数据',boundary:'仅供参考',url:'https://test.invalid/'+i}));
 s.slides[2].title='顾客怎么想';
 checkScript(s,{main:'原主标',secondary:'原副标'},facts,plan);
 assert.equal(s.slides[5].title,'原主标');
 assert.match(s.slides[2].notes,/城报1/);
 for(const f of facts)assert.equal(s.slides.map(p=>p.notes).join('').split(f.url).length,2);
 assert.throws(()=>checkScript({...s,slides:s.slides.slice(0,12)},{},facts,plan));
});
test('validate a useful sequence and a unique set of photographs, no regression to old approval rules',()=>{
 for(const patch of [{include:[]},{include:[4,5,6]},{include:[5,10]},{include:[5,5]},{include:[5,9,11]},{photos:Array(5).fill('scene')},{peak:13},{finish:''}])assert.throws(()=>make(patch));
 assert.throws(()=>nextSlots(baseSlots,[2,4,6,9,11,13,14]));
 assert.deepEqual(nextSlots(make({include:[5,14]}).slots,[14],make({include:[5,14]})),pages);
 assert.throws(()=>nextSlots(pages,[5],make()));
});
test('plan is part of the delivery record and cannot be swapped after review',()=>{
 const plan=make(),log={plan,identity:'book',slots:pages};
 const d=log.director={receipt:{requestId:'1',model:'x',inputPacketHash:'h'},round:1,thesis:'判断',cuts:[],advice:[],proofs:[],edits:[],retakes:[],reframe:[],ready:true};
 d.scope=directorScope(log,d);
 assert(directorEvidence(log,1));
 assert.notEqual(bookIdentity({plan}),bookIdentity({plan:make({peak:18})}));
 log.plan=make({peak:16});assert(!directorEvidence(log,1));
});

import {safeEditing} from './full-layout.mjs';
import {shotList} from './full-photos.mjs';
test('keep the validated page together when the last part of a proposed rewrite is cut off',()=>{
 const safe={slot:19,title:'换杯吗',body:'观察来客',notes:'请核对分母。'};
 const bad={title:'截断标题',body:'新文案',notes:'原'.repeat(163)+'如果'};
 const raw={slides:[bad]},recovered=safeEditing(raw,[19],[safe],165);
 assert.deepEqual(recovered.kept,[19]);
 assert.deepEqual(recovered.slides,[{title:safe.title,body:safe.body,notes:safe.notes}]);
 assert.equal(raw.slides[0].body,'新文案');
 assert.throws(()=>safeEditing(raw,[19],[{...safe,notes:'半句'}],165));
 assert.throws(()=>safeEditing(raw,[19],[],165));
 assert.deepEqual(safeEditing({slides:[{...bad,notes:'改得更短。'}]},[19],[safe],165).kept,[]);
});
test('distinct lens per book and a legacy photo set remain addressable by stable names',()=>{
 const sheets=Array.from('ABC',key=>Object.values(shotList(key,true)));
 assert.equal(new Set(sheets.flat()).size,15);
 assert.equal(shotList('B',false).scene,'使用场景-B.png');
 assert.equal(shotList('B',false).before,'使用起点.png');
 assert.equal(shotList('B',true).before,'使用起点-B.png');
});

import {assignBook,assignedPlan} from './book-plan.mjs';
test('display A can carry strategy B without routing the plan for the other poster',()=>{
 const input={key:'A',strategyId:'B',kv:'原作06.png',images:['1','2','3','4','5','6'].map(x=>x.repeat(64))};
 const plan=assignBook(seed,input);
 assert(assignedPlan(plan,{key:'A',copyId:'B',kv:input.kv}));
 for(const patch of [{key:'B'},{copyId:'A'},{kv:'原作01.png'}])
   assert(!assignedPlan(plan,{key:'A',copyId:'B',kv:input.kv,...patch}));
 assert(!assignedPlan({...plan,payoff:'另一个画面'},{key:'A',copyId:'B',kv:input.kv}));
 assert.throws(()=>assignBook(seed,{...input,images:[]}));
});

test('review sees the source of embedded photographs, including retakes, without reclassifying the selected poster', async()=>{
 const {reviewArt}=await import('./book-plan.mjs');
 const images='012345'.split('').map(c=>c.repeat(64));
 const r={plan:{frames:{1:'scene',7:'after'},origin:{images}}};
 const at=(slot,...keys)=>reviewArt(r,slot,keys.map(sha256=>({sha256})));
 assert.equal(at(7,images[5]),'可补拍内页摄影');
 assert.equal(at(7,images[0]),'已选海报');
 assert.equal(at(7,images[5],images[0]),'已选海报');
 assert.equal(at(7,images[2]),undefined);
 assert.equal(at(7),undefined);
 assert.equal(at(1,images[1]),undefined);
 assert.equal(at(12,images[5]),undefined);
 r.photographs=[{slot:7,sha256:'a'.repeat(64)}];
 assert.equal(at(7,'a'.repeat(64)),'可补拍内页摄影');
 assert.equal(at(7,images[5]),undefined);
 assert.equal(reviewArt({plan:{}},7,[{sha256:images[5]}]),undefined);
});

test('AI timing changes real chapter order without crossing route receipts or changing the legacy order',async()=>{
 const {checkCues,assignBook,assignedPlan}=await import('./book-plan.mjs');
 const {slotsOf}=await import('./whole-book.mjs');
 const cues={A:{lead:'顾客',reveal:6,peak:16},B:{lead:'产品',reveal:3,peak:12},C:{lead:'证据',reveal:7,peak:18}};
 checkCues(cues);
 assert.throws(()=>checkCues({...cues,B:{...cues.B,reveal:6}}));
 for(const [key,cue] of Object.entries(cues)){
  const origin={key,kv:key+'稿',strategyId:'s1',images:'123456'.split('').map(c=>c.repeat(64)),cue,cueReceipt:'a'.repeat(64)};
  const p=assignBook({...seed,include:[2,5,11,13],peak:cue.peak,story:{question:'礼物去哪了',hidden:'答案藏在树下',clue:'一截红丝带',answer:'礼盒长成了树'}},origin);
  assert.equal(p.slots[cue.reveal-1],12);
  assert.equal(p.slots[1],{顾客:7,产品:3,证据:5}[cue.lead]);
  assert(p.slots.indexOf(16)>p.slots.indexOf(12));
  const slides=p.slots.map(slot=>({slot}));
  assert.deepEqual(slotsOf({slides,plan:p}),p.slots);
  assert.throws(()=>slotsOf({slides}));
  assert(assignedPlan(p,{key,kv:origin.kv,copyId:'s1'}));
  assert(!assignedPlan({...p,origin:{...origin,cue:{...cue,reveal:4}}},{key,kv:origin.kv,copyId:'s1'}));
  assert.throws(()=>nextSlots(p.slots,[p.slots[1]],p));
 }
});

import {posterDetails} from './whole-book.mjs';
test('只有海报细节能还原全幅，保留旧版引子',()=>{
 assert.deepEqual(posterDetails({origin:{cue:{}}}),[13]);
 assert.deepEqual(posterDetails(),[9,11,13]);
});

test('新编排仅可补拍独立封面线索，保留主视觉和旧协议',async()=>{
 const {reviewArt}=await import('./book-plan.mjs');
 const images='012345'.split('').map(c=>c.repeat(64));
 const r={plan:{origin:{images,cue:{reveal:4}},frames:{1:'scene'}}};
 assert.equal(reviewArt(r,1,[{sha256:images[1]}]),'可补拍内页摄影');
 assert.equal(reviewArt(r,1,[{sha256:images[0]}]),'已选海报');
 delete r.plan.origin.cue;
 assert.equal(reviewArt(r,1,[{sha256:images[1]}]),undefined);
});
test('研究页只去掉脚注已完整承接的重复尾巴，其他断句退回重写',async()=>{
 const {evidenceCopy}=await import('./full-layout.mjs');
 const source='某自然馆  /  2026';
 assert.equal(evidenceCopy('有人参加过。 某自然馆，',source),'有人参加过。');
 assert.equal(evidenceCopy('某自然馆，提供参观。',source),'某自然馆，提供参观。');
 assert.throws(()=>evidenceCopy('有人参加过。 下一步，',source));
});
