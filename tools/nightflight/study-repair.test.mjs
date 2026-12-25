import assert from 'node:assert/strict';
import test from 'node:test';
import {studyHandoff,acceptStudy,studyPacket} from './study-repair.mjs';
const book={key:'C',commerce:{metric:'体验完成率',test:'完成体验人数除以经过人数'},slides:[{slot:19,title:'试验',body:'换摆位',notes:'用高亮调整主题'},{slot:20,title:'结论',body:'来体验',notes:'算作留意'}]};
const issue={page:1,slot:19,role:'logic',level:'P0',target:'strategy',operation:'hold',ground:{kind:'逻辑'}};
const log={sha256:'orig',issues:[issue],director:{hold:'验证范围越界',block:{slot:19,kind:'逻辑',quote:'调整主题'},retakes:[],reframe:[],cuts:[]}};
const request='修正终审第 1 页正文和讲稿的问题。';
const plan=[{mode:'edit',targets:[{page:1,field:'body'},{page:1,field:'notes'}]}];
test('only reopen an explicitly authorized test inference, keeping unrelated holds intact',()=>{
 assert(studyHandoff(log,book,request,plan));
 for(const bad of ['洞察写深','终审不要改。','终审没问题。','只改文案。'])assert(!studyHandoff(log,book,bad,plan));
 assert(!studyHandoff(log,book,request,[]));
 for(const patch of [{slot:8},{target:'visual'},{role:'craft'}])assert(!studyHandoff({...log,issues:[{...issue,...patch}]},book,request,plan));
 assert(!studyHandoff({...log,issues:[issue,{...issue,slot:12}]},book,request,plan));
});
test('a fresh read must identify the changed decision and the original metric using exact evidence',()=>{
 const h=studyHandoff(log,book,request,plan);
 const next=structuredClone(book);next.slides[0].body='只比较摆位';next.slides[0].notes='不能换主张，以完成体验人数除以经过人数。';
 const packet=studyPacket(h,next),v={verdict:'pass',scope:'只比较摆位',measure:'以完成体验人数除以经过人数',decision:'不能换主张',why:'动作相符'};
 assert(acceptStudy(packet,v));
 for(const patch of [{verdict:'fail'},{scope:'改主张'},{decision:''},{measure:'并不存在'}])assert(!acceptStudy(packet,{...v,...patch}));
 assert(!acceptStudy(studyPacket(h,book),v));
});
import {verifyDelta} from './focused-revision.mjs';
test('rechecking a linked study requires a correction but can keep the accepted control page verbatim',()=>{
 const prior=[{index:1,page:1,field:'body',value:'只改摆位'},{index:2,page:2,field:'notes',value:'能验证体验好感'}];
 const retry={kind:'feedback',studyGap:true,issues:[],gap:'推断越界',last:prior};
 const revised=[prior[0],{...prior[1],value:'只验证完成率'}];
 assert.doesNotThrow(()=>verifyDelta(prior,revised,retry));
 assert.throws(()=>verifyDelta(prior,prior,retry));
 assert.throws(()=>verifyDelta(prior,revised,{...retry,issues:[{index:1}]}));
 assert.throws(()=>verifyDelta(prior,revised,{...retry,kind:'final'}));
 assert.throws(()=>verifyDelta(prior,revised,{...retry,studyGap:false}));
});
import {confirmedStudy,validActivity} from './study-repair.mjs';
import {digestOf} from './focus-contract.mjs';
test('do not add a missing activation image under a text-only or all-photography lock',()=>{
 for(const line of ['仅改文字','配图都不改','保留所有图片','原图保持原样','只改讲稿','不要调整画面','保留内页图','终审问题不用解决']){
  assert(!studyHandoff(log,book,line+'。'+request,plan),line);
 }
 assert(studyHandoff(log,book,'主视觉保留。'+request,plan));
});
test('changing evidence invalidates the recorded study and the activity must be the actual embedded image',()=>{
 const h=studyHandoff(log,book,request,plan),next=structuredClone(book);
 next.slides[0].body='只比较摆位';next.slides[0].notes='不能换主张，以完成体验人数除以经过人数。';
 const packet=studyPacket(h,next),result={verdict:'pass',scope:'只比较摆位',measure:'以完成体验人数除以经过人数',decision:'不能换主张',why:'动作相符'};
 const trace={calls:[{requestId:'q'}],sha256:digestOf(result)};
 const study={h,result,trace,input:digestOf(packet),passed:true};
 assert(confirmedStudy(study,next));
 next.slides[0].notes+='甚至可以更换主张。';
 assert(!confirmedStudy(study,next));
 const photo={view18:{seen:'完成体验',repair:''}};
 const t={changed:[18],images:[{sha256:'photo',original:'origin'}],result:photo,trace:{...trace,inputs:['photo'],sha256:digestOf(photo)}};
 const screen={key:'C',slides:[{slot:18}],plan:{origin:{images:['origin']}}};
 const record={page:1,name:'活动示意-C.png',digest:'photo',embedded:'photo',reads:[t]};
 assert(validActivity(record,screen));
 for(const x of [{embedded:'swap'},{page:2},{name:'活动示意-A.png'},{reads:[]}]){
   assert(!validActivity({...record,...x},screen));
 }
 t.result.view18.repair='重拍';
 assert(!validActivity(record,screen));
});
