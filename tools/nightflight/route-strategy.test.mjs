import test from 'node:test';
import assert from 'node:assert/strict';
import {focalPoints,arrangements,artBrief,validateStrategyDraft,validateRoutes,bindRoutes,lane,assertNarratives} from './route-strategy.mjs';
import {matchPassage} from './route-research.mjs';
const facts=['market','audience','competitor'].map(subject=>({subject,url:'https://example.com/'+subject}));
const plans=['试用','换购','留存'].map((key,i)=>({
  name:key,focalPoint:focalPoints[i],arrangement:arrangements[i],objective:['trial','switch','repeat'][i],metric:['试用人数','替换原品牌人数','回购人数'][i],
  occasion:key+'人群',tension:key+'难题',choice:key+'做法',proof:key+'依据',tradeoff:key+'取舍',scene:key+'镜头',arc:key+'叙事',action:key+'行动',
  test:key+'问法',market:'1',audience:'2',competitor:'3'
}));
test('三条策略须有独立商业动作、叙事、指标与相应研究来源',()=>{
 assert.doesNotThrow(()=>validateRoutes(plans,facts));
 for (const key of ['objective','choice','action','metric','arc','tension','name']) {
  const rows=structuredClone(plans); rows[2][key]=rows[0][key];
  assert.throws(()=>validateRoutes(rows,facts));
 }
 assert.throws(()=>validateRoutes(plans,[...facts].reverse()));
});
test('选稿可重新排序，融合案沿用母稿的策略，禁止三张来自同一类',()=>{
 const team={decision:{main:'08',backups:['03','04']}};
 assert.deepEqual(bindRoutes(team,plans).map(r=>r.name),['留存','试用','换购']);
 team.decision.backups[1]='01';
 assert.throws(()=>bindRoutes(team,plans));
 assert.deepEqual(['01','03','04','06','07','10'].map(lane),[0,0,1,1,2,2]);
});
test('只有原文真正包含的摘句才可自动入库，数字和百分比不得变动',()=>{
 const full='正文：本次有 2,115 人参与，67.3% 愿意复购。';
 assert.ok(matchPassage(full,'2,115 人参与，67.3%愿意复购'));
 assert.equal(matchPassage(full,'2,115 人参与，6.73%愿意复购'),false);
 assert.equal(matchPassage(full,'67.3%'),false);
});
test('题名不同但验证和场景相同须退回交叉精编',()=>{
 const books=plans.map(x=>({slides:Array.from({length:20},(_,i)=>({title:'题目'+i+x.name,body:x.arc+i}))}));
 assert.doesNotThrow(()=>assertNarratives(books));
 books[2].slides[18].body=books[1].slides[18].body;
 assert.throws(()=>assertNarratives(books));
});

test('验证方法用完整句子，允许超过旧上限，截断内容不入生成缓存，旧稿仍可回读',()=>{
 const rows=plans.map(p=>({...p,test:p.name+'问法。'}));
 const full='从看过画面的路人中等间隔招募符合条件的用户，在相同货架和灯光下独立找货，不提供任何品牌提示。用第一次找对包装的人数，除以参与本次找货并完成任务的全部受访者人数。';
 assert.ok(full.length>76);
 rows[1].test=full;
 assert.doesNotThrow(()=>validateStrategyDraft(rows,facts));
 rows[1].test=full.slice(0,76);
 assert.throws(()=>validateStrategyDraft(rows,facts),/验证方法/);
 assert.doesNotThrow(()=>validateRoutes(rows,facts));
 rows[1].test=full;
 rows[2].choice='试着，';
 assert.throws(()=>validateStrategyDraft(rows,facts),/截断/);
});

test('策略可读但主角或构图重复时退回，不要求历史提案补做分镜',()=>{
 const rows=plans.map(p=>({...p,test:p.name+'问法。'}));
 for (const k of ['arrangement','focalPoint']){
  const copy=structuredClone(rows); copy[1][k]=copy[0][k];
  assert.throws(()=>validateStrategyDraft(copy,facts),/主角和构图/);
  assert.ok(artBrief(rows[0]).includes(rows[0][k]));
  assert.ok(!artBrief(rows[0]).includes(rows[1][k]));
  delete copy[0][k];
  assert.doesNotThrow(()=>validateRoutes(copy,facts));
  assert.equal(artBrief(copy[0]),'');
 }
});

import {createStrategies} from './route-strategy.mjs';
test('三条策略保留同一个成交前目标和各自的验证动作，不能由第二轮改掉共同口径',async()=>{
 const opportunity={measure:'愿意拿起试用品的人次除以经过摊位人次。',goal:'拿起试用品'};
 const project={brief:'拿起试用品',research:{findings:facts,decisionStudy:{study:{opportunity}}}};
 const call=async()=>({parsedOutput:{routes:plans.map(p=>({...p,test:p.name+'问法。'}))}});
 const result=await createStrategies({project,body:'策略',call,onEvent:()=>{}});
 assert.ok(result.strategicRoutes.every((r,i)=>r.commonMeasure===opportunity.measure&&r.metric===plans[i].metric));
 assert.match(result.body,/愿意拿起试用品/);
 const switched=structuredClone(result.strategicRoutes); switched[2].commonMeasure='改用成交人数。';
 assert.throws(()=>validateRoutes(switched,facts,opportunity),/共同/);
});

test('完整新案以一处可见细节承接功能、人的经历与品牌，错案、空泛套用和事后换稿均被拦住',async()=>{
 const brief='借页让异地读者在同一页留下便签。';
 const project={brief,mode:'auto',fullProposal:true,research:{findings:facts}};
 const rows=plans.map((p,i)=>{
   const detail=['两张书签拼成同一个窗洞','两地的折角叠在同一页','旧书页的笔迹逐渐接上'][i];
   return {...p,test:p.name+'问法。',scene:'翻开借来的书，'+detail+'。',
     visualIdea:{detail,discovery:'两个房间看似只隔一张纸。',effect:'从纸上留下的便签认出对方读到哪里。',feeling:'没见到人，翻这一页就像有人等着。',brand:'互借书页呼应借页的名字，换成书店会失去互借的意思。'}};
 });
 const run=async(routes)=>{
   let n=0;
   const call=async(_prompt,_images,schema,task)=>{
     const output={routes};
     task.validateResponse(output);
     assert.ok(schema.properties.routes.items.required.includes('visualIdea'));
     return {parsedOutput:output,threadId:'试读'+(++n),model:'test',inputPacketHash:String(n).repeat(64)};
   };
   return createStrategies({project,body:'原有品类购买理由',call,onEvent:()=>{}});
 };
 for(const change of [r=>delete r.visualIdea,r=>r.visualIdea.detail='隔着一条河',r=>r.visualIdea.brand=r.visualIdea.feeling,
     r=>r.visualIdea.effect='同类唯一的分享功能。',r=>r.visualIdea.discovery='   ']){
   const bad=structuredClone(rows);change(bad[1]);
   await assert.rejects(run(bad),/画面|独家/);
 }
 const saved=await run(rows);
 assert.ok(saved.body.includes('原有品类购买理由'));
 assert.deepEqual(saved.strategicRoutes.map(r=>r.visualIdea),rows.map(r=>r.visualIdea));
 assert.match(artBrief(saved.strategicRoutes[1]),/两地的折角/);
 const {validateHandoff}=await import('./route-strategy.mjs');
 assert.doesNotThrow(()=>validateHandoff(saved,facts));
 const forged=structuredClone(saved);forged.strategicRoutes[1].visualIdea.feeling='误换另一个人。';
 assert.throws(()=>validateHandoff(forged,facts),/同版/);
 assert.throws(()=>validateHandoff({...saved,strategicRoutes:plans},facts),/同版|画面/);
 assert.doesNotThrow(()=>validateHandoff({strategicRoutes:plans},facts));
});
