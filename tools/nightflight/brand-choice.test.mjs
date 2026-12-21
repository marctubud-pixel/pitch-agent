import test from 'node:test';
import assert from 'node:assert/strict';
import {challengeBrand,readBrand,guardClaims,brandSummary} from './brand-choice.mjs';
const options={
 project:{brief:'页声书签可录音，门店有一本书供试听。',research:{findings:[{},{},{scopeCheck:{fit:'direct'}},{scopeCheck:{fit:'alternative'}}]}},
 packet:{groups:{competitor:[{ref:3,source:'听页',evidence:'翻到书页就能听到声音。'},{ref:4,source:'贺卡',evidence:'可写下祝福'}]}},
 study:{choice:'选书人愿意多留一句。',opportunity:{swap:'同类也能播放。'}},
 checks:[1,2,3].map(i=>({id:String(i),input:String(i).repeat(64)}))};
const oppose={ref:3,objection:'写一张卡也能留话，未必想听原声。',parity:'听页翻页能听到声音。',lost:'看重自动播放的人会选听页。',equal:'都能试听时，仍可能选更便宜的。'};
const response={productTest:'遮住品牌，随机换序，以同一段录音比较两款能否按意愿播放。若都能做到就不争这项优势。',equalBet:'声音相近时，顾客可能更相信自己听过的选页故事。',purchase:'两款都能听时，若更想决定声音何时响起，且现场确认能按键播放，才可能选它。',level:'trial',proof:'门店有一本书供试听',reason:'想听音色的送礼者能在买前用这本书先听一次。',withdraw:'去掉声音独家的暗示。',creative:'将页声两个字连在书页扬起处，让拿书人照着试。',gap:'两款都能试听时，实际成交价差是多少。',experiment:'另招已决定买书签的人，固定同价同陈列和试用条件，随机只改变页声演示。',metric:'最终自费购买页声的人数除以各组全部入组人数，含弃购者。',stop:'若只提高试听、未提高实际购买率，放弃演示促成选择的说法。'};
async function run(first=oppose,second=response,over={}){
 const seen=[];
 const res=await challengeBrand({...options,...over,call:async(_a,_b,_c,t)=>{
  seen.push(JSON.parse(t.context));
  const raw=seen.length===1?first:second;
  t.validateResponse(raw);
  return {parsedOutput:raw,threadId:'x'+seen.length,model:'unit',inputPacketHash:String(seen.length+4).repeat(64)};
 }});
 return {seen,res};
}
test('先核对最接近的同品，再让另一次判断保留可以兑现的理由，复核双方原件',async()=>{
 const {seen,res}=await run();
 assert.equal(seen.length,2);
 assert.deepEqual(seen[1].challenge,oppose);
 assert.deepEqual(readBrand(res,options).decision,response);
 assert.ok(brandSummary(res).includes(response.reason));
 for(const key of ['challenge','decision']){
  const changed=structuredClone(res);changed[key][key==='challenge'?'equal':'metric']='改写';
  assert.throws(()=>readBrand(changed,options));
 }
 const dup=structuredClone(res);dup.checks[0].id='1';assert.throws(()=>readBrand(dup,options));
});
test('不能用邻近工具代替同品，不能凭空补功能或将试用当成交',async()=>{
 await assert.rejects(run({...oppose,ref:4}));
 await assert.rejects(run({...oppose,lost:'更愿意选这款是因为'}));
 await assert.rejects(run(oppose,{...response,creative:'翻到书页时正好'}));
 await assert.rejects(run(oppose,{...response,purchase:'大家都会买它。'}));
 await assert.rejects(run(oppose,{...response,productTest:'看完广告问他记不记得。'}));
 await assert.rejects(run(oppose,{...response,experiment:'甲组品牌名放在页面上方，乙组在下方。'}));
 await assert.rejects(run(oppose,{...response,proof:'支持永久录音'}));
 await assert.rejects(run(oppose,{...response,metric:'试用人数除以经过人数。'}));
 await assert.rejects(run(oppose,{...response,level:'won'}));
 await assert.rejects(run(oppose,{...response,reason:'同类唯一能录音，实测购买率提升。'}));
 await assert.rejects(run(oppose,{...response,metric:response.stop}));
 await assert.rejects(run(oppose,{...response,stop:'销售很好就继续。'}));
 assert.throws(()=>guardClaims('买它，这款同类唯一能录音。'));
 assert.doesNotThrow(()=>guardClaims('书页里的朋友说了一句话。'));
});
test('只有跨品类样本时不得推出品牌胜出，允许保留待查的理由',async()=>{
 const over={project:{...options.project,research:{findings:[{},{},{scopeCheck:{fit:'alternative'}},{scopeCheck:{fit:'alternative'}}]}}};
 const {res}=await run(oppose,{...response,level:'open'},over);
 assert.equal(res.decision.level,'open');
 await assert.rejects(run(oppose,response,over));
});
