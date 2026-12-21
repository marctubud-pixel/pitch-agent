import {automaticShots,photoProof} from './review-tasks.mjs';
import {studyHandoff,confirmedStudy,validActivity} from './study-repair.mjs';
import {finishTargets,applyFinish,breaksFor,quotedWrap} from './finish-edits.mjs';
import {visibleReading,screenPacket} from './screen-insight.mjs';
import {createHash} from 'node:crypto';
import {mayRetake,posterDetails,slotsOf,directorEvidence,bookIdentity} from './whole-book.mjs';
import {canRepair,receiptScope,reviewedPage} from './full-contract.mjs';

export const digestOf=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function ensure(ok,reason){if(!ok)throw Error(reason)}
export const fields=['title','body','notes','photo','fit'];
const names={title:'标题',body:'正文',notes:'(?:备注|讲稿|讲解词)'};
const key=t=>t.page+'/'+t.field;
const labels='零一二三四五六七八九';
const number=t=>/^\d+$/u.test(t)?Number(t):t.includes('十')?
 (labels.indexOf(t.split('十')[0])||1)*10+labels.indexOf(t.split('十')[1]):labels.indexOf(t);

// Page numbers and list marks inside supplied copy are never edit permissions.
// Keep string offsets stable so the original instruction can be shown verbatim.
const outsideQuotes=text=>text.replace(/「[^」\n]*」|“[^”\n]*”|"[^"\n]*"/gu,value=>'□'.repeat(value.length));
function spoken(line){
 const safe=outsideQuotes(line),result=[];
 let from=0;
 for(const m of safe.matchAll(/[，,；;。！？]\s*(?=(?:另外|然后|还有|再把|再|以及|请把)?\s*(?:第\s*[0-9零一二三四五六七八九十]+\s*页|[Pp]\s*\d+))/gu)){
   const end=m.index+m[0].length;
   const previous=safe.slice(from,end);
   if(!limits(previous).size||!/标题|正文|讲稿|备注|画面|图|照片|缩短|精简|删|改|换|保留|调|不动|原样|重拍/u.test(previous))continue;
   result.push(line.slice(from,end).trim());
   from=end;
 }
 return [...result,line.slice(from).trim()].filter(Boolean);
}
export function parts(request){
 const split=/(?:[①-⑳]|(?:^|\n|(?<=[。；！？])\s*)\s*(?:[0-9]{1,2}|[一二三四五六七八九十]+)[、.．)）](?!\d))\s*/gu;
 const marks=[...outsideQuotes(request).matchAll(split)];
 if(marks.length){
   // The preamble applies to every item. Keep it whole in the signed request.
   const items=marks.map((m,i)=>request.slice(m.index+m[0].length,marks[i+1]?.index).trim());
   if(items.every(Boolean))return items.flatMap(spoken);
 }
 return request.split(/\n+/u).flatMap(spoken);
}
function limits(text){
 const digits='[0-9零一二三四五六七八九十]+';
 const range=new RegExp('(?:第\\s*)?('+digits+'(?:\\s*[,，、和及与到至~～—-]\\s*(?:第\\s*)?'+digits+')*)\\s*页|\\b[Pp]\\s*(\\d+)','gu');
 const list=new Set();
 for(const m of outsideQuotes(text).matchAll(range)){
   const group=m[1]||m[2],nums=group.match(new RegExp(digits,'gu')).map(number);
   for(const n of nums)list.add(n);
   if(nums.length===2&&/[到至~～—-]/u.test(group))for(let n=nums[0]+1;n<nums[1]&&n<=20;n++)list.add(n);
 }
 return list;
}
export function constrain(book,request,plan){
 const lines=parts(request),known=new Set();
 const selection=outsideQuotes(request).match(/(?:我选(?:定|择)?|只改|锁定|选定)\s*(?:方案)?\s*([ABC])(?=\s|[案版稿「，。,.]|$)/iu);
 if(selection&&selection[1].toUpperCase()!==book.key)ensure(plan.every(o=>o.mode==='clarify'),'意见中指定了另一套方案，请重新选定。');
 ensure(plan.length===lines.length,'请逐条保留意见，不能合并或省略。');
 for(const [i,o]of plan.entries()){
   ensure(o.index===i+1&&o.why?.trim()&&['edit','keep','clarify'].includes(o.mode),'按意见的原始顺序列出范围和理由。');
   ensure(o.mode==='edit'?o.targets.length>0:o.targets.length===0,'仅执行项能包含要改的字段。');
   const text=lines[i],allowed=limits(text);
   if(o.mode==='edit')for(const field of Object.keys(names)){
     if(exact(text,field))ensure(o.targets.some(t=>t.field===field),'漏掉指定原句字段 '+field);
   }
   for(const t of o.targets){
     const s=book.slides[t.page-1];
     ensure(Number.isInteger(t.page)&&s&&(!allowed.size||allowed.has(t.page)),'实页编号越界，不能改意见之外的页。');
     ensure(fields.includes(t.field)&&!known.has(key(t)),'同一字段只写一次，重复要求可作为核对项。');
     known.add(key(t));
     const explicit=Object.keys(names).some(field=>exact(text,field));
     if(explicit && names[t.field]){
       const named=new RegExp(names[t.field],'u').test(outsideQuotes(text));
       const synced=t.field==='notes'&&/(?:同步|一并|对应).{0,15}(?:备注|讲稿|讲解词)/u.test(outsideQuotes(request));
       ensure(named||synced,'提供逐字文案的意见不能顺带修改未提到的字段。');
     }
     for(const [field,label]of Object.entries(names)){
       if(field===t.field)ensure(!new RegExp(label+'(?:保持不变|保留原样|不改|不动|不变)','u').test(outsideQuotes(text)),'不能改动要求保留的字段。');
       if(new RegExp('(?:只改|仅改|仅修改|只修改)\\s*'+label+'(?=\\s|[，。；、]|$)','u').test(text))
         ensure(t.field===field,'本条只允许改指定字段。');
     }
     if(['fit','photo'].includes(t.field)){
       ensure(!/(?:图片|原图|摄影|画面|配图)(?:和配色)?(?:全都|都)?(?:不动|不改|不变|保持原样)|(?:不改|保留|保持)(?:全部|原有)?(?:图片|摄影|配图)/u.test(request),'原图锁定，不能重拍或重裁。');
       ensure(/图|照片|画面|镜头|摄影|重拍|裁切|海报|拍摄/u.test(text),'没有获得改画面的授权。');
       ensure(t.field==='fit'?posterDetails(book.plan).includes(s.slot):mayRetake(book.plan,s.slot),'本页不能执行这种画面修改，请标明需要确认。');
     }
   }
 }
 ensure(plan.flatMap(o=>o.targets).filter(t=>t.field==='photo').length<=2,'本轮可重拍两张，超出范围请指出需要取舍的意见。');
 return plan;
}
function exact(text,field){
 if(!names[field])return;
 const m=text.match(new RegExp(names[field]+'\\s*(?:原样|逐字|直接|请)?(?:修改|改|替换|写|换|定)(?:为|成)\\s*[：:]?\\s*[「“"]([^」”"]+)[」”"]','u'));
 return m?.[1];
}
export const splitNotes=v=>{const at=v.search(/　(?:资料来源|补充依据)　/u);return at<0?[v,'']:[v.slice(0,at),v.slice(at)]};
export function reflowOf(s,e,line){
 const v=e.value.trim();
 if(!['body','title'].includes(e.field)||!/(?:仅调|只调|仅改|只改)断行/u.test(line))return;
 const pieces=quotedWrap(s[e.field],line)??breaksFor(s[e.field],v.split(/\r?\n|\\n/u));
 ensure(pieces,'只调断行时用换行符分行，逐字保留原文，且不能沿用错误断行。');
 return {page:e.page,slot:s.slot,field:e.field,prior:s[e.field],next:s[e.field],lines:pieces};
}
export function applyEdits(book,request,plan,edits){
 const res=structuredClone(book),lines=parts(request);
 const allowed=new Map(plan.flatMap(o=>o.targets.map(t=>[key(t),o.index])));
 for(const e of edits){
   ensure(allowed.get(key(e))===e.index&&allowed.delete(key(e)),'超出字段范围或重复写入。');
   const s=res.slides[e.page-1],v=e.value.trim(),expected=exact(lines[e.index-1],e.field);
   const layout=reflowOf(s,e,lines[e.index-1]);
   if(layout){
     ensure(!same(layout.lines,s.typeset?.[e.field]),'断行没有发生变化。');
     ensure(!expected||layout.next===expected,'断行不能改指定原句。');
     s.typeset={...s.typeset,[e.field]:layout.lines};
     continue;
   }
   ensure(!/[\r\n]/u.test(v)||!['title','body'].includes(e.field),'第 '+e.page+' 页不是断行任务，请把正文合并为一段，使用句号。');
   ensure(v&&(!expected||v===expected),'指定文案必须逐字保留，包含句末标点。');
   ensure([...v].length<=({title:20,body:52,notes:700,photo:350,fit:120})[e.field],'文案超过本页限字。');
   if(e.field==='photo')continue;
   if(e.field==='fit'){
     res.fullViews=[...new Set([...(res.fullViews??[]),s.slot])];continue;
   }
   ensure(v!==splitNotes(s[e.field])[0]&&!/　(?:资料来源|补充依据)　/u.test(v),'只返回确实改过的文字，不要写入来源。');
   s[e.field]=v+(e.field==='notes'?splitNotes(s.notes)[1]:'');
 }
 ensure(!allowed.size,'有授权修改项未写入。');
 return res;
}
export function finishScope(request,plan){
 const words=parts(request);
 return {request,allowed:plan.flatMap(o=>o.targets.map(t=>({...t,exact:!!exact(words[o.index-1],t.field)})))};
}
export function acceptPolish(trial,log,insight){
 const checks=trial.verified.result;
 return !!(checks.covered==='yes'&&!checks.missing&&checks.rows.length&&checks.rows.every(x=>x.verdict==='pass')&&
   (!insight||trial.reading?.result?.judgment==='pass')&&(trial.checks?.length||trial.photoVerified===true)&&trial.checks.every(x=>x.ok)&&
   log?.director?.ready&&!log.director.hold&&!log.issues.some(x=>x.level==='P0'));
}
export function checkScope(before,after,plan,oldImages,newImages,extra=[]){
 const changed=[];
 ensure(before.key===after.key&&before.kv===after.kv&&before.slides.length===after.slides.length&&
   same(before.direction,after.direction)&&same(before.commerce,after.commerce)&&same(before.plan,after.plan),'选定方向、原海报、页数、策略或节奏发生变化。');
 const targets=[...plan.flatMap(o=>o.targets),...extra];
 for(const [i,slide]of before.slides.entries()){
   const current=after.slides[i],page=i+1,list=targets.filter(t=>t.page===page).map(t=>t.field);
   for(const f of new Set([...Object.keys(slide),...Object.keys(current)])){
     if(f==='typeset'&&extra.some(e=>e.page===page)){
       for(const name of ['title','body']){
         if(!extra.some(e=>e.page===page&&e.field===name))ensure(same(slide.typeset?.[name],current.typeset?.[name]),'未授权的断行发生变化');
       }
       continue;
     }
     if(f==='preview'||list.includes(f))continue;
     ensure(same(slide[f],current[f]),'第 '+page+' 页未授权字段发生变化 '+f);
   }
   ensure(splitNotes(slide.notes)[1]===splitNotes(current.notes)[1],'原始出处发生变化');
   const visible=list.some(f=>f!=='notes');
   ensure(oldImages[i]&&newImages[i]&&visible===(oldImages[i]!==newImages[i]),'第 '+page+' 页的渲染变化与意见范围不符。');
   if(list.length)changed.push(page);
 }
 return changed;
}
export function checkAnswers(plan,rows){
 ensure(plan.length===rows.length&&rows.every((x,i)=>x.index===plan[i].index&&x.evidence?.trim()&&
   ['pass','fail'].includes(x.verdict)&&(plan[i].mode!=='clarify'||x.verdict==='fail')),'逐条复核结果缺少编号或证据。');
 return rows;
}
export const lockIdentity=(p,digest)=>digestOf([p.brief,p.creativeTeam.routes,p.artifacts.filter(f=>!f.focusRound).map(f=>[f.name,digest(f.name)])]);

function reviewed(book,log,digest,round=2){
 const slides=book.slides;
 if(!log||log.pptx!==book.pptx||!log.sha256||digest(book.pptx)!==log.sha256||
   !log.director?.ready||!directorEvidence(log,round)||log.identity!==bookIdentity(book)||!same(log.slots,slotsOf(book))||
   log.issues.some(x=>x.level==='P0')||(book.photographs??[]).some(pic=>digest(pic.name)!==pic.sha256))return false;
 return slides.length===log.pages.length&&slides.every((s,i)=>log.previews[i]===digest(s.preview)&&
   reviewedPage(s,log.previews[i])===log.pages[i])&&['logic','copy','craft'].every(role=>{
    const hits=log.receipts.filter(x=>x.role===role&&x.round===round&&x.verify&&!x.truncated&&x.inputSha256&&x.model&&x.completionId&&x.scope===receiptScope(log,x));
    return slides.every((_,i)=>hits.some(r=>r.pages.includes(i+1)));
   });
}
export function completeChecks(proof){
 const {integrity:i,book,items,verification,scope,attempts,changed,plan}=proof;
 if(!i||!proof.covered||proof.upstream||!attempts.length||attempts.length>3)return false;
 if(proof.finish&&proof.protocol!==2)return false;
 if(proof.protocol!==undefined){try{if(proof.protocol!==2||!linkedPasses(proof))return false}catch{return false}}
 const equal=pair=>pair?.length===2&&/^[0-9a-f]{64}$/u.test(pair[0])&&pair[0]===pair[1];
 if(![i.originalKV,i.artDirection,i.pageOrder,i.unchangedPreviews,i.unchangedNative].every(equal))return false;
 const otherKeys=[...'ABC'].filter(k=>k!==book.key);
 if(!same(i.others.map(x=>x.key),otherKeys)||!i.others.every(x=>equal(x.pptx)&&equal(x.previews)))return false;
 const changes=[...plan.flatMap(o=>o.targets),...(proof.finish?.earlier?.changes??[]),...(proof.finish?.changes??[])];
 for(const row of proof.finish?.photography?.embedded??[])changes.push({page:row.page,field:'photo'});
 if(proof.study||proof.activity){
   if(!confirmedStudy(proof.study,book)||proof.protocol!==2)return false;
   if(proof.activity){
     if(!validActivity(proof.activity,book))return false;
     changes.push({page:proof.activity.page,field:'photo'});
   }
 }
 const pages=book.slides.map((_,j)=>j+1);
 const mentioned=(n,field)=>changes.some(t=>t.page===n&&(!field||t.field===field));
 if(!same(changed,pages.filter(n=>mentioned(n)))||!same(i.unchangedPages,pages.filter(n=>!mentioned(n)))||
    !same(i.changedNotes,pages.filter(n=>mentioned(n,'notes'))))return false;
 if(!changes.some(t=>['fit','photo'].includes(t.field))&&!equal(i.embeddedPictures))return false;
 const last=proof.finish??attempts.at(-1);
 const trace=[scope,last.write,verification].map(t=>t.calls?.[0]);
 if(trace.some(x=>!x?.model||!x.requestId||!x.inputPacketHash)||new Set(trace.map(x=>x.requestId)).size!==3)return false;
 const {covered,missing,rows}=last;
 return covered==='yes'&&!missing.trim()&&same(last.check,verification)&&scope.sha256===digestOf({plan})&&
   verification.sha256===digestOf(last.reply??{covered,missing,rows})&&
   (!last.reply||(last.reply.covered===covered&&last.reply.missing===missing&&same(last.reply.rows,rows)))&&rows.length===items.length&&items.length===plan.length&&
   items.every((x,j)=>x.index===j+1&&x.index===rows[j].index&&x.evidence===rows[j].evidence&&x.verdict===rows[j].verdict&&
    plan[j].mode!=='clarify'&&same(x.targets,plan[j].targets));
}
export function focusDelivery(p,digest){
 const f=p.focus;
 const stale={state:'stale',cleared:false,reason:'选定稿或验收凭据发生变化，请核对历史版本。'};
 try{
   if(!f.pin||!p.artifacts.every(a=>digest(a.name))||f.pin!==lockIdentity(p,digest))return stale;
   if(['locked','pending'].includes(f.state))return {state:'draft',cleared:false,reason:p.error||(f.state==='locked'?'已锁定 '+f.key+' 案，等待意见。':'正在按原意见修改并逐条核对。')};
   const r=f.result,doc=p.artifacts.find(a=>a.name===r.receipt);
   if(!r.sha256||r.sha256!==digest(r.receipt)||createHash('sha256').update(doc.text).digest('hex')!==r.sha256)return stale;
   const proof=JSON.parse(doc.text);
   if(proof.pin!==f.pin||proof.round!==f.round||proof.request!==f.request||r.book.key!==f.key||
      !same(proof.book,r.book)||!same(proof.items,r.items)||!same(proof.changed,r.changed)||proof.reason!==r.reason||
      !same(parts(f.request),r.items.map(i=>i.text))||!proof.outputs.every(x=>x.sha256===digest(x.name)))return stale;
   if(f.state==='blocked')return {state:'blocked',cleared:false,reason:r.reason};
   // Reconnect a direct reshoot to the edition that actually preceded it.
   // Historical receipts before the page readback protocol lack lineChecks.
   const direct=proof.attempts.at(-1);
   const basis=proof.finish?.earlier?.basis??proof.finish?.basis??r.book;
   if(direct?.lineChecks&&basis.plan?.origin?.camera){
     const orders=direct.edits.filter(e=>e.field==='photo').map(e=>({slot:basis.slides[e.page-1].slot,prompt:e.value}));
     if(orders.length||direct.photography){
       const saved=proof.prior&&p.artifacts.find(a=>a.name.startsWith('意见验收-'+f.key+'-')&&digest(a.name)===proof.prior);
       if(proof.prior&&(!saved||createHash('sha256').update(saved.text).digest('hex')!==proof.prior))return stale;
       const before=saved?JSON.parse(saved.text).book:p.creativeTeam.routes.find(b=>b.key===f.key);
       if(!before||before.key!==f.key||!same(before.plan,basis.plan)||
         !photoProof({orders,photography:direct.photography,result:{photos:orders}},before,basis))return stale;
     }
   }
   if(proof.study||proof.activity){
     const source=p.creativeTeam.routes.find(r=>r.key===f.key);
     const raw=JSON.parse(p.artifacts.find(a=>a.name==='终审记录.json').text).logs.find(l=>l.pptx===source.pptx);
     const h=studyHandoff(raw,source,f.request,proof.plan);
     if(!h||!same(h,proof.study?.h)||!confirmedStudy(proof.study,r.book)||
       (proof.activity&&digest(proof.activity.name)!==proof.activity.digest)||
       (source.plan?.origin?.camera&&!p.artifacts.some(a=>!a.focusRound&&a.name==='活动示意-'+f.key+'.png')&&!proof.activity))return stale;
   }
   if(proof.inheritedStudy){
     const prev=proof.inheritedStudy;
     const saved=p.artifacts.find(a=>a.name===prev.receipt);
     if(prev.sha256!==proof.prior||digest(prev.receipt)!==prev.sha256||
        createHash('sha256').update(saved.text).digest('hex')!==prev.sha256)return stale;
     const older=JSON.parse(saved.text);
     if(older.pin!==proof.pin||older.key!==f.key||older.round>=proof.round||!completeChecks(older)||
        !older.outputs.every(x=>x.sha256===digest(x.name))||!reviewed(older.book,older.log,digest,older.log.director.round)||
        !confirmedStudy(older.study,r.book))return stale;
   }
   if(!['accepted','review'].includes(f.state)||!r.items.length||r.items.some(x=>x.verdict!=='pass'||!x.evidence)||
      !completeChecks(proof)||!reviewed(r.book,proof.log,digest,proof.protocol===2?proof.log.director.round:2))return stale;
   if(f.state==='accepted')return p.status==='done'&&f.accepted===r.sha256?{state:'accepted',cleared:true,reason:f.key+' 案已由提案人确认。'}:stale;
   return p.status==='waiting'?{state:'review',cleared:false,reason:'意见已逐条核对，等待你确认 '+f.key+' 案。'}:stale;
 }catch{return stale}
}

// The verdict can narrow an edit, never expand the signed permission.
// A partial fix must not hide a separate hard block or trigger a new shoot.
export function repairTargets(book,request,plan,log){
 const d=log.director,lines=parts(request),rows=log.issues.filter(x=>x.level==='P0');
 if(!d||d.hold||d.cuts?.length||d.retakes?.length||d.reframe?.length||!rows.length)return [];
 const todo=new Map();
 const normalize=v=>String(v??'').normalize('NFKC').replace(/[\s“”‘’「」]/gu,'');
 for(const x of rows){
   const slide=book.slides[x.page-1],keys=x.targets??[x.field],f=keys[0];
   if(!canRepair(x)||!slide||slide.slot!==x.slot||keys.length!==1||!Object.hasOwn(names,f)||
      x.ground?.kind==='画面'||(x.slot===1&&f==='title'))return [];
   const current=normalize(splitNotes(slide[f])[0]);
   if(![x.from,x.ground?.quote].some(v=>normalize(v).length>=2&&current.includes(normalize(v))))return [];
   const t={page:x.page,field:f},owner=plan.find(o=>o.targets.some(y=>key(y)===key(t)));
   if(!owner||owner.mode!=='edit'||exact(lines[owner.index-1],f))return [];
   todo.set(key(t),{index:owner.index,...t});
 }
 return [...todo.values()];
}

export function insightPages(book,request,plan){
 const lines=parts(request),intent=/洞察|消费者|用户利益|购买|动机|痛点|值不值|为什么.{0,12}(?:买|选|需要|换)|体验.{0,10}(?:差|不同)|卖点.{0,6}好处/u;
 const pages=[];
 for(const row of plan){
   const line=lines[row.index-1];
   if(exact(line,'body'))continue;
   for(const t of row.targets){
     if(t.field!=='body')continue;
     if(intent.test(outsideQuotes(line))||
       (intent.test(outsideQuotes(request))&&[7,8].includes(book.slides[t.page-1].slot)))pages.push(t.page);
   }
 }
 return pages.sort((a,b)=>a-b);
}

function linkedPasses(proof){
 const {request,plan,screenPages,attempts,finish}=proof;
 const passes=finish?[finish.earlier,finish].filter(Boolean):[];
 if(finish?.earlier?.earlier||attempts.length+passes.length>3)return false;
 const book=passes[0]?.basis??proof.book,log=passes[0]?.priorLog??proof.log;
 const seen=new Set();
 const stamp=trace=>{
   const id=trace?.calls?.[0]?.requestId;
   if(!id||seen.has(id)||!trace.calls[0].model||!trace.calls[0].inputPacketHash)return false;
   seen.add(id);
   return true;
 };
 if(!same(insightPages(book,request,plan),screenPages)||!stamp(proof.scope))return false;
 if(screenPages.length&&(!stamp(proof.insight?.trace)||digestOf(proof.insight.result)!==proof.insight.trace.sha256))return false;
 let turn=2,last;
 for(const a of attempts){
   if(!a.targets?.length||!stamp(a.write)||!stamp(a.check)||digestOf(a.reply)!==a.check.sha256||
      !same(a.reply.rows,a.rows)||a.reply.covered!==a.covered||a.reply.missing!==a.missing||
      digestOf({edits:a.edits.slice(-a.targets.length)})!==a.write.sha256)return false;
   if(a.reason==='final'){
     if(!last?.audit)return false;
     const changed=repairTargets(withChanges(book,last.edits,request),request,plan,last.audit);
     if(!same(a.targets,changed))return false;
   }else if(last?.audit)return false;
   if(last&&!same(a.edits.slice(0,-a.targets.length),last.edits.filter(e=>!a.targets.some(t=>key(e)===key(t)))))return false;
   if(screenPages.length){
     const r=a.reading;
     const packet=screenPacket(screenPages.map(page=>({page,body:a.edits.find(t=>t.page===page&&t.field==='body')?.value.trim()})));
     if(!r||r.source!==digestOf(packet)||!stamp(r.trace)||digestOf(r.result)!==r.trace.sha256||
       (visibleReading(packet,r.result,proof.compare).judgment!=='pass'&&a===attempts.at(-1)))return false;
   }
   if(a.audit){
     if(!directorEvidence(a.audit,turn++)||!a.audit.issues.some(x=>x.level==='P0'))return false;
   }
   last=a;
 }
 const copy=withChanges(book,last.edits,request);
 const lines=parts(request);
 const wraps=last.edits.map(e=>reflowOf(book.slides[e.page-1],e,lines[e.index-1])).filter(Boolean);
 if(!same(last.lineChecks??[],wraps.map(c=>({...c,written:true,reflow:true,ok:true}))))return false;
 if(last.audit||log?.director?.round!==turn||!same(copy.slides,book.slides))return false;
 return passes.every((pass,i)=>validFinish(proof,pass,passes[i+1],stamp,turn+i,last));
}
function validFinish(proof,finish,next,stamp,turn,last){
 const {request,plan,screenPages}=proof;
 const book=finish.basis,log=finish.priorLog;
 const output=next?.basis??proof.book,end=next?.priorLog??proof.log;
 if(!directorEvidence(log,turn)||!log.director.ready||log.issues.some(x=>x.level==='P0')||
    log.identity!==bookIdentity(book)||log.pages.length!==book.slides.length||
    book.slides.some((s,i)=>reviewedPage(s,log.previews[i])!==log.pages[i])||
    end.director.round!==turn+1||!stamp(finish.write)||!stamp(finish.check)||
    finish.covered!=='yes'||finish.missing!==''||finish.reply.covered!==finish.covered||finish.reply.missing!==finish.missing||
    !same(finish.rows,finish.reply.rows)||finish.rows.length!==plan.length||finish.rows.some(x=>x.verdict!=='pass')||
    finish.write.sha256!==digestOf(finish.result)||finish.check.sha256!==digestOf(finish.reply)||
    finish.before!==digestOf(book.slides)||(!finish.changes.length&&!finish.orders?.length)||last.covered!=='yes'||
    last.rows.some(x=>x.verdict!=='pass'))return false;
 const targets=finishTargets(book,log.issues,{...finishScope(request,plan),followUp:finish.earlier?.changes});
 if(finish.orders?.length&&(next||!same(automaticShots(log,request,plan),finish.orders)))return false;
 const fixed=applyFinish(book,targets,finish.result.edits);
 if(!same(targets,finish.targets)||!same(fixed.changes,finish.changes)||!same(fixed.slides,output.slides)||
   !same(book.direction,output.direction)||!same(book.plan,output.plan)||book.kv!==output.kv||
   !same(book.commerce,output.commerce)||!photoProof(finish,book,output)||
   !same(fixed.changes,finish.checks.map(({ok,reflow,written,...v})=>v))||
   !finish.checks.every(x=>x.ok&&x.reflow&&x.written))return false;
 if(!screenPages.length)return true;
 const pages=screenPacket(screenPages.map(page=>({page,body:output.slides[page-1].body})));
 const r=finish.reading;
 return !!r&&r.source===digestOf(pages)&&stamp(r.trace)&&r.trace.sha256===digestOf(r.result)&&
    visibleReading(pages,r.result,proof.compare).judgment==='pass';
}
function withChanges(book,edits,request){
 const copy=structuredClone(book);
 for(const e of edits){
   const slide=copy.slides[e.page-1];
   const layout=reflowOf(slide,e,parts(request)[e.index-1]);
   if(layout)slide.typeset={...slide.typeset,[e.field]:layout.lines};
   else if(Object.hasOwn(names,e.field))slide[e.field]=e.value.trim()+(e.field==='notes'?splitNotes(slide.notes)[1]:'');
 }
 return copy;
}
