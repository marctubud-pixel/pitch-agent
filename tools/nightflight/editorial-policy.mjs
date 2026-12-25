import {createHash} from 'node:crypto';
export const reviewRule=[
 '整本比稿统一尺度。事实包括数据、限定、产品承诺、简报硬要求。逻辑仅指关键结论与证据冲突、无法执行或指标算错。画面仅指画错关键动作、文图相悖、遮挡或不可辨认。只有明确指出会让客户作出什么错误决定才是必改。严重错误一律报出。',
 '未标注假设的普遍性断言要查证。若洞察已在讲稿明确为假设，或测试口径、分母和失败条件在讲稿写清，不要求屏幕重印。待实测不当实绩。可读前提下的标题偏好、画面美化、换词、信息前移、建议补制作规格都属建议，不引发返工。',
 '复验始终读全册。待复核项仍不成立照报。沿用页上次已通过，必须提出新发现的具体矛盾证据才可重开，不得因个人审美或换页码推翻。重读页核对改动及其前后影响。'
].join('\n');
export const ruleId=createHash('sha256').update(reviewRule).digest('hex');
export const groundGuide='每项必改填写 kind（事实、逻辑、画面），harm 指具体误解或决策后果，quote 逐字短摘本页原文（总监改字必须选所改字段，图片问题可摘页标题），basis 补充独立证据。沿用页的 basis 必须逐字摘自简报、策略、讲稿或另一段可核原文，不加引号。若证据仅在图上，请用「画面」两字开头并写清方位和真实所见。未核到错误，仅有建议就按建议处理。';
export const kinds=['事实','逻辑','画面'];
export const groundFields={kind:{type:'string',enum:kinds},quote:{type:'string',maxLength:110},basis:{type:'string',maxLength:150},harm:{type:'string',maxLength:110}};
const norm=x=>String(x??'').normalize('NFKC').replace(/[\s“”‘’「」]/gu,'');
export function bindIssue(issue,slide){
 if(issue.level!=='P0'||!issue.ground)return issue;
 const fields=['title','body','notes','source'];
 const match=text=>fields.filter(k=>norm(text)&&norm(slide[k]).includes(norm(text)));
 let targets=match(issue.from);
 if(targets.length!==1)targets=match(issue.ground.quote);
 // A visual fault may be remedied by a change of framing. Other roles may
 // correct the corresponding caption. Never infer the whole page as a target.
 if(issue.ground.kind==='画面')targets=issue.operation==='text'?[...targets,'art']:['art'];
 return {...issue,targets};
}
function excerpts(x){
 if(typeof x==='string')return [x];
 if(x&&typeof x==='object')return Object.values(x).flatMap(excerpts);
 return [];
}
export function renewal(previous,slot,current,targets=['page']){
 const index=previous?.slots?.indexOf(slot)??-1;
 if(index<0||!current?.page)return '重读';
 if(targets.some(k=>current[k]!==previous.fingerprints?.[index]?.[k]))return '重读';
 return previous.issues.some(x=>x.level==='P0'&&x.slot===slot&&
   targets.some(k=>k==='page'||x.targets?.includes(k)||x.field===k))?'待复核':'沿用';
}
export function checkGround(g,slide,material,state,field){
 const quote=norm(g.quote),basis=norm(g.basis);
 const text=field?[slide[field]]:[slide.title,slide.body,slide.notes,slide.source,slide.printed];
 if(!kinds.includes(g.kind)||quote.length<2||!text.some(s=>norm(s).includes(quote))||norm(g.harm).length<4||basis.length<2)
   throw Error('必改要有分类、当前页对应字段的原话、核对依据和具体的误解后果。请核对「'+quote.slice(0,26)+'」');
 const visual=g.kind==='画面'&&/^画面.{7,}/u.test(basis)&&/[左右上下中前后边角侧部处内外]/u.test(basis);
 const independent=!quote.includes(basis)&&!basis.includes(quote)&&excerpts(material).some(text=>norm(text).includes(basis));
 if(state==='沿用'&&!visual&&!independent)
   throw Error('沿用页重开需独立的新实证。basis 须逐字摘取另一处冲突原文，或写明画面方位和矛盾实物。');
}
export function withGround(schema){
 const items=schema.properties.issues.items;
 const properties={...items.properties,ground:{type:'object',properties:groundFields,required:Object.keys(groundFields),additionalProperties:false}};
 return {...schema,properties:{issues:{...schema.properties.issues,items:{...items,properties,required:Object.keys(properties)}}}};
}

// An upstream, factual or director decision never belongs to the appeal panel.
// A page is reconsidered as a unit. Any unrefuted claim keeps all related tickets.
export function requireRouting(issues){
 for(const x of issues??[]){
  if(x.level==='P0'&&((x.operation==='hold')!==(x.target!=='layout')))
   throw Error('暂缓须指向上游责任，版式修改的责任填写 layout。请核对冲突的原票。');
 }
}
function disputable(x){
 return x.level==='P0'&&['logic','copy','craft'].includes(x.role)&&x.target==='layout'&&
  ['note','text','gallery','comparison','reflow','rhythm','shadows'].includes(x.operation)&&['画面','逻辑'].includes(x.ground?.kind)&&
  Number.isInteger(x.slot)&&![10,12,16,17].includes(x.slot);
}
export function inquiry(issues){
 return [...new Set(issues.filter(disputable).map(i=>i.page))].sort((a,b)=>a-b);
}
export const claimsAt=(raw,n)=>raw.filter(x=>x.page===n&&disputable(x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function resolveAppeals(book,proof,round,pages=inquiry(proof.raw)){
 const {raw,material,blind,judge}=proof;
 const need=ok=>{if(!ok)throw Error('复核意见与本轮实页或调用记录不符')};
 need(round===proof.round&&pages.length&&raw.every(x=>!disputable(x)||book.slots[x.page-1]===x.slot));
 const ids=new Set(book.receipts.map(x=>x.completionId).concat(book.director?.receipt?.requestId));
 const inputs=pages.map(n=>book.previews[n-1]);
 for(const {result,sha256,receipt:r,inputs:seen} of [blind,judge]){
  need(JSON.stringify(seen)===JSON.stringify(inputs));
  need(r.requestId&&!ids.has(r.requestId)&&r.model&&r.inputPacketHash&&r.images===pages.length&&
   sha256===digest(result)&&Object.keys(result).length===pages.length);
  ids.add(r.requestId);
 }
 need(blind.receipt.inputPacketHash!==judge.receipt.inputPacketHash);
 const clear=new Set();
 for(const n of pages){
  const key='P'+n,s=material[key],a=blind.result[key],b=judge.result[key];
  const lines=[s.title,s.body,s.notes];
  need(a&&b&&book.pages[n-1]===digest([...lines,book.previews[n-1]]));
  const exact=q=>q?.trim().length>=2&&lines.some(t=>t.includes(q));
  const items=claimsAt(raw,n);
  need([a,b].every(entry=>Object.keys(entry).length===items.length&&items.every((_,i)=>!!entry['T'+(i+1)])));
  const reversed=items.every((x,i)=>{
   const key='T'+(i+1),read=a[key],ruling=b[key];
   const original=norm(x.ground.quote);
   return original.length>=2&&lines.some(t=>norm(t).includes(original))&&
     read.match==='相符'&&ruling.decision==='撤回'&&exact(read.quote)&&exact(ruling.quote)&&
     read.observed?.trim().length>=8&&ruling.counter?.trim().length>=8;
  });
  if(reversed)clear.add(n);
 }
 return raw.filter(i=>!clear.has(i.page)||!disputable(i));
}
