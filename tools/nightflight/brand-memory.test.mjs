import test from 'node:test';
import assert from 'node:assert/strict';
import {planMemory,readMemory,selectedDecision} from './brand-memory.mjs';

const brief='页声书签，按住红点播放。门店有样书，请争取试听。';
const prior={basis:'example',study:{opportunity:{goal:'请争取试听'}},brand:{decision:{},challenge:{},checks:[]},
 checks:[{id:'initial',input:'9'.repeat(64)}],design:{checks:[],idea:{},category:{},edit:{},review:{verdict:'advance'},
 offer:{scene:'按住书签红点，孩子听到家人的声音。',front:'想再听一次，省掉找语音的步骤。',action:'拿起样书按住红点。'}}};
const pitch={retain:'按住书签红点',anchor:'按住红点播放',moment:'翻到睡前故事中间，出差的人不能接着讲。',line:'页声在句号处，让远方的人接着读。',cue:'句号接红点。',why:'手指停在句尾，按住就能让声音接上。',first:'句号接红点。孩子在灯下按住书签红点，听完妈妈的下半句。',again:'句号接红点。生日卡片读到末尾，按住听到祝福。',later:'句号接红点。毕业生在赠书里按住听到告别。',bridge:'在样书的句尾试着按住红点，听听声音。',service:'建议获批后帮家人试录一句。',risk:'人们也会以为任何有声书都能做到。',control:'交替摆放两张海报，各组主动试听者除以入店总人数。',metric:'另获批准后，实际购买人数除以全部入组人数。',recall:'需批准，次日无提示写出品牌，答对人数除以全部入组人数，分列答错及空白。',stop:'若误认增加或试听减少，撤回这组构思。'};
const ballot=(brand,action,usable='两者')=>({brand,action,usable,reason:'句号停住时，品牌与书页的关系更清楚。',risk:'手指遮住了书页，孩子能否理解仍需验证。'});
const run=async(rows,base=prior)=>{
 const contexts=[];
 const record=await planMemory({prior:base,packet:{brief,feedback:[]},call:async(_,images,schema,task)=>{
  const idx=contexts.length,parsedOutput=rows[idx];
  contexts.push(JSON.parse(task.context));
  task.validateResponse(parsedOutput);
  return {parsedOutput,threadId:'n'+idx,inputPacketHash:String(idx+1).repeat(64),model:'text'};
 }});
 return {record,contexts,view:readMemory(record,base,brief)};
};
test('两次都选后者，留用原案，不能把顺序敏感的票合成获胜',async()=>{
 const {view,contexts}=await run([pitch,ballot('乙','相当'),ballot('乙','相当')]);
 assert.equal(view.status,'unstable');
 assert.equal(view.scene,prior.design.offer.scene);
 assert.deepEqual(contexts[1],{...contexts[2],甲:contexts[2].乙,乙:contexts[2].甲});
 assert(!JSON.stringify(contexts.slice(1)).includes(pitch.why));
 assert.equal(view.votes[0].brand,'新稿');
 assert.equal(view.votes[1].brand,'原稿');
});
test('以同一原稿下的换序判断为准，记忆占优但行动变弱也不替换',async()=>{
 const {record,view}=await run([pitch,ballot('乙','相当'),ballot('甲','相当')]);
 assert.equal(view.status,'test');assert.equal(view.scene,pitch.first);
 for(const edit of [x=>x.status='keep',x=>x.plan.cue='改过。',x=>x.checks[2].id='initial',x=>x.rows.reverse(),x=>{x.rows.reverse();x.checks=[x.checks[0],x.checks[2],x.checks[1]];x.status='keep'},x=>x.checks[1].input=x.checks[0].input]){
  const changed=structuredClone(record);edit(changed);
  assert.throws(()=>readMemory(changed,prior,brief));
 }
 assert.throws(()=>readMemory(record,{...prior,basis:'new'},brief));
 for(const [a,b,status] of [[ballot('乙','甲'),ballot('甲','乙'),'keep'],[ballot('相当','相当','都不足'),ballot('相当','相当','都不足'),'hold']]){
  const r=await run([pitch,a,b]);assert.equal(r.view.status,status);
 }
 for(const bad of [{first:'随便换个颜色。'},{first:'小孩触碰句号接红点。'},{retain:'听完妈妈的下半句'},{service:'现已提供新服务。'},{recall:'看看顾客喜不喜欢。'},{line:'同类唯一。'},{anchor:'新一代智能芯片'}])await assert.rejects(run([{...pitch,...bad},ballot('乙','乙'),ballot('甲','甲')]),{code:'INVALID_STAGE_OUTPUT'});
});

test('新稿只在品牌与原行动一起通过时进入交接，未来情境和服务不冒充当前承诺',async()=>{
 const original=structuredClone(prior);
 const {view:pass}=await run([pitch,ballot('乙','乙'),ballot('甲','甲')]);
 const selected=selectedDecision({...prior,memory:pass});
 assert.equal(selected.design.offer.scene,pitch.first);
 assert.equal(selected.design.offer.front,prior.design.offer.front);
 assert.equal(selected.design.offer.action,prior.design.offer.action);
 assert.equal(selected.design.offer.control,pitch.control);
 assert.equal(selected.design.offer.metric,pitch.metric);
 assert(!JSON.stringify(selected).includes(pitch.again));
 assert(!JSON.stringify(selected).includes(pitch.service));
 for(const [a,b] of [[ballot('乙','乙'),ballot('乙','乙')],[ballot('乙','甲'),ballot('甲','乙')],[ballot('乙','乙','甲'),ballot('甲','甲','乙')]]){
  const {view}=await run([pitch,a,b]);
  const kept=selectedDecision({...prior,memory:view});
  assert.equal(kept.design.offer.scene,prior.design.offer.scene);
  assert(!JSON.stringify(kept).includes(pitch.line));
 }
 assert.deepEqual(prior,original);
 assert.equal(selectedDecision(prior),prior);
});
