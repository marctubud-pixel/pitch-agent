import test from 'node:test';
import assert from 'node:assert/strict';
import {finishTargets,applyFinish,breaksFor,finishReport} from './finish-edits.mjs';
const route={key:'A',slides:[
 {slot:1,title:'一桌好时光',body:'原文保持原样',notes:'封面'},
 {slot:7,title:'我的周末',body:'公园里铺好野餐垫。',notes:'周末'},
 {slot:12,title:'坐在草地上',body:'大家一起看看。',notes:'用户'},
 {slot:19,title:'愿意换吗',body:'约 30 人试用。',notes:'样本'},
 {slot:10,title:'锁定标题',body:'已确认副标',notes:'确认'}]};
const wording=(page,from,to)=>({page,from,to,problem:'语句拗口',change:'改为自然口语',role:'copy',level:'P1',target:'layout',operation:'text',impact:'proposal'});
const line=(page,problem,change)=>({...wording(page,'',''),problem,change,operation:'reflow',role:'craft'});
const suggestions=[line(1,'封面标题断行不自然','按“一桌／好时光”换行'),wording(2,'公园里','在公园里'),line(2,'正文拆开了“野餐垫”','整词放在下一行'),wording(4,'愿意换吗','你会换张垫子吗？')];
test('use one edit per field and combine prose with line suggestions without changing source data',()=>{
 const t=finishTargets(route,suggestions);
 assert.deepEqual(t.map(x=>[x.page,x.field,x.rewrite,x.flow]),[[1,'title',false,true],[2,'body',true,true],[4,'title',true,false]]);
 const {slides,changes}=applyFinish(route,t,[
  {id:1,after:'一桌好时光',lines:['一桌','好时光']},{id:2,after:'在公园里铺好野餐垫。',lines:['在公园里','铺好野餐垫。']},{id:3,after:'你会换张垫子吗？',lines:[]}]);
 assert.equal(slides[0].title,'一桌好时光');assert.equal(changes.length,3);
 assert.deepEqual(slides[0].typeset.title,['一桌','好时光']);assert(!route.slides[0].typeset);
 assert.equal(slides[1].notes,'周末');assert.equal(slides[1].body,'在公园里铺好野餐垫。');
 assert.equal(slides[3].title,'你会换张垫子吗？');assert.equal(changes[1].issues.length,2);
});
test('freeze claims, exact copy, unselected pages, already mandated changes and slogans',()=>{
 const other=[wording(5,'锁定标题','新标题'),wording(1,'一桌好时光','新标题'),wording(2,'找不到','无'),{...suggestions[1],target:'strategy'},{...suggestions[1],impact:'production'},line(3,'图片灰暗','换图')];
 assert.equal(finishTargets(route,other).length,0);
 assert.equal(finishTargets(route,[...suggestions,{...suggestions[1],level:'P0'}]).length,2);
 assert.equal(finishTargets(route,suggestions,{request:'只改第 2 页，其他页不动。',allowed:[{page:2,field:'body'}]}).length,1);
 assert.equal(finishTargets(route,suggestions,{request:'第2页正文改为「公园里铺好野餐垫。」',allowed:[{page:2,field:'body',exact:true}]}).length,0);
 assert.equal(finishTargets(route,suggestions,{request:'主视觉保留。',allowed:[{page:2,field:'body'}]}).length,3);
});
test('layout-only permissions never edit wording, figures or line capacity',()=>{
 const t=finishTargets(route,[suggestions[0],wording(4,'30 人','40 人'),suggestions[1]]);
 for(const after of ['我们都在这里。'.repeat(12),'百分百有效','免费保证满意','注入\n文字','原文。https://example.org','手机；电脑']){
  const {changes}=applyFinish(route,t,[{id:1,after:'换掉文案',lines:['换掉','文案']},{id:2,after:'约 40 人试用。',lines:[]},{id:3,after,lines:[]}]);
  assert.equal(changes.length,0);
 }
 assert.equal(breaksFor('一行到底',['一行','被替换']),undefined);
 assert.equal(breaksFor('一句。',['一句','。']),undefined);
 assert.deepEqual(breaksFor('先喝，再走',['先喝，','再走']),['先喝，','再走']);
});
test('a line edit is not reported as applied until real output follows the requested split',()=>{
 const change={page:1,slot:1,field:'title',prior:'一桌好时光',next:'一桌好时光',lines:['一桌','好时光'],issues:[0]};
 const native=[{text:['品牌','一桌好','时光']}];
 assert.equal(finishReport([change],native)[0].ok,false);
 assert.equal(finishReport([change],[{text:['品牌','一桌','好时光']}])[0].ok,true);
});

import {routeStates,nextRepair} from './full-contract.mjs';
test('a second review with fresh suggestions only reopens the selected book, never a carried book or upstream hold',()=>{
 const ready={director:{ready:true},issues:[]};
 const flow={...ready,issues:[suggestions[0]],finishRequested:[{page:1,field:'title'}]};
 const hold={...flow,director:{ready:false,hold:'确认品牌'}};
 assert.deepEqual(routeStates([ready,flow,hold],2),['ready','revise','hold']);
 assert(nextRepair([ready,flow,hold],2));
 assert.equal(nextRepair([flow],3),false);
 assert.deepEqual(routeStates([flow],3),['ready']);
});

import {acceptPolish,finishScope} from './focus-contract.mjs';
const picks=[{index:1,targets:[{page:2,field:'body'}],mode:'edit'}];
test('a secondary review cannot replace a passed edition after any regression or stale screen read',()=>{
 const p={verified:{result:{covered:'yes',missing:'',rows:[{verdict:'pass'}]}},reading:{result:{judgment:'pass'}},checks:[{ok:true}]};
 const log={director:{ready:true},issues:[]};
 assert.equal(acceptPolish(p,log,true),true);
 assert.equal(acceptPolish({...p,reading:undefined},log,true),false);
 assert.equal(acceptPolish({...p,checks:[{ok:false}]},log,true),false);
 assert.equal(acceptPolish({...p,verified:{result:{covered:'no',rows:[]}}},log,true),false);
 assert.equal(acceptPolish(p,{...log,issues:[{level:'P0'}]},true),false);
 assert.equal(acceptPolish(p,{...log,director:{ready:false}},true),false);
 assert(finishScope('第2页正文改为「不要替我润色。」',picks).allowed[0].exact);
});

test('last discretionary pass is restricted to previously touched fields and rejects return to old copy',()=>{
 const options={followUp:[{page:2,field:'body',prior:'原有句子。'}]};
 const targets=finishTargets(route,suggestions,options);
 assert.deepEqual(targets.map(x=>x.page),[2]);
 assert.equal(applyFinish(route,targets,[{id:1,after:'原有句子。',lines:[]}]).changes.length,0);
});


test('do not publish sentences cut at a model limit, incomplete quotes, abrupt commas, numbers or reversed old phrasing',()=>{
 const t=finishTargets(route,[suggestions[1]]);
 const apply=s=>applyFinish(route,t,[{id:1,after:s,lines:[]}]).changes;
 for(const text of ['你听“这段很好','「今天出门”','放好餐垫，','先收好（野餐垫','朋友放下杯子。我问“开饭吗？','甲'.repeat(52)]){
  assert.equal(apply(text).length,0,text)
 }
 assert.equal(apply('一起听听。“你听见了吗？”').length,1);
});
import {finishEdition} from './finish-edits.mjs';
import {invalidOutput} from './call-checkpoints.mjs';
test('an exhausted optional edit never stops a book, but cancellation and infrastructure errors propagate',async()=>{
 const events=[],controller=new AbortController();
 const job={onEvent:e=>events.push(e),signal:controller.signal,project:{brief:'简报'}};
 const run=e=>finishEdition(job,route,suggestions,{round:2},async()=>{throw e});
 const bad=invalidOutput('第 1 项断句。');
 assert.equal(await run(bad),undefined);
 assert.match(events.at(-1),/保留原文/u);
 await assert.rejects(run(Error('缺少记录')),/缺少记录/u);
 controller.abort();await assert.rejects(run(bad),{code:'INVALID_STAGE_OUTPUT'});
});
