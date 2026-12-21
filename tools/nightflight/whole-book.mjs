import {createHash} from 'node:crypto';
const need=(yes,text)=>{if(!yes)throw Error(text)};
const unique=xs=>new Set(xs).size===xs.length;
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const baseSlots=Object.freeze(Array.from({length:20},(_,i)=>i+1));
export const posterDetails=plan=>plan?.origin?.cue?[13]:[9,11,13];
export const eligibleCuts=Object.freeze([2,4,5,6,9,11,13,14]);
export const retakeSlots=Object.freeze([1,2,3,7,8,14,15,20]);
export const mayRetake=(plan,n)=>retakeSlots.includes(n)&&(n!==1||!!plan?.origin?.cue);
export const designRoles=Object.freeze([2,3,4,5,6,7,8,9,10,14,15,19,20]);
export const geometries=['stage','band','wide','reading','right','left','offset','inset'];
export const typefaces=['Songti SC','PingFang SC','Hiragino Sans GB'];
export const photos=['before','after','place'];
function validSlots(xs,plan){
 const cue=plan?.origin?.cue;
 const order=cue?plan.slots:baseSlots;
 return Array.isArray(xs)&&xs.length>=13&&xs.length<=20&&
  (!cue||xs[cue.reveal-1]===12&&xs[1]===order[1])&&
  xs.every((n,i)=>baseSlots.includes(n)&&order.includes(n)&&(!i||order.indexOf(n)>order.indexOf(xs[i-1])))&&
  baseSlots.every(n=>eligibleCuts.includes(n)||xs.includes(n))&&[4,5,6].some(n=>xs.includes(n));
}
export function nextSlots(slots,cuts,plan){
 const remaining=slots.filter(n=>!cuts.includes(n));
 need(validSlots(slots,plan)&&unique(cuts)&&cuts.every(n=>eligibleCuts.includes(n)&&slots.includes(n))&&validSlots(remaining,plan)&&
  (plan?slots.every(n=>plan.slots.includes(n)):remaining.length>=15),'保留核心页、至少一页带出处的证据和最小篇幅');
 return remaining;
}
export function slotsOf(route){
 const slots=route.slides.map(s=>s.slot);
 if(slots.length===20 && slots.every(x=>x===undefined))return baseSlots;
 need(validSlots(slots,route.plan),'原始内容和实际页序不匹配');
 return slots;
}
export function realign(issues,from,to){
 return issues.flatMap(x=>{
  const slot=from[x.page-1],page=to.indexOf(slot)+1;
  need(page||x.level!=='P0','必改页不能通过删页消失');
  return page?[{...x,slot,page}]:[];
 });
}
export function applyDirection(slides,cuts,plan){
 const slots=slotsOf({slides,plan});
 const visible=nextSlots(slots,cuts.map(c=>c.slot),plan);
 const current=slides.map((s,i)=>({...s,slot:slots[i]})).filter(s=>visible.includes(s.slot));
 for(const c of cuts){
  const dest=current.find(s=>s.slot===c.into);
  need(dest&&c.why?.trim(),'删页须明确承接页与理由');
  // Preserve citations verbatim. Only factual material is transferred, never redundant
  // visual descriptions pointing to an image that no longer appears.
  const src=slides[slots.indexOf(c.slot)];
  if([4,5,6].includes(c.slot)||src.notes.includes('　补充依据　')){
   const facts=src.source?'　'+src.title+'。'+src.body:'';
   dest.notes+=[4,5,6].includes(c.slot)?'　补充依据　'+facts+'　'+src.notes:src.notes.slice(src.notes.indexOf('　补充依据　'));
   need(dest.notes.length<=2800,'合并后的资料超出演讲备注容量');
  }
 }
 return current;
}
export function artSystems(designs,strategies){
 need(designs?.length===3&&strategies?.length===3&&unique(strategies.map(r=>r.id)),'缺少三案美术依据');
 const swatch=s=>{const hex=String(s).replace(/^#/,'').toUpperCase();need(/^[0-9A-F]{6}$/.test(hex),'色值须为六位十六进制');return hex};
 const luma=s=>[.2126,.7152,.0722].reduce((sum,coef,i)=>{
  const c=parseInt(s.slice(i*2,i*2+2),16)/255;
  return sum+coef*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 },0);
 const blend=(a,b,f)=>[0,2,4].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-f)+parseInt(b.slice(i,i+2),16)*f).toString(16).padStart(2,'0')).join('').toUpperCase();
 const contrast=(a,b)=>(Math.max(luma(a),luma(b))+.05)/(Math.min(luma(a),luma(b))+.05);
 need(new Set(designs.map(d=>d.font)).size>=2,'三案至少两种标题字体');
 for(const k of ['label','layout','photo','accent'])need(unique(designs.map(x=>k==='accent'?swatch(x[k]):x[k])),'三案请分别指定不同的 '+k);
 need(unique(designs.map(x=>x.rhythm.join())),'三案阅读节奏必须不同');
 return designs.map((d,i)=>{
  need([d.reason,d.label,d.lens,d.voice].every(x=>typeof x==='string'&&x.trim()&&x.length<=200),'核对每案独立依据、影像与叙述');
  need(typefaces.includes(d.font)&&photos.includes(d.photo)&&['left','right','inset','portrait','folio'].includes(d.layout),'封面、摄影或字体不可用');
  need([[d.margin,46,86],[d.ratio,43,60],[d.scale,62,108]].every(([v,m,M])=>Number.isInteger(v)&&v>=m&&v<=M),'核对边距、图文比例与标题大小');
  need(d.rhythm?.length===designRoles.length&&d.rhythm.every(s=>geometries.includes(s))&&new Set(d.rhythm).size>=4,'逐页布局须覆盖十三个内容位置，至少四种构图');
  let paper=swatch(d.paper),ink=swatch(d.ink),accent=swatch(d.accent);
  if(luma(paper)<.72) paper=blend(paper,'FFFFFF',.8);
  if(luma(ink)>.07) ink=blend(ink,'000000',.8);
  need(contrast(paper,ink)>=5,'正文前景与底色反差不足');
  // If an intermediate brand colour has no readable text, move it minimally.
  const darkOnAccent=contrast(ink,accent)>contrast(paper,accent);
  for(let n=0;contrast(darkOnAccent?ink:paper,accent)<4.6&&n<20;n++)
   accent=blend(accent,darkOnAccent?paper:ink,.08);
  const design={ink,paper,accent,darkOnAccent,scale:d.scale,ratio:d.ratio,margin:d.margin,layout:d.layout,
    rhythm:Object.fromEntries(designRoles.map((n,k)=>[n,d.rhythm[k]]))};
  return {id:'project',strategyId:strategies[i].id,label:d.label,basis:d.reason,lens:d.lens,voice:d.voice,font:d.font,photo:d.photo,design};
 });
}
export const directorScope=(log,d)=>sha([log.pptx,log.sha256,log.pages,log.slots,log.previews,log.identity,log.fingerprints,log.issues,...(log.appeals?[log.appeals]:[]),
 d.round,d.receipt,...(d.openingRead?[d.openingRead]:[]),d.thesis,d.cuts,d.retakes,d.reframe,d.edits,d.hold,d.ready,...(log.plan?[log.plan,d.advice,d.proofs,d.block]:[])]);
export function directorEvidence(log,round){
 const d=log.director;
 if(!d?.receipt?.requestId||!d.receipt.model||!d.receipt.inputPacketHash||!d.thesis||!log.identity||
    d.round!==round||!validSlots(log.slots,log.plan)||d.scope!==directorScope(log,d))return false;
 try{
  if(d.openingRead){
   const {result,receipt,inputs,sha256}=d.openingRead;
   const leading=log.previews.slice(0,log.slots.indexOf(12));
   if(!log.plan?.origin?.cue||!result.seen.trim()||!result.expected.trim()||sha(result)!==sha256||
      JSON.stringify(leading)!==JSON.stringify(inputs)||!receipt.requestId||!receipt.inputPacketHash||
      !receipt.model||receipt.images!==inputs.length||receipt.requestId===d.receipt.requestId)return false;
  }
  const keep=nextSlots(log.slots,d.cuts.map(c=>c.slot),log.plan);
  return d.cuts.every(c=>keep.includes(c.into)&&c.why?.trim())&&
   d.retakes.every(s=>keep.includes(s.slot)&&mayRetake(log.plan,s.slot)&&s.prompt?.trim())&&
   d.edits.every(e=>keep.includes(e.slot))&&d.reframe.every(n=>keep.includes(n)&&posterDetails(log.plan).includes(n))&&
   (!d.ready||!(d.hold||d.cuts.length||d.edits.length||d.retakes.length||d.reframe.length));
 }catch{return false}
}
export const bookIdentity=r=>sha([r.copyId,r.kv,r.direction,r.commerce,r.composition,r.photographs??[],...(r.plan?[r.plan]:[])]);

export function stablePage(s,composition,images){
 const values=[s.title,s.body,s.notes.split('　补充依据　')[0]];
 if(s.source)values.push(s.source);
 return {source:sha(s.source??''),art:sha([composition?.images,images.map(x=>x.sha256)]),title:sha(values[0]),body:sha(values[1]),notes:sha(values[2]),text:sha(values),
   page:sha([values,composition,images.map(x=>x.sha256)])};
}
