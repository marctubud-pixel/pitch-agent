import assert from 'node:assert/strict';
import test from 'node:test';
import {cameraRepairs} from './full-contract.mjs';
import {finishTargets} from './finish-edits.mjs';
const route={key:'C',slides:[{slot:3,title:'看细节',body:'再看山茶绿色的瓶身。'},{slot:7,title:'递过去',body:'对方伸手来接。'},{slot:12,title:'海报',body:'看整幅'}]};
const shot={page:2,slot:7,role:'craft',level:'P1',ground:{kind:'画面'},target:'layout',operation:'note',impact:'proposal',problem:'照片中看不见交接的瞬间',change:'补拍对方伸手接瓶，递瓶人刚刚松手的画面'};
const line={...shot,page:1,slot:3,impact:'production',operation:'reflow',problem:'正文的「山茶绿色」拆成两行',change:'在「再看」后换行'};
const log={issues:[line,shot],slots:[3,7,12],plan:{origin:{camera:{frames:{3:{},7:{}}}}},director:{ready:true,retakes:[],advice:[]}};
test('a concrete delivery shot and a split word reach different repair teams without elevating severity',()=>{
 assert.deepEqual(cameraRepairs(log,2).map(o=>o.slot),[7]);
 assert.deepEqual(cameraRepairs(log),[]); // earlier protocols
 assert.deepEqual(finishTargets(route,log.issues).map(t=>[t.page,t.field,t.rewrite]),[[1,'body',false]]);
 assert.equal(shot.level,'P1');
});
import {suggestedShots,nextRepair,routeStates} from './full-contract.mjs';
test('only actionable first-time advice triggers another independent review',()=>{
 const director={...log.director,advice:[{slot:7,why:'交接动作不清晰',change:'重拍递给朋友的动作'}]};
 const extra={...log,director,advisory:2};
 assert.equal(suggestedShots(extra).length,1);
 assert.deepEqual(suggestedShots(extra,[],'保留主视觉。内页图片不变。'),[]);
 assert.deepEqual(suggestedShots(extra,[{slot:7}]),[]);
 assert.deepEqual(suggestedShots({...extra,director:{...director,hold:'需决定策略'}}),[]);
 assert.deepEqual(suggestedShots({...log,issues:[{...shot,slot:12,page:3}]}),[]);
 assert.deepEqual(suggestedShots({...log,issues:[{...shot,change:'整体有些暗'}]}),[]);
 assert.deepEqual(routeStates([extra],2),['revise']);
 assert.equal(nextRepair([extra],3),false);
});
import {applyEdits,checkScope} from './focus-contract.mjs';
test('a reviewer may move line boundaries but cannot change a glyph, or edits on a locked page',()=>{
 const request='第1页正文仅调断行，保留原文。';
 const plan=[{index:1,mode:'edit',targets:[{page:1,field:'body'}]}];
 const run=value=>applyEdits(route,request,plan,[{index:1,page:1,field:'body',value}]);
 const after=run('再看\n山茶绿色的瓶身。');
 assert.deepEqual(after.slides[0].typeset.body,['再看','山茶绿色的瓶身。']);
 assert.equal(after.slides[0].body,route.slides[0].body);
 assert.throws(()=>run('请看\n山茶绿色的瓶身。'));
 assert.throws(()=>run('换掉原文。'));
 assert.throws(()=>run('再看山茶绿色的瓶身\n。'));
 assert.throws(()=>checkScope(route,after,[],['a','b','c'],['d','b','c']));
});
import {reviewTasks} from './review-tasks.mjs';
import {parts} from './focus-contract.mjs';
test('turn the current review into page-addressed feedback only when requested, with no override for other instructions',()=>{
 const text='自动修复终审的全部优化建议，该重新生图的就重新生图，主视觉保留。';
 const expanded=reviewTasks(text,route,log);
 assert.equal(parts(expanded).length,2);
 assert.match(parts(expanded)[0],/第 1 页正文仅调断行/);
 assert.match(parts(expanded)[1],/第 2 页重拍照片/);
 for(const line of ['主视觉保留','只改第1页','不要自动修复终审的全部优化建议。',text+'第3页再换主张。'])assert.equal(reviewTasks(line,route,log),undefined);
});
import {reflowOf} from './focus-contract.mjs';
test('exact break instructions partition original glyphs. No language model transcription is needed',()=>{
 const s={body:'下午带一束花。请把它带给她，晚点去看电影。'};
 const value={page:2,field:'body',index:1,value:'按要求断行'};
 assert.deepEqual(reflowOf(s,value,'正文仅调断行。在“请把它”前另起一段。').lines,['下午带一束花。','请把它带给她，','晚点去看电影。']);
 assert.deepEqual(reflowOf(s,value,'正文仅调断行。首行排“下午带一束花。”，次行排“请把它带给她，”。').lines,['下午带一束花。','请把它带给她，','晚点去看电影。']);
 assert.throws(()=>reflowOf(s,value,'正文仅调断行。在“无此文案”后换行。'));
});
import {finishEdition} from './finish-edits.mjs';
import {automaticShots} from './review-tasks.mjs';
test('a photo-only recommendation initiates a focused correction, never on a page outside authorization',async()=>{
 const standalone={...log,issues:[shot]};
 const orders=automaticShots(standalone,'请深化洞察。主视觉保留。',[]);
 assert.equal(orders.length,1);
 for(const r of ['只改第 1 页','图片全部不动','保留原图','第 3 页讲稿要改。','不要重拍照片','其他不变']){
  assert.deepEqual(automaticShots(standalone,r,[]),[],r);
 }
 assert.deepEqual(automaticShots(standalone,'重拍后核实', [{targets:[{field:'photo'}]}]),[]);
 let called=false;
 const result=await finishEdition({onEvent:()=>{},project:{brief:'交接动作'}},route,[shot],{round:3,orders},async(_,key,prompt,images,schema,check)=>{
   called=true;
   assert.throws(()=>check({edits:[],photos:[{slot:12,prompt:'重拍海报'}]}));
   return {result:check({edits:[],photos:[{slot:7,prompt:'朋友伸手接杯，原来拿杯的人尚未完全松手。'}]}),trace:{}};
 });
 assert(called);
 assert.deepEqual(result.changes,[]);
 assert.deepEqual(result.orders,orders);
});
import {photoProof} from './review-tasks.mjs';
import {digestOf} from './focus-contract.mjs';
test('a suggestion reshoot must match the ordered photo, its pixel verdict and the embedded slide',()=>{
 const orders=suggestedShots(log),k=7,plan={...log.plan,origin:{...log.plan.origin,images:['origin']}};
 const before={...route,plan},photo={slot:k,sha256:'new',name:'photo.png',round:2};
 const after={...before,photographs:[photo]};
 const result={view7:{seen:'双方在交接',repair:''}};
 const trace={sha256:digestOf(result),inputs:['origin','new'],calls:[{requestId:'check'}]};
 const shot={...photo,original:'origin',calls:[{requestId:'paint'}]};
 const pass={orders,result:{photos:[{slot:k,prompt:'接过花瓶'}]},photography:{reads:[{trace,changed:[k],images:[shot],result}],shots:[shot],embedded:[{slot:k,page:2,digest:'new'}]}};
 assert(photoProof(pass,before,after));
 assert(!photoProof(pass,before,{...after,photographs:[{...photo,sha256:'other'}]}));
 assert(!photoProof({...pass,orders:[]},before,after));
 assert(!photoProof(pass,before,{...after,photographs:[photo,{slot:3,sha256:'extra'}]}));
 pass.photography.embedded[0].page=1;
 assert(!photoProof(pass,before,after));
});
import {completeChecks} from './focus-contract.mjs';
test('a reflow cleared for delivery must have the exact lines read back from the exported file',()=>{
 const request='第1页正文仅调断行，在“再看”后换行。',targets=[{index:1,page:1,field:'body'}];
 const plan=[{index:1,mode:'edit',targets:[{page:1,field:'body'}]}];
 const edits=[{...targets[0],value:'按要求断行'}],book=applyEdits(route,request,plan,edits);
 const trace=(requestId,data)=>({calls:[{requestId,model:'test',inputPacketHash:'h'}],sha256:digestOf(data)});
 const pair=['e'.repeat(64),'e'.repeat(64)];
 const reply={rows:[{index:1,evidence:'已分行',verdict:'pass'}],covered:'yes',missing:''};
 const verification=trace('check',reply);
 const lineChecks=[{...reflowOf(book.slides[0],edits[0],request),written:true,reflow:true,ok:true}];
 const attempt={edits,targets,write:trace('edit',{edits}),check:verification,reply,...reply,lineChecks};
 const proof={protocol:2,covered:true,request,screenPages:[],scope:trace('plan',{plan}),plan,attempts:[attempt],
   log:{director:{round:2}},book,verification,items:[{...reply.rows[0],targets:plan[0].targets}],changed:[1],
   integrity:{others:['A','B'].map(key=>({key,pptx:pair,previews:pair})),originalKV:pair,artDirection:pair,pageOrder:pair,
     unchangedPreviews:pair,unchangedNative:pair,embeddedPictures:pair,unchangedPages:[2,3],changedNotes:[]}};
 assert.equal(completeChecks(proof),true);
 for(const bad of [[],[{...lineChecks[0],reflow:false}],[{...lineChecks[0],lines:['再看山茶','绿色的瓶身。']}]]){
   assert.equal(completeChecks({...proof,attempts:[{...attempt,lineChecks:bad}]}),false);
 }
});
test('the automatic pass also respects the reviewer’s exact break, even without a separate revision request',async()=>{
 const route2={...route,slides:route.slides.map(s=>({...s,notes:'用一束花讲清交接。'}))};
 const after=route2.slides[0].body;
 const result=await finishEdition({onEvent:()=>{},project:{brief:'颜色'}},route2,[line],{round:2},async(_,key,prompt,images,schema,check)=>{
   const send=lines=>check({edits:[{id:1,after,lines}]});
   assert.throws(()=>send(['再看山茶','绿色的瓶身。']));
   assert.match(prompt,/requestedLines/);
   return {result:send(['再看','山茶绿色的瓶身。']),trace:{}};
 });
 assert.deepEqual(result.changes[0].lines,['再看','山茶绿色的瓶身。']);
});
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {ownGeneratedImage} from './codex-runner.mjs';
import * as photography from './full-photos.mjs';
test('only the matching completed native turn with a reported throttle and no image is eligible for backoff',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'nightflight-throttle-'));
 t.after(()=>rm(dir,{force:true,recursive:true}));
 const threadId=randomUUID(),paths={stdout:join(dir,'events'),stderr:join(dir,'errors')};
 await writeFile(paths.stderr,'');
 const run=async(text,id=threadId)=>{
  await writeFile(paths.stdout,[{type:'thread.started',thread_id:id},
   {type:'item.completed',item:{type:'agent_message',text}},{type:'turn.completed'}].map(e=>JSON.stringify(e)).join('\n'));
  try{await ownGeneratedImage({threadId,paths},dir);assert.fail('no image in this fixture')}catch(e){return e.code}
 };
 const report='原生图片生成工具因限流（429）未能出图。已按要求仅调用一次，未重试。';
 assert.equal(await run(report),'NATIVE_IMAGE_THROTTLED');
 assert.notEqual(await run(report,randomUUID()),'NATIVE_IMAGE_THROTTLED');
 for(const feedback of ['确认已生成，之前有过 429。','生成工具未返回有效文件。','对话用量已达上限，限流未能生成图片。','图片生成被限流，未能出图，需等待30分钟。']){
   assert.notEqual(await run(feedback),'NATIVE_IMAGE_THROTTLED');
 }
});
test('a failed photo waits, retries unchanged, and binds only the successful receipt to the new image',async()=>{
 const signal=new AbortController().signal,prior={step:'scene',signal,files:[],prompt:'one frame',receipts:[]};
 const output=[],events=[],delays=[];
 const run=async options=>{
   output.push(options.prompt);
   const threadId='thread-'+output.length;options.receipts.push({requestId:threadId});
   if(output.length<2)throw Object.assign(Error('busy'),{code:'NATIVE_IMAGE_THROTTLED',threadId});
   return Buffer.from('done');
 };
 const result=await photography.executeInteriorPhoto(run,prior,s=>events.push(s),async ms=>delays.push(ms));
 assert.equal(String(result),'done');assert.deepEqual(delays,[120000]);assert.deepEqual(output,['one frame','one frame']);
 assert.deepEqual(prior.receipts,[{requestId:'thread-2'}]);assert.equal(events.length,1);
 let hits=0;
 await assert.rejects(photography.executeInteriorPhoto(async()=>{hits++;throw Error('no output')},{signal,receipts:[]}),/no output/);
 assert.equal(hits,1);
});
test('same project shoots two at most, stops on pause, and cannot loop on repeated rejection',async()=>{
 const ac=new AbortController(),signal=ac.signal;
 let active=0,maximum=0;
 const ping=async()=>{active++;maximum=Math.max(active,maximum);await new Promise(resolve=>setImmediate(resolve));active--};
 await Promise.all(Array.from({length:5},()=>photography.executeInteriorPhoto(ping,{signal,receipts:[]})));
 assert.equal(maximum,2);
 let runs=0;
 const busy=async({receipts})=>{runs++;receipts.push({requestId:'r'});throw Object.assign(Error('limited'),{code:'NATIVE_IMAGE_THROTTLED',threadId:'r'})};
 const call=wait=>photography.executeInteriorPhoto(busy,{signal,receipts:[]},null,wait);
 await assert.rejects(call(async()=>{}),/limited/); assert.equal(runs,3);
 await assert.rejects(call(async()=>ac.abort()),{name:'AbortError'});assert.equal(runs,4);
});
import * as closing from './finish-edits.mjs';
test('a successful native readback is not a veto on later advice for the same page',()=>{
 const ok={page:1,slot:3,field:'body',prior:'换一种表达。',next:route.slides[0].body,written:true,ok:true,reflow:true};
 const todo=closing.remainingTargets(route,{issues:[line],finishReport:[ok]},[]);
 assert.equal(todo.length,1); assert.equal(todo[0].field,'body');assert.equal(todo[0].avoid,ok.prior);
 assert.equal(closing.remainingTargets(route,{issues:[],finishReport:[ok]},[]).length,0);
 assert.equal(closing.remainingTargets(route,{issues:[line,{...line,level:'P0'}],finishReport:[ok]},[]).length,0);
});
test('a source clarification is limited to a directly cited sentence and a literal phrase in the same saved source',()=>{
 const note={source:'花房',url:'https://example.test/flowers',conclusion:'品牌建议放在通风阴凉的地方。'};
 const book={slides:[{slot:6,source:'花房',title:'花房建议',body:'鲜花可放在室内。我们关心的是路上。',notes:'按原说明。　资料来源　花房　'+note.url+'　用途有限。'}]};
 const item={...line,slot:6,operation:'text',role:'copy',impact:'proposal',ground:{kind:'事实'},quote:note.conclusion,
  from:'鲜花可放在室内。',problem:'“室内”比原文的“通风阴凉的地方”宽。',change:'沿用原文中的位置。'};
 const run=(findings,i=item)=>finishTargets(book,[i],{findings});
 for(const bad of [[],[{...note,url:note.url+'-other'}],[{...note,conclusion:'无关说明'}]])assert.equal(run(bad).length,0);
 assert.equal(run([note],{...item,quote:''}).length,0);
 const t=run([note]);
 assert.equal(t.length,1);
 const apply=after=>closing.applyFinish(book,t,[{id:1,after,lines:[]}]).changes.length;
 assert.equal(apply('鲜花可放在通风阴凉的地方。我们关心的是路上。'),1);
 assert.equal(apply('鲜花可放在通风阴凉的地方。请立即购买。'),0);
 assert.equal(apply('鲜花可放在通风的地方。我们关心的是路上。'),0);
});
test('a verified earlier review can be replayed once, and only for matching routes with outstanding advice',()=>{
 const saved={...log,pptx:'book',director:{...log.director,round:2}};
 const previous={refined:true,blocked:false,round:2,protocol:3,next:false,logs:[saved,{...saved,issues:[]},{...saved,issues:[]}]};
 const routes=[route,route,route].map((v,i)=>({...v,key:'ABC'[i],pptx:'book'}));
 const run=patch=>closing.revisitRoutes({...previous,...patch},routes,[]);
 assert.deepEqual(run({}),['A']);
 for(const patch of [{protocol:2},{blocked:true},{round:3},{next:true},{logs:[{...saved,director:{ready:false}}]}])assert.deepEqual(run(patch),[]);
});
test('a repeated request to shorten a clause must shorten the named clause and retain the rest',async()=>{
 const from='桌上的花已经完全展开了。', to='桌上的花已开。', prior='推开门。'+from;
 const b={key:'A',slides:[{slot:7,title:'春天',body:prior,notes:'花房'}]};
 const task={...line,role:'copy',page:1,slot:7,impact:'proposal',operation:'text',from,to,problem:'后半句偏长',change:'缩短句尾。'};
 const opts={round:3,priorWrites:[{page:1,field:'body',prior:'旧稿。',next:prior}]};
 const receipt=await finishEdition({project:{brief:'春天'},onEvent:()=>{}},b,[task],opts,async(j,k,p,imgs,s,check)=>{
   const change=after=>check({edits:[{id:1,after,lines:[]}]});
   assert.throws(()=>change('开门。'+from));
   assert.throws(()=>change('推开门。路边有一枝花。'));
   return {result:change('推开门。'+to)};
 });
 assert.equal(receipt.changes[0].next,'推开门。'+to);
});
