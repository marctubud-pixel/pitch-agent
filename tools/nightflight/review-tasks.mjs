import {finishTargets} from './finish-edits.mjs';
import {suggestedShots} from './full-contract.mjs';

// A revision requested after review must use the latest saved edition.
// Unrelated requests, partial instructions and unknown review items go through
// regular planning. Prior feedback is never replaced by generated instructions.
export function reviewTasks(text,route,log){
 const command=text.replace(/[\s。！，、,]/gu,'');
 if(!/^(?:请)?(?:直接|自动)?(?:修复|处理|修正)(?:全部|所有)?(?:上次|本轮)?终审(?:发现)?的?(?:全部|所有|\d+个)?(?:优化)?建议(?:该重新生图的就重新生图|允许内页补拍|含内页补拍)?(?:主视觉保留|保留主视觉)?$/u.test(command)||
    !log?.director?.ready||log.director.hold||log.issues.some(i=>i.level==='P0'))return;
 const items=[];
 const quote=s=>'「'+s.replace(/「/gu,'“').replace(/」/gu,'”').replace(/[\r\n]/gu,' ')+'」';
 for(const t of finishTargets(route,log.issues)){
   const work=t.issues.map(i=>log.issues[i]);
   const group=t.field==='title'?'标题':'正文';
   const op=t.rewrite?'按终审建议精简措辞':'仅调断行，保留原文每一个字和标点';
   items.push({page:t.page,line:group+op+'。'+work.map(x=>quote(x.problem+' '+x.change)).join(' ')});
 }
 for(const r of suggestedShots(log,[],text))items.push({page:log.slots.indexOf(r.slot)+1,line:'重拍照片，保留本页原文。'+quote(r.why+' '+r.prompt)});
 if(!items.length||items.length>24)return;
 const n=command.match(/(\d+)个/);
 if(n&&Number(n[1])!==items.length)return;
 return [text,...items.sort((a,b)=>a.page-b.page).map((t,i)=>(i+1)+'. 第 '+t.page+' 页'+t.line)].join('\n');
}

export function automaticShots(log,request,plan){
 if(!log.director?.ready||plan.some(o=>o.targets.some(t=>t.field==='photo'||t.field==='fit')))return [];
 if(/其余|其他(?:都|不|保持)|其它|只许|别动|原样|不动|不改图|(?:只|仅)(?:想|需|要|改|动)|(?:保留|保持)(?:全部|所有|原有)?(?:原图|配图|图像|旧图|照片|插画|图片)|(?:图像|照片|图片|原图|配图).{0,4}(?:保留|锁住|不变|不动|不改)/u.test(request))return [];
 if(/第\s*[一二三四五六七八九十\d]+\s*页|[pP]\s*\d+/u.test(request))return [];
 return suggestedShots(log,[],request);
}

import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function photoProof(finish,before,after){
 const {orders,photography:photos}=finish;
 const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 if(!orders?.length)return !photos&&same(before.photographs,after.photographs);
 const last=photos?.reads?.at(-1),original=before.plan?.origin?.images?.[0];
 if(!original||!last?.trace?.calls?.[0]?.requestId||last.trace.inputs?.[0]!==original||
   last.trace.sha256!==hash(last.result)||last.changed.length!==orders.length||
   photos.embedded?.length!==orders.length||photos.shots?.length!==orders.length||
   finish.result.photos?.length!==orders.length)return false;
 const changed=orders.map(o=>o.slot);
 const retained=b=>(b.photographs??[]).filter(s=>!changed.includes(s.slot));
 if(!same(retained(before),retained(after))||new Set(changed).size!==changed.length)return false;
 return changed.every(slot=>{
   const page=after.slides.findIndex(s=>s.slot===slot)+1;
   const actual=after.photographs.filter(v=>v.slot===slot);
   const digest=actual[0]?.sha256,seen=last.result['view'+slot],shot=photos.shots.find(s=>s.slot===slot);
   return page>0&&last.changed.includes(slot)&&actual.length===1&&digest&&
     !before.photographs?.some(v=>v.sha256===digest)&&finish.result.photos.some(s=>s.slot===slot&&s.prompt?.trim())&&
     photos.embedded.some(s=>s.slot===slot&&s.page===page&&s.digest===digest)&&
     shot?.sha256===digest&&shot.original===original&&shot.calls?.[0]?.requestId&&
     last.trace.inputs.includes(digest)&&last.images.some(im=>same(im,shot))&&seen?.seen?.trim()&&seen.repair==='';
 });
}
