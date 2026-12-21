import {inquiry,resolveAppeals} from './editorial-policy.mjs';
import {assignedPlan,cueDigest} from './book-plan.mjs';
import {mayRetake,baseSlots,slotsOf,nextSlots,realign,directorEvidence,bookIdentity} from './whole-book.mjs';
import {createHash} from 'node:crypto';
const digestRecord=parts=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const validSha=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
export const reviewedPage=(s,image)=>digestRecord([s.title,s.body,s.notes,image]);
export const receiptScope=(book,read)=>digestRecord([book.pptx,book.sha256,read.round,read.role,read.pages.map(n=>[n,book.pages[n-1]]),read.inputSha256,read.completionId]);
export const held=logs=>logs.some(log=>!!log.director?.hold || log.issues.some(x=>x.level==='P0' && !canRepair(x)));
// A different round or a paraphrased ticket is not new evidence. Lock the page
// until all prior mandatory targets attached to it have actually changed.
export function appealable(log,previous,raw){
  const heldPages=new Set(unresolved(previous,[],log.pages,log.slots,log.fingerprints).map(i=>i.page));
  return inquiry(raw).filter(n=>!heldPages.has(n));
}
// Carried copies are identical snapshots. Walk back to the call that actually
// read this edition, rather than issuing a new receipt for unchanged work.
export function originalRound(proof,index){
 let source=proof;
 while(source?.changes?.[index]?.carried){
   const prev=source.first;
   if(!prev||source.round!==prev.round+1||source.protocol!==prev.protocol||
      !source.refined||source.logs?.length!==3||!source.logs[index]||
      digestRecord(source.logs[index])!==digestRecord(prev.logs[index])||
      source.changes[index].previousHash!==prev.logs[index].sha256)throw Error('沿用稿与上版终审记录不符');
   source=prev;
 }
 return source?.round;
}
function validHistory(proof,index,name,plan) {
  for(let n=proof.round;n>=1;n--,proof=proof.first){
    const log=proof?.logs?.[index];
    if(proof?.changes?.[index]?.carried){
      if(proof.round!==n||originalRound(proof,index)<2||proof.changes[index].failed||
         routeStates([log],n-1)[0]!=='ready')return false;
      continue;
    }
    if(plan?.origin?.camera&&n>1&&!validRecheck(proof,index,plan))return false;
    const dynamic=proof?.protocol===3;
    const count=dynamic?log?.slots?.length:20;
    if(dynamic){
      if(!log || !directorEvidence(log,n) || log.director.hold || log.director.receipt.images!==count)return false;
      if(JSON.stringify(log.plan)!==JSON.stringify(plan))return false;
      if(n===1&&(plan?String(log.slots)!==String(plan.slots):count!==20))return false;
      if(plan&&((n>1&&log.director.cuts.length)||log.issues.some(i=>i.level==='P0'&&!i.ground?.harm)))return false;
      if(log.fingerprints?.length!==count||!log.fingerprints.every(x=>['title','body','notes','page','text',...(plan?['art','source']:[])].every(k=>validSha(x[k]))))return false;
      if(log.director.edits.some(e=>!log.issues?.some(x=>x.role==='director'&&x.level==='P0'&&x.slot===e.slot&&x.field===e.field)))return false;
      if(n>1){
        const prior=proof.first?.logs?.[index];
        if(proof.first?.protocol!==3||!prior?.director)return false;
        try {
          if(String(nextSlots(prior.slots,prior.director.cuts.map(c=>c.slot),plan))!==String(log.slots))return false;
        }catch{return false}
      }
    }
    if(!log || log.pptx!==name || !validSha(log.sha256) || !Array.isArray(log.receipts) || !Array.isArray(log.issues))return false;
    if((!dynamic&&proof.protocol!==2) || proof.round!==n || proof.logs.length!==3 || proof.refined!==(n>1) ||
        log.pages?.length!==count || !log.pages.every(validSha) || log.previews?.length!==count || !log.previews.every(validSha))return false;
    if(n>1 && !proof.first?.logs?.[index])return false;
    const raw=log.appeals?.raw??log.issues;
    if(n>1 && unresolved(proof.first.logs[index],raw,log.pages,log.slots,log.fingerprints).length!==raw.length)return false;
    const reviewable=plan?.origin?.cue?appealable(log,proof.first?.logs[index],raw):[];
    if(log.appeals){
      if(!plan?.origin?.cue)return false;
      const active=resolveAppeals(log,log.appeals,n,reviewable);
      if(JSON.stringify(log.issues.slice(0,active.length))!==JSON.stringify(active)||
         log.issues.slice(active.length).some(x=>x.role!=='director'))return false;
    }else if(reviewable.length)return false;
    for(const role of ['logic','copy','craft']){
      const pages=new Set();
      for(const r of log.receipts.filter(x=>x.role===role && !x.truncated)){
        if(!Array.isArray(r.pages)||!r.pages.length||r.pages.some(x=>!Number.isInteger(x)||x<1||x>count)||
           !r.completionId||!r.model||!validSha(r.inputSha256)||r.round!==n||r.verify!==(n>1)||r.scope!==receiptScope(log,r))return false;
        r.pages.forEach(x=>pages.add(x));
      }
      if(pages.size!==count)return false;
    }
  }
  return true;
}
export const fullLength=20;
export function fullIntact(routes,matches) {
  try{
    if(routes?.length!==3 || !routes.every((r,i)=>r?.key==='ABC'[i] && Array.isArray(r.slides)&&
      (r.slides.length===fullLength || r.direction?.design) && slotsOf(r).length===r.slides.length &&
      (r.plan?assignedPlan(r.plan,r)&&slotsOf(r).every(n=>r.plan.slots.includes(n)):r.slides.length>=15)))return false;
  }catch{return false}
  const names=routes.flatMap(r=>[r.kv,r.pptx,...r.slides.map(s=>s.preview)]);
  return new Set(names).size===names.length && names.every(x=>typeof x==='string' && x && matches(x));
}

// Art is rechecked throughout. Unchanged text pages may retain the original read.
export function completeReview(routes,record,digest) {
  if (!record?.refined || record.blocked!==false || record.logs?.length!==3 ||
      record.first?.logs?.length!==3 || routes?.length!==3) return false;
  if(record.protocol!==undefined && ![2,3].includes(record.protocol))return false;
  const dynamic=record.protocol===3;
  if(routes.some(r=>!!r.plan!==!!routes[0].plan||r.plan&&(!dynamic||!assignedPlan(r.plan,r)||r.plan.origin&&r.plan.origin.images[0]!==digest(r.kv))))return false;
  if(routes.some(r=>!!r.direction?.design!==dynamic))return false;
  if(routes.some(r=>r.plan?.origin?.cue)){
    try{cueDigest(routes)}catch{return false}
  }
  if((record.protocol===2||dynamic) && (!Number.isInteger(record.round) || record.round<2 || record.round>4 || record.next))return false;
  return routes.every(({pptx},i)=>{
    const current=record.logs[i],prior=record.first.logs[i];
    if(current?.pptx!==pptx || prior?.pptx!==pptx || !current.sha256 ||
       current.sha256!==digest(pptx) || !Array.isArray(current.issues) ||
       current.issues.some(issue=>issue.level==='P0')) return false;
    if(record.protocol===2||dynamic){
      const slides=routes[i].slides;
      try {
        if(dynamic && (!current.director?.ready||current.identity!==bookIdentity(routes[i])||
           String(slotsOf(routes[i]))!==String(current.slots)||routes[i].direction.strategyId!==routes[i].copyId||
           (routes[i].photographs??[]).some(pic=>digest(pic.name)!==pic.sha256)))return false;
        if(!validHistory(record,i,pptx,routes[i].plan))return false;
      }catch{return false}
      return slides?.length===(dynamic?current.slots.length:20) &&
        slides.every((s,j)=>current.previews[j]===digest(s.preview) && reviewedPage(s,current.previews[j])===current.pages[j]);
    }
    return ['logic','copy','craft'].every(role=>{
      const reads=role==='craft' ? current.receipts : [...prior.receipts,...current.receipts];
      const pages=new Set(reads.filter(a=>a.role===role && !a.truncated && a.model &&
        a.completionId && a.inputSha256).flatMap(a=>a.pages));
      return Array.from({length:fullLength},(_,j)=>j+1).every(page=>pages.has(page));
    });
  });
}

// Round one is the initial read. One normal polish and at most two targeted
// corrections follow. An upstream decision always belongs to the person who made it.
export function canRepair(issue){
  return issue.level==='P0' && issue.target==='layout' && issue.operation!=='hold' &&
    Number.isInteger(issue.page) && issue.page>=1 && issue.page<=fullLength && (issue.slot??issue.page)!==10;
}
export function routeStates(logs,round,changes){
  return logs.map((log,i)=>{
    if(changes?.[i]?.failed)return 'failed';
    if(held([log]))return 'hold';
    if(round===2&&(log.finishRequested?.length||(log.advisory===2&&suggestedShots(log).length)))return 'revise';
    if(round>1&&!log.issues.some(canRepair)&&(!log.director||log.director.ready))return 'ready';
    return round<4?'revise':'limit';
  });
}
export function nextRepair(logs,round,changes){
  return Number.isInteger(round)&&round>=2&&round<4&&routeStates(logs,round,changes).includes('revise');
}
export function unresolved(previous,current,pages,slots,fingerprints){
  const result=[...current];
  const prior=previous?.issues??[];
  const aligned=slots&&previous?.slots?realign(prior,previous.slots,slots):prior;
  for(const issue of aligned){
    if(issue.level!=='P0')continue;
    const i=issue.page-1;
    const j=slots&&previous?.slots?previous.slots.indexOf(slots[i]):i;
    const key=issue.field??(issue.operation==='text'?'text':'page');
    const before=previous.fingerprints?.[j]?.[key],after=fingerprints?.[i]?.[key];
    const affected=issue.targets;
    const changed=affected ? affected.length>0&&affected.some(k=>previous.fingerprints?.[j]?.[k]&&
      fingerprints?.[i]?.[k]&&previous.fingerprints[j][k]!==fingerprints[i][k]) : before?after&&after!==before:previous.pages?.[j]&&pages[i]&&previous.pages[j]!==pages[i];
    if(canRepair(issue)&&changed)continue;
    if(!result.some(r=>r.level==='P0' && r.page===issue.page && r.role===issue.role && r.target===issue.target && r.operation===issue.operation && r.problem===issue.problem && r.field===issue.field &&
      r.ground?.kind===issue.ground?.kind && r.ground?.quote===issue.ground?.quote && String(r.targets)===String(issue.targets)))result.push(issue);
  }
  return result;
}


// A substantiated art-only ticket cannot be cleared by changing the script.
// Preserve the director's signed response. Append orders only for the
// previously photographed interior slots not already covered by that response.
export function cameraRepairs(log,policy=1){
 const orders=[...(log.director?.retakes??[])];
 const frames=log.plan?.origin?.camera?.frames;
 if(!frames||held([log]))return orders;
 const grouped=new Map();
 for(const issue of log.issues){
   const slot=log.slots[issue.page-1];
   if(!canRepair(issue)||issue.slot!==slot||!mayRetake(log.plan,slot)||!frames[slot]||
     issue.ground?.kind!=='画面'||issue.operation!=='note'||issue.targets?.length!==1||
     issue.targets[0]!=='art'||!issue.change?.trim()||orders.some(o=>o.slot===slot))continue;
   if(!grouped.has(slot))grouped.set(slot,[]);
   grouped.get(slot).push(issue);
 }
 for(const [slot,items] of grouped){
   if(orders.length>=2)break;
   const combine=k=>[...new Set(items.map(x=>x[k]))].join(' ');
   orders.push({slot,why:combine('problem'),prompt:combine('change'),source:'confirmed-art'});
 }
 if(policy===2)orders.push(...suggestedShots(log,orders));
 return orders;
}

// Never treat an aesthetic aside, the adopted KV, or an upstream hold as a
// new photo brief. Only a concrete action with an existing photo slot qualifies.
export function suggestedShots(log,orders=[],request=''){
 const queue=new Map(),slots=log.slots??[];
 if(!log.plan?.origin?.camera||held([log])||/(?:不|别|禁止|无需|暂缓)(?:要|再|用)?(?:改图|重拍|补拍|换图|生图|重新生图)|(?:图片|照片|摄影|内页图|画面|配图|原图).{0,5}(?:不变|不动|不改|保留|锁定|原样)|(?:保留|锁定|不改)(?:全部|所有|原有)?(?:图片|照片|摄影|画面|配图|内页图)|(?:只|仅)(?:改|调整|修|更新|修改)/u.test(request))return [];
 const add=(slot,why,change)=>{
   if(!slots.includes(slot)||!mayRetake(log.plan,slot)||!log.plan.origin.camera.frames?.[slot]||
     !why?.trim()||!change?.trim()||!/(?:补拍|重拍|改拍|重新拍|镜头改|画面改为|改用.{0,12}(?:照片|实拍)|拍出|换成.{0,16}照片)/u.test(change)||
     /(?:不用|不必|禁止|暂不|不建议|无需)(?:再)?(?:重拍|补拍|拍摄)|改主视觉|重做海报|更换产品/u.test(change)||
     orders.some(o=>o.slot===slot)||log.director?.cuts?.some(c=>c.slot===slot)||
     log.issues.some(i=>i.level==='P0'&&slots[i.page-1]===slot)||queue.has(slot))return;
   queue.set(slot,{slot,why,prompt:change,source:'review-suggestion'});
 };
 for(const i of log.issues){
   if(i.level==='P1'&&i.target==='layout'&&i.operation==='note'&&i.ground?.kind==='画面'&&i.slot===slots[i.page-1]&&
      ['craft','logic'].includes(i.role))add(i.slot,i.problem,i.change);
 }
 for(const a of log.director?.advice??[])add(a.slot,a.why,a.change);
 return [...queue.values()].slice(0,Math.max(0,2-orders.length));
}

// Validate the actual ordered inputs, including photographs retained from
// previous cuts. The check for a different route or a former exposure is void.
export function validRecheck(proof,index,plan){
 const key='ABC'[index],prev=proof.first,change=proof.changes?.[index];
 if(!change||change.key!==key||change.failed||change.previousHash!==prev.logs[index].sha256)return false;
 const {frames,origin}=plan;
 const slots=proof.logs[index].slots.filter(n=>frames[n]||n===18||
   proof.outputs.some(x=>x.name==='补拍-'+key+'-'+n+'.png'));
 const lookup=(record,n)=>record.outputs.find(x=>x.name===(n===18?'活动示意-'+key:'补拍-'+key+'-'+n)+'.png')?.sha256??
   (frames[n]?origin.images[['scene','product','place','before','after'].indexOf(frames[n])+1]:undefined);
 const orders=change.cameraPolicy?cameraRepairs(prev.logs[index],change.cameraPolicy):prev.logs[index].director.retakes;
 if(change.cameraPolicy!==undefined&&(![1,2].includes(change.cameraPolicy)||
    JSON.stringify(orders)!==JSON.stringify(change.retakes)))return false;
 const expected=orders.map(r=>r.slot);
 if(change.redraw)expected.push(18);
 if(proof.round===2&&!change.redraw||expected.some(n=>!slots.includes(n)))return false;
 const revised=slots.filter(n=>lookup(proof,n)!==lookup(prev,n));
 if(expected.length!==revised.length||revised.some(n=>!expected.includes(n)))return false;
 if(!expected.length)return !change.verified?.length;
 const v=change.verified?.at(-1);
 const check=(trace,step,answer,inputs)=>trace?.step===step+key&&trace.calls?.[0]?.requestId&&trace.calls[0].model&&
   trace.calls[0].inputPacketHash&&trace.sha256===digestRecord(answer)&&JSON.stringify(trace.inputs)===JSON.stringify(inputs);
 if(!v||String(v.changed)!==String(revised)||
    !check(v.trace,'shotCheck-',v.result,[origin.images[0],...slots.map(n=>lookup(proof,n))]))return false;
 const early=slots.filter(n=>plan.slots.indexOf(n)<origin.cue.reveal-1);
 if(early.some(n=>expected.includes(n))&&(!v.blind||!check(v.blind.trace,'shotBlind-',v.blind.result,early.map(n=>lookup(proof,n)))))return false;
 return revised.every(n=>v.result['view'+n]?.seen?.trim()&&v.result['view'+n].repair?.trim()===''&&
   v.images?.some(a=>a.sha256===lookup(proof,n)&&a.original===origin.images[0]&&a.calls?.[0]?.requestId));
}
