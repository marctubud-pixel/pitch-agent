import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrainstormEngine} from './brainstorm-engine.mjs';

const brief='折晴口袋伞，折好后能塞进通勤外套口袋。禁止暗示防风等级。';
const input={mode:'free',target:'kv',brief,seed:'让人先看见收纳的轻巧'};
const pool=()=>({benefit:'下雨带得上，雨停了放得下',features:['伞骨折叠','口袋轮廓'],
  conventions:'容易落入雨点和晴天的两半构图',
  candidates:Array.from({length:14},(_,i)=>({title:'收纳'+i,idea:'口袋里的晴天'+i,
    mechanism:'折起伞骨后改变轮廓'+i,parentIds:[],refIds:[]}))});
const selection=()=>({
  shortlist:Array.from({length:10},(_,i)=>({id:'C'+(14-i),reason:'从轮廓读出收纳关系'+i,prompt:'执行入选构图'+i})),
  rejected:Array.from({length:4},(_,i)=>({id:'C'+(i+1),reason:'依赖说明文字'+i})),
});
function setup(edit=()=>{}) {
  const calls=[];
  const engine=createBrainstormEngine({execute:async options=>{
    calls.push(options);
    const result=calls.length===1 ? pool() : selection();
    edit(result,options);
    return result;
  }});
  return {engine,calls};
}

test('十四个构思分开筛选，入选执行稿按筛选次序出图，自由发散不带旧图',async()=>{
  const {engine,calls}=setup();
  const {plan,concepts}=await engine.direct({...input,parents:[{id:'old',title:'此前收藏'}]});
  assert.equal(calls.length,2);
  assert.equal(calls[0].outputSchema.properties.candidates.minItems,14);
  assert.equal(calls[1].outputSchema.properties.shortlist.maxItems,10);
  assert.match(calls[1].prompt,/收纳13/);
  for (const c of calls) {
    assert.equal(c.files.length,0);
    assert.match(c.prompt,/折晴口袋伞/);
    assert.doesNotMatch(c.prompt,/此前收藏/);
  }
  assert.equal(plan.referenceCount,0);
  assert.match(plan.conventions,/推测/);
  assert.equal(plan.shortlist[0].candidate,'C14');
  assert.equal(plan.rejected.length,4);
  assert.equal(concepts.length,10);
  assert.equal(concepts[0].title,'收纳13');
  assert.equal(concepts[0].prompt,'执行入选构图0');
});

test('带入选定图库实图、借鉴边界和母图，短编号恢复到原库和原轮次',async()=>{
  for (const mode of ['mix','extend','deepen']) {
    const parents=mode==='mix'?['a','b']:['a'];
    const {calls,engine}=setup(({candidates})=>candidates?.forEach(c=>{
      c.parentIds=parents.map((_,i)=>'p'+i);
      c.refIds=['g0'];
    }));
    const {concepts,plan}=await engine.direct({...input,mode,target:'packaging',
      parents:parents.map(id=>({id,path:'/priv/'+id})),refs:[{id:'gallery7',take:'借负空间',avoid:'避开原品牌',path:'/priv/gallery'}]});
    for (const c of calls) {
      assert.equal(c.files.at(-1).path,'/priv/gallery');
      assert.match(c.prompt,/借负空间/);
      assert.match(c.prompt,/货架识别/);
      assert.doesNotMatch(c.prompt,/\/priv\/|gallery7/);
    }
    assert.deepEqual(concepts[0].parentIds,parents);
    assert.deepEqual(concepts[0].refIds,['gallery7']);
    assert.equal(plan.referenceCount,1);
  }
});

test('不接受重复、漏选、错误来源和缺失取舍理由，最终十稿仍须覆盖参考',async()=>{
  for (const edit of [
    x=>x.candidates?.pop(),
    x=>{if(x.candidates)x.candidates[1].mechanism=x.candidates[0].mechanism},
    x=>{if(x.candidates)x.candidates[0].parentIds=['p0']},
    x=>{if(x.rejected)x.rejected[1].id='C14'},
    x=>{if(x.rejected)x.rejected[1].id='C33'},
    x=>{if(x.shortlist)x.shortlist[1].reason=' '},
    x=>{if(x.shortlist)x.shortlist[1].prompt=x.shortlist[0].prompt},
  ]) await assert.rejects(setup(edit).engine.direct(input));
  const {engine}=setup(x=>x.candidates?.forEach((c,i)=>c.refIds=[i?'g0':'g1']));
  await assert.rejects(engine.direct({...input,refs:[{id:'A'},{id:'B'}]}),/未覆盖/);
});

test('可明确弃选整轮，缺少选定来源时在第二次请求前阻断',async()=>{
  const blocked=setup((r,{outputSchema})=>{
    if (r.shortlist) {
      assert.equal(outputSchema.properties.shortlist.minItems,0);
      r.shortlist=[]; r.rejected=[];
    }
  });
  await assert.rejects(blocked.engine.direct(input),/暂停出图/);
  const missing=setup(x=>x.candidates?.forEach(c=>c.refIds=['g0']));
  await assert.rejects(missing.engine.direct({...input,refs:[{id:'A'},{id:'B'}]}),/未覆盖/);
  assert.equal(missing.calls.length,1);
});
