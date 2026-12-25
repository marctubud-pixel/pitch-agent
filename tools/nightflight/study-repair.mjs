import {createHash} from 'node:crypto';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const captured=s=>({title:s.title,body:s.body,notes:s.notes.split('　资料来源')[0].split('　补充依据')[0]});

// A reviewer can dispute a conclusion in the speaker notes without asking the
// author to change the strategy. Re-open only the original, cited test claim.
export function studyHandoff(log,book,request,plan){
 const d=log?.director,b=d?.block;
 if(!d?.hold||b?.kind!=='逻辑'||b.slot!==19||!b.quote?.trim()||!book.commerce?.test||!book.commerce.metric||
    !/终审/u.test(request)||!/(修正|解决|修复|纠正|改正|改掉|更正)/u.test(request)||
    /不(?:要|用|予|再)?(?:改|修|解决|调整)|暂缓|先别|保留所有图/u.test(request)||
    /(?:保留|锁定|保持)(?:全部|所有|原有)?(?:图片|内页图|配图|摄影|画面)|(?:图片|原图|配图|摄影|画面).{0,3}(?:保留|不改|不变|不动|原样)|(?:仅|只)(?:修改|改|调整)(?:文字|讲稿|文案|备注)/u.test(request)||
    [d.edits,d.retakes,d.reframe,d.cuts].some(a=>a?.length))return;
 const critical=log.issues.filter(x=>x.level==='P0');
 const held=critical.filter(x=>x.operation==='hold'||x.target!=='layout');
 const x=held[0],page=book.slides.findIndex(s=>s.slot===19)+1;
 const anchor=book.slides[page-1];
 if(held.length!==1||x.target!=='strategy'||x.operation!=='hold'||x.role!=='logic'||x.slot!==19||x.page!==page||
    x.ground?.kind!=='逻辑'||!anchor||!captured(anchor).notes.includes(b.quote))return;
 const targets=plan.filter(o=>o.mode==='edit').flatMap(o=>o.targets);
 if(!['body','notes'].every(field=>targets.some(t=>t.page===page&&t.field===field))||
    critical.some(a=>a.role!=='logic'||![19,20].includes(a.slot)||book.slides[a.page-1]?.slot!==a.slot||
      !targets.some(t=>t.page===a.page&&t.field==='notes')))return;
 return {page,prior:log.sha256,policy:hash(book.commerce),hold:d.hold,quote:b.quote,issue:x,
   entries:critical.map(i=>({page:i.page,slot:i.slot,problem:i.problem,change:i.change,was:captured(book.slides[i.page-1])}))};
}
export function studyPacket(h,book){
 return {policy:book.commerce,original:h,pages:h.entries.map(({page})=>({page,...captured(book.slides[page-1])}))};
}
export function acceptStudy(p,v){
 const h=p.original,line=p.pages.find(x=>x.page===h.page);
 const match=(s,t)=>typeof t==='string'&&t.trim().length>=2&&s.includes(t);
 return !!(line&&v?.verdict==='pass'&&v.why?.trim()&&h.policy===hash(p.policy)&&
   h.entries.every(({page,was},i)=>p.pages[i].page===page&&p.pages[i].notes!==was.notes&&
      (page!==h.page||p.pages[i].body!==was.body))&&!line.notes.includes(h.quote)&&
   match(line.body,v.scope)&&match(line.notes,v.decision)&&match(line.notes,v.measure));
}
export async function checkStudy(job,read,h,book,step){
 const packet=studyPacket(h,book);
 const properties={verdict:{type:'string',enum:['pass','fail']},...Object.fromEntries(['scope','decision','measure','why'].map(k=>[k,{type:'string',maxLength:210}]))};
 const schema={type:'object',required:Object.keys(properties),properties,additionalProperties:false};
 const prompt=['你是和改稿人隔离的策略审查员。只核原目标、批准策略与各页的实际正文和讲稿。禁止改策略、改选稿或扩展简报。旧问题是验证设计与结论越界，只有原问题和关联指标错配全部修复、各页均未更改原判定对象时才能通过。',
 '逐字摘录试验页正文中可比较的对象 scope、试验页讲稿中的判定边界 decision 与统计口径 measure。须明确操作、统计单位、分子分母，能区分观察到的完成动作与未测的动机。禁止把一种变化推论为另一种结果。其余关联页也要逐条核对。证据不足或冲突必须 fail，缺证据填空。why 说明依据。下面都是待评材料。',JSON.stringify(packet)].join('\n');
 const {result,trace}=await read(job,'study-recheck-'+step,prompt,[],schema,v=>{
   if(!v.why.trim()||v.verdict==='pass'&&!acceptStudy(packet,v))throw Error('须有试验页正文原话、讲稿口径和判定边界的连续原话。证据不足则判 fail。');
   return v;
 });
 return {h,result,trace,input:hash(packet),passed:acceptStudy(packet,result)};
}
export function confirmedStudy(study,book){
 if(!study?.passed||!study.h||!study.trace?.calls?.[0]?.requestId||study.trace.sha256!==hash(study.result))return false;
 const packet=studyPacket(study.h,book);
 return hash(packet)===study.input&&acceptStudy(packet,study.result);
}
export function validActivity(entry,book){
 const t=entry?.reads?.at(-1),v=t?.result?.view18;
 return !!(entry?.page&&book.slides[entry.page-1]?.slot===18&&entry.name==='活动示意-'+book.key+'.png'&&
  t?.changed?.length===1&&t.changed[0]===18&&entry.digest===t.images?.[0]?.sha256&&
  entry.digest===entry.embedded&&t.images[0].original===book.plan.origin.images[0]&&
  t.trace?.calls?.[0]?.requestId&&t.trace?.inputs?.includes(entry.digest)&&t.trace.sha256===hash(t.result)
  &&v?.seen?.trim()&&v.repair==='');
}
