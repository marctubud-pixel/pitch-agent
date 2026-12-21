import test from 'node:test';
import assert from 'node:assert/strict';
import {parts, constrain, applyEdits, checkScope, checkAnswers, digestOf, focusDelivery} from './focus-contract.mjs';

const first='第 2 页标题原样改为「听见海风」。';
const next='第七页正文去掉重复出处。';
const message='只改 C，原图不动。① '+first+'② '+next;
const book={key:'C',kv:'海风.png',slides:Array.from({length:9},(_,i)=>({slot:11+i,title:'原来'+i,body:'看海',notes:'一起去　资料来源　网址',preview:String(i+1)}))};
const edits=[{index:1,page:2,field:'title',value:'听见海风'},{index:2,page:7,field:'body',value:'看潮水'}];
const plan=edits.map(({index,page,field})=>({index,mode:'edit',why:'去重复',targets:[{page,field}]}));
test('编号前的全局约束保留在整段，逐条对号。实页不等于底稿章节',()=>{
 assert.deepEqual(parts(message),[first,next]);
 assert.deepEqual(parts('1. P2 简短。\n2. 第7页改标题。'),['P2 简短。','第7页改标题。']);
 assert.deepEqual(parts('开场短一些。'),['开场短一些。']);
 assert.deepEqual(constrain(book,message,plan),plan);
 for(const bad of [[plan[0]],plan.toReversed(),[{...plan[0],targets:[{page:1,field:'title'}]},plan[1]],
   [plan[0],{...plan[1],targets:[{page:3,field:'body'}]}]])assert.throws(()=>constrain(book,message,bad));
});
test('仅写可变字段，指定文案逐字保留，备注不能覆盖原始引文',()=>{
 const copy=applyEdits(book,message,plan,edits);
 assert.equal(copy.slides[1].title,'听见海风');
 assert.equal(book.slides[1].title,'原来1');
 for(const bad of [edits.slice(1),[...edits,edits[1]],[{...edits[0],value:'看见海风'},edits[1]],[edits[0],{...edits[1],field:'source'}]])
   assert.throws(()=>applyEdits(book,message,plan,bad));
 const notes=[{index:1,mode:'edit',why:'同步',targets:[{page:7,field:'notes'}]}];
 const r=applyEdits(book,'第7页讲稿修改',notes,[{page:7,index:1,field:'notes',value:'去海边'}]);
 assert.equal(r.slides[6].notes,'去海边　资料来源　网址');
});
test('范围外的备注、顺序、画面变化一律拦下，漏项不能签收',()=>{
 const after=applyEdits(book,message,plan,edits), before=book.slides.map(x=>x.preview);
 const pics=before.map(x=>['2','7'].includes(x)?'改'+x:x);
 assert.deepEqual(checkScope(book,after,plan,before,pics),[2,7]);
 for(const prop of ['slot','notes','body','source']){
   const bad=structuredClone(after);bad.slides[1][prop]='未经允许';
   assert.throws(()=>checkScope(book,bad,plan,before,pics));
 }
 assert.throws(()=>checkScope(book,after,plan,before,pics.with(3,'换图')));
 const rows=[{index:1,verdict:'pass',evidence:'标题吻合'},{index:2,verdict:'pass',evidence:'没有重复'}];
 assert.throws(()=>checkAnswers(plan,rows.slice(0,1)));
 assert.throws(()=>checkAnswers(plan,rows.toReversed()));
 assert.deepEqual(checkAnswers(plan,rows),rows);
});
test('操作签名覆盖原件、意见和逐条凭据。不能把原版结论当作新版本验收',()=>{
 assert.notEqual(digestOf({key:'A',message}),digestOf({key:'B',message}));
 assert.equal(focusDelivery({focus:{state:'review',key:'A'},artifacts:[]},()=>null).cleared,false);
});

test('同一行多个编号，明确指定的另一案和只改某个字段都不可越界',()=>{
 assert.deepEqual(parts('1. 第2页缩短正文。 2. 第七页换配图。'),['第2页缩短正文。','第七页换配图。']);
 assert.throws(()=>constrain(book,'我选 A 案，只改第2页标题。',[plan[0]]));
 assert.throws(()=>constrain(book,'第2页只改正文，标题不动。',[plan[0]]));
 assert.throws(()=>constrain(book,'第2页正文缩短，标题不动。',[plan[0]]));
 assert.throws(()=>constrain(book,'第2页只改标题，图片不改。',[{...plan[0],targets:[{page:2,field:'photo'}]}]));
 assert.throws(()=>constrain(book,'第2页重拍配图。',[{...plan[0],targets:[{page:2,field:'photo'}]}]));
 assert.throws(()=>constrain(book,'第2页只改标题。',[{...plan[0],targets:[{page:2,field:'__proto__'}]}]));
});
test('精确指定引号文案时不可只改别的字段来代替',()=>{
 const targets=[{page:2,field:'body'}];
 assert.throws(()=>constrain(book,first,[{...plan[0],targets}]));
 assert.throws(()=>applyEdits(book,'第2页标题改成“原话。”',[plan[0]],[{...edits[0],value:'原话'}]));
});


import {completeChecks} from './focus-contract.mjs';
test('验收必须覆盖两本原件、未改页、完整修改记录，且三次独立调用不能相互冒用',()=>{
 const trace=(requestId,sha256)=>({calls:[{requestId,model:'reviewer',inputPacketHash:'1'.repeat(64)}],sha256});
 const hash=digestOf(book),pair=[hash,hash],rows=plan.map(({index})=>({index,evidence:'导出内容相符',verdict:'pass'}));
 const reply={rows,covered:'yes',missing:''},verification=trace('check',digestOf(reply));
 const proof={covered:true,attempts:[{write:trace('edit',hash),check:verification,reply,...reply}],scope:trace('plan',digestOf({plan})),verification,plan,
    items:rows.map((r,i)=>({...r,targets:plan[i].targets})),changed:[2,7],book,integrity:{others:['A','B'].map(key=>({key,pptx:pair,previews:pair})),
    originalKV:pair,artDirection:pair,pageOrder:pair,unchangedPreviews:pair,unchangedNative:pair,embeddedPictures:pair,unchangedPages:[1,3,4,5,6,8,9],changedNotes:[]}};
 assert.equal(completeChecks(proof),true);
 assert.equal(completeChecks({...proof,protocol:2,request:message,screenPages:[],log:{director:{round:3}}}),false,'跳过首轮审读凭据不可通过');
 for(const spoil of [p=>p.integrity.others.pop(),p=>p.integrity.unchangedPreviews=[hash,''],p=>p.integrity.unchangedPages.pop(),
   p=>p.integrity.changedNotes.push(3),p=>p.items[0].evidence='替换',p=>p.upstream='原海报待核',p=>p.changed.push(6),
   p=>p.scope.calls[0].requestId='check',p=>p.covered=false,p=>p.attempts[0].reply.missing='漏项']){
    const bad=structuredClone(proof);spoil(bad);assert.equal(completeChecks(bad),false,String(spoil));
 }
});

test('一段口述给两页不同的逐字标题，不能把第一句套到第二页',()=>{
 const request='我选 C，第2页标题改为「春天」，第7页标题改为「秋天」。';
 const instructions=parts(request);
 assert.equal(instructions.length,2);
 const steps=[plan[0],{...plan[1],targets:[{page:7,field:'title'}]}];
 const targets=constrain(book,request,steps);
 const changes=[{...edits[0],value:'春天'},{...edits[1],field:'title',value:'秋天'}];
 assert.equal(applyEdits(book,request,targets,changes).slides[6].title,'秋天');
 assert.throws(()=>applyEdits(book,request,targets,[changes[0],{...changes[1],value:'春天'}]));
 assert.equal(parts('第2、3、7页的标题都短一点。').length,1);
 assert.equal(parts('第 2 页正文改为「请继续翻，第 3 页有答案。」').length,1);
 assert.equal(parts('第2页的标题和第7页的标题互换。').length,1);
});
test('标题里提到其他页也不能取得另一页的编辑权',()=>{
 const request='第 2 页标题改为「翻到第 7 页」。';
 assert.throws(()=>constrain(book,request,[{...plan[0],targets:[{page:7,field:'title'}]}]));
});

test('明确只提供标题时不能顺带改正文或讲稿，编号开头的引文保留',()=>{
 const extra={...plan[0],targets:[...plan[0].targets,{page:2,field:'body'}]};
 assert.throws(()=>constrain(book,first,[extra]));
 assert.deepEqual(parts('①「翻到第七页」用作标题。② 保留原图。'),['「翻到第七页」用作标题。','保留原图。']);
 assert.throws(()=>applyEdits(book,'第2页标题改成：「春天」',[plan[0]],[edits[0]]));
});

import {repairTargets} from './focus-contract.mjs';
const must={level:'P0',target:'layout',operation:'text',page:7,slot:17,targets:['body'],ground:{kind:'事实',quote:'单手带走'},problem:'超出简报便携条件'};
test('整本终审发现未证实的承诺，只退回已授权且确实命中的正文',()=>{
 const draft=applyEdits(book,message,plan,[edits[0],{...edits[1],value:'合起来就能单手带走'}]);
 const log={issues:[must,{...must,level:'P1',page:2}],director:{ready:true}};
 const fix=issues=>repairTargets(draft,message,plan,{...log,issues});
 assert.deepEqual(fix(log.issues),[{index:2,page:7,field:'body'}]);
 for(const other of [{operation:'hold'},{target:'strategy'},{targets:['art']},{targets:['notes']},{slot:13},{targets:[]},{ground:{kind:'事实',quote:'不存在'}}])
   assert.deepEqual(fix([must,{...must,...other}]),[]);
 assert.deepEqual(repairTargets(draft,message,plan,{...log,director:{hold:'需重新核对'}}),[]);
 assert.deepEqual(repairTargets(draft,message,plan,{...log,issues:[{...must,page:2,slot:12,targets:['title'],ground:{quote:'海风'}}]}),[]);
});

import {insightPages} from './focus-contract.mjs';
import {visibleReading,screenPacket} from './screen-insight.mjs';
test('购买理由只采信可见正文原话，不给盲读传讲稿、原简报或改法',()=>{
 const s=[{page:2,body:'客人来时，只有一张小桌。',notes:'展开可以围坐。',slot:7},{page:5,body:'拉开桌板，朋友也能一起坐下吃饭。',slot:8}];
 const packet=screenPacket(s);
 assert.deepEqual(packet,[{page:2,body:s[0].body},{page:5,body:s[1].body}]);
 const turn={page:2,quote:'只有一张小桌'},gain={page:5,quote:'朋友也能一起坐下吃饭'};
 const result={turn,gain,judgment:'pass',gap:'',meaning:'朋友可以围坐吃饭。'};
 assert.equal(visibleReading(packet,result).judgment,'pass');
 for(const change of [{turn:{page:2,quote:'展开可以围坐'}},{gain:{...gain,page:2}},{gain:{...gain,quote:''}},{gap:'无法判断利益'}])
  assert.throws(()=>visibleReading(packet,{...result,...change}));
 assert.deepEqual(insightPages(book,message,plan),[]);
 assert.deepEqual(insightPages(book,'① 原样保留标题。② 讲清用户为什么会买，体验有什么不同？',plan),[7]);
 assert.deepEqual(insightPages(book,'① 用户利益只在备注写。② 正文改成「甲」',plan),[]);
});

import {runRevisionPasses} from './focused-revision.mjs';
test('逐条通过后终审退回，定点改写后必须再次导出、逐条验收和整本复验',async()=>{
 const calls=[],rows=plan.map(o=>({index:o.index,verdict:'pass',evidence:'已核'}));
 const trial=async(threshold,conflict=false)=>{
   const proof={attempts:[]},seen=[];
   const final=await runRevisionPasses({book,request:message,plan,proof,work:edits.map(({value,...key})=>key),original:{sha256:'base'},
    edit:async(work,retry,prior)=>{
      calls.push(work.map(x=>x.field).join(','));
      if(retry)assert.equal(retry.issues[0].page,7);
      return {result:[...prior,...edits.filter(e=>work.some(t=>t.page===e.page)).map(e=>e.page===7?{...e,value:seen.length>=threshold?'两只一起收起。':'单手带走'+seen.length}:e)]};
    },
    render:async changes=>{
      const current=applyEdits(book,message,plan,changes);
      calls.push('导出并验收');seen.push(current.slides[6].body);
      return {book:current,verified:{result:{rows,missing:'',covered:'yes'}}};
    },
    review:async(trial,previous,turn)=>{
      calls.push('终审');assert.equal(previous.sha256,seen.length===1?'base':String(seen.length-1));
      return {log:{sha256:String(seen.length),director:{ready:true,round:turn},issues:seen.length>threshold?[]:[conflict?{...must,target:'strategy'}:must]}};
    }});
   return {proof,seen,final};
 };
 const a=await trial(1);
 assert.deepEqual(calls,['title,body','导出并验收','终审','body','导出并验收','终审']);
 assert.equal(a.proof.attempts.length,2);
 assert.equal(a.proof.attempts[0].audit.issues[0].level,'P0');
 assert.equal(a.final.review.log.issues.length,0);
 assert.equal(a.final.trial.book.slides[6].body,'两只一起收起。');
 assert.equal((await trial(5)).seen.length,3);
 assert.equal((await trial(3,true)).seen.length,1);
});

import {readOpening} from './screen-insight.mjs';
test('自动成稿在实际页序找洞察和策略，读不出利益只补正文，保留来源与其他页',async()=>{
 const b={key:'A',plan:{slots:[1,7,3,8]},slides:[{body:'甲'},{body:'为什么值得买？',notes:'留在讲稿'}, {body:'居中'}, {body:'用这个。'}]};
 const before=structuredClone(b);
 const steps=[];
 const ask=async(id,prompt,images,schema,validate)=>{
   steps.push(id);
   const answer=steps.length===1?{judgment:'fail',meaning:'',turn:{page:0,quote:''},gain:{page:0,quote:''},gap:'缺少顾客的理由'}:
     steps.length===2?{turn:'平时两个人吃饭，朋友来了要分桌。',gain:'桌板一拉，大家能围在一起吃饭。'}:
        {judgment:'pass',meaning:'小桌装下聚餐',turn:{page:2,quote:'朋友来了要分桌'},gain:{page:4,quote:'围在一起吃饭'},gap:''};
   if(steps.length!==2)assert(!prompt.includes('留在讲稿'));
   validate(answer);return answer;
 };
 await readOpening(b,b.plan.slots,{},ask,()=>{});
 assert.equal(steps.length,3);assert.equal(b.slides[1].body,'平时两个人吃饭，朋友来了要分桌。');
 assert.equal(b.slides[3].body,'桌板一拉，大家能围在一起吃饭。');
 assert.equal(b.slides[1].notes,before.slides[1].notes);assert.deepEqual(b.slides[2],before.slides[2]);
});

import {verifyDelta} from './focused-revision.mjs';
test('同一条意见跨多页时可保留已写好的部分，终审问题和各条未通过意见必须有真实变化',()=>{
 const e=[{page:1,field:'body',index:1,value:'场景已交代'},{page:2,field:'body',index:1,value:'原因呢？'}];
 const revised=[e[0],{...e[1],value:'忙时也能腾出手来'}];
 const retry={kind:'feedback',last:e};
 assert.doesNotThrow(()=>verifyDelta(e,revised,retry));
 assert.throws(()=>verifyDelta(e,e,retry));
 assert.throws(()=>verifyDelta(e,revised,{...retry,kind:'final'}));
 assert.throws(()=>verifyDelta(e,[e[0],{...revised[1],page:4}],retry));
 assert.throws(()=>verifyDelta(edits,[edits[0],{...edits[1],value:'只改另一条'}],{...retry,last:edits}));
});

import {readProjected} from './screen-insight.mjs';
test('只动讲稿也按实际新版本另取正文审读凭据，中断续跑同一版复用原调用',async()=>{
 const same=[{page:2,body:'朋友来了摆不下。'},{page:6,body:'抽出桌板，大家坐在一起。'}];
 const keys=[];
 const read=async(_job,id,prompt,images,schema,validate)=>{
   keys.push(id);
   assert.deepEqual(images,[]);assert(!prompt.includes('编辑意见'));
   return validate({judgment:'pass',turn:{page:2,quote:'朋友来了摆不下'},gain:{page:6,quote:'大家坐在一起'},gap:'',meaning:'拉开桌板就能一起吃饭。'});
 };
 for(const n of [1,2,3,3])await readProjected(read,{},same,n);
 assert.equal(new Set(keys).size,3);assert.equal(keys[3],keys[2]);
});

test('明确要求比较体验时要分别从正文引出原办法的局限和改用后的体验',()=>{
 const packet=[{page:2,body:'朋友来时，我想一起吃饭。只有一张小桌，大家要分桌。'},{page:7,body:'拉开两块桌板，他也能坐下来一起吃饭。'}];
 const turn={page:2,quote:'我想一起吃饭'},gain={page:7,quote:'他也能坐下来一起吃饭'};
 const ok={turn,gain,judgment:'pass',gap:'',meaning:'一张桌容下客人。'};
 assert.throws(()=>visibleReading(packet,ok,true));
 const old={page:2,quote:'大家要分桌'},product={page:7,quote:'拉开两块桌板'};
 assert.equal(visibleReading(packet,{...ok,old,product},true).judgment,'pass');
 assert.throws(()=>visibleReading(packet,{...ok,old,product:old},true));
 assert.throws(()=>visibleReading(packet,{...ok,old:{page:2,quote:'原来的限制只在备注'},product},true));
});
