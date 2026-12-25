// Optional copy and typography are separate from author decisions and mandatory fixes.
// Capture exact fields before asking an editor. The editor cannot add pages or fields.
import {createHash} from 'node:crypto';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fields=['title','body'];
const literals=s=>s.normalize('NFKC').match(/[a-zA-Z0-9]+(?:[.,]\d+)?(?:%|元|天|人|种|周|月|小时|分钟|倍|毫升|公斤|套|家)?|不承诺|不含|不能|不可|未验证|未必|没有|不|无|没|未|可能|假设|仅限|限定|受访|待核|样本|或许|建议/gu)??[];
function intactSentence(s,field){
 const pairs={'「':'」','“':'”','『':'』','（':'）','(':')','《':'》','【':'】','‘':'’'};
 const closing=Object.values(pairs),stack=[];
 for(const ch of s){
  if(Object.hasOwn(pairs,ch))stack.push(pairs[ch]);
  else if(closing.includes(ch)&&stack.pop()!==ch)return false;
 }
 if(stack.length||s.split('"').length%2===0||/[，、：:；;,.…—]$/u.test(s))return false;
 return field==='title'||[...s].length<50||/[！？。?!][”」』）]?$/u.test(s);
}
export function breaksFor(text,lines){
 if(!Array.isArray(lines)||lines.length<2||lines.length>6||
   lines.some(x=>typeof x!=='string'||!x||x.trim()!==x||/^[，、。；：！？」』）”！？,.!?:]|[「『（“]$|[\r\n]/u.test(x))||
   lines.join('')!==text)return;
 return lines;
}
// A position quoted by the reviewer can be executed without asking the
// writer to transcribe every character. Always split the approved string.
export function quotedWrap(text,rule){
 const first=rule.match(/首行(?:排|放|为)?[“「"]([^”」"]+)[”」"]/u)?.[1];
 const second=rule.match(/(?:次行|第二行)(?:排|放|为)?[“「"]([^”」"]+)[”」"]/u)?.[1];
 const group=s=>s.split(/(?<=[，。？！])/u).filter(Boolean);
 if(first&&second&&text.startsWith(first+second))
   return breaksFor(text,[first,second,...group(text.slice(first.length+second.length))]);
 const cut=rule.match(/在[“「"]([^”」"]+)[”」"](前|后)(?:换行|另起一行|另起一段|断行)/u);
 if(!cut||text.split(cut[1]).length!==2)return;
 const at=text.indexOf(cut[1])+(cut[2]==='后'?cut[1].length:0);
 if(!at||at>=text.length)return;
 const sections=[text.slice(0,at),text.slice(at)];
 return breaksFor(text,rule.includes('另起一段')?sections.flatMap(group):sections);
}
const norm=s=>s.normalize('NFKC').replace(/\s/gu,'');
function proposedField(s,x){
 if(x.operation==='text'&&x.from?.trim()){
   const hits=fields.filter(k=>s[k].includes(x.from));
   if(hits.length===1&&s[hits[0]].split(x.from).length===2)return hits[0];
 }
 if(x.operation!=='reflow'||x.role!=='craft')return;
 const clue=x.problem+' '+x.change;
 if(!/断行|换行|拆开|拆成两行|另起一段|另起一行|拆行|转行|分行|折行|孤字|跨行|行首|行尾|半句|拆成|末行|断句|成行|排在同一行|断在/u.test(clue))return;
 const quotes=Array.from(clue.matchAll(/[“「"]([^”」"]{2,})[”」"]/gu),m=>m[1].replace(/[／/]/gu,''));
 const hits=fields.filter(k=>quotes.some(t=>s[k].includes(t)));
 if(hits.length===1)return hits[0];
 if(/标题|题头|大字/u.test(clue)!==/正文|内文|小字/u.test(clue))return /标题|题头|大字/u.test(clue)?'title':'body';
}
// Preserve all copy except a single imprecise phrase whose replacement
// appears verbatim in the finding cited on that slide, not just in the review.
function sourceCorrection(s,x,findings){
 if(!findings?.length||!s.source||x.operation!=='text'||x.ground?.kind!=='事实'||
    x.quote?.length<8||!x.quote?.trim()||!/来源|原文|资料|引用|出处/u.test(x.problem+x.change))return;
 const cited=String(s.notes).split('　资料来源　')[1]?.split('　补充依据　')[0]?.split('　')??[];
 const row=findings.find(f=>cited.includes(f.url)&&f.source?.startsWith(s.source)&&f.conclusion?.includes(x.quote));
 if(!row)return;
 const phrases=[...new Set([...x.problem.matchAll(/[“「"]([^”」"]{2,24})[”」"]/gu)].map(m=>m[1]))];
 const old=phrases.filter(v=>x.from.includes(v)&&s.body.split(v).length===2&&!x.quote.includes(v));
 const exact=phrases.filter(v=>x.quote.includes(v)&&!s.body.includes(v));
 if(old.length!==1||exact.length!==1)return;
 const replacement=s.body.replace(old[0],()=>exact[0]);
 if([...replacement].length>52||String(literals(s.body))!==String(literals(replacement)))return;
 return {replacement,source:row.url};
}
export function revisitRoutes(record,routes,findings){
 if(record?.protocol!==3||record.round!==2||!record.refined||record.next||record.blocked!==false||
    routes?.length!==3||record.logs?.length!==3)return [];
 return routes.filter((route,i)=>{
   const log=record.logs[i];
   return route.pptx===log.pptx&&log.director?.ready&&!log.director.hold&&
     !log.issues.some(x=>x.level==='P0')&&remainingTargets(route,log,findings).length;
 }).map(r=>r.key);
}
export function remainingTargets(route,log,findings){
 return finishTargets(route,log.issues,{findings,priorWrites:log.finishReport});
}
export function finishTargets(route,issues,{request='',allowed=[],exclude=[],cuts=[],followUp,priorWrites,findings}={}){
 const groups=new Map();
 const narrow=/(只|仅|单独|不要|别动|其余|其他|其它|保持|照抄|原样|逐字|改为「|改成「|保留.{0,5}(?:标题|文案|文字|原文)|不改|不动|不变|不得|不许|锁住|第\s*[一二三四五六七八九十\d]+\s*页|[pP]\s*\d+)/u.test(request);
 for(const [index,x] of issues.entries()){
  const {page}=x,s=route.slides[page-1];
  if(!s||!Number.isInteger(page)||x.level!=='P1'||x.target!=='layout'||(x.impact==='production'&&x.operation!=='reflow')||
     !['craft','copy','logic'].includes(x.role)||x.slot&&x.slot!==s.slot||s.slot===10||cuts.includes(s.slot)||
     exclude.includes(page)||issues.some(y=>y.page===page&&y.level==='P0'))continue;
  const field=proposedField(s,x);
  if(!field)continue;
  const prior=(followUp??priorWrites)?.find(t=>t.page===page&&t.field===field);
  if(followUp&&!prior)continue;
  const owned=allowed.find(t=>t.page===page&&t.field===field);
  if((narrow&&!owned)||owned?.exact)continue;
  const rewrite=x.operation==='text';
  const bound=rewrite&&field==='body'&&[4,5,6].includes(s.slot)?sourceCorrection(s,x,findings):undefined;
  if(rewrite&&((page===1&&field==='title')||s.slot===17||(([4,5,6].includes(s.slot)||s.source)&&!bound)||
     /网址|事实待核|需核实|补数据|添加数据|更换主张|修改主标/u.test(x.change)))continue;
  const key=page+'/'+field;
  const t=groups.get(key)??{id:groups.size+1,page,slot:s.slot,field,prior:s[field],rewrite:false,flow:false,issues:[]};
  if(prior)t.avoid=prior.prior;
  if(bound)t.bound=bound;
  t.rewrite||=rewrite;t.flow||=!rewrite;
  t.issues.push(index);groups.set(key,t);
 }
 return [...groups.values()];
}
export function applyFinish(route,targets,edits){
 const slides=structuredClone(route.slides),changes=[];
 for(const t of targets){
   const {id,page,field,prior,slot}=t,s=slides[page-1];
   const options=edits.filter(e=>e.id===id);
   if(options.length!==1||s?.[field]!==prior||s.slot!==slot||!fields.includes(field))continue;
   const {after,lines}=options[0];
   if(!after||!intactSentence(after,field)||after!==after.trim()||after.replace(/\s+/gu,' ')!==after||[...after].length>(field==='title'?20:52)||
      /[：:；;\n\r<>]|https?|保证|绝对|已获|一定|必定|必然|肯定|百分百|免费|第一名|资料来源|补充依据|主推|备选|内部编号|复核|评审|融合稿|稿号|原稿\s*\d|方案\s*[ABC]\b/u.test(after))continue;
   if(t.bound&&after!==t.bound.replacement)continue;
   const next=t.rewrite?after:prior;
   if(t.avoid&&t.avoid!==t.prior&&next===t.avoid||!t.rewrite&&after!==prior||String(literals(prior))!==String(literals(next))||
      field==='title'&&slides.some((v,i)=>i!==page-1&&v.title===next))continue;
   const breaks=t.flow?breaksFor(next,lines):undefined;
   if(next===prior&&(!breaks||String(s.typeset?.[field])===String(breaks)))continue;
   s[field]=next;
   if(breaks)s.typeset={...s.typeset,[field]:breaks};
   else if(s.typeset)delete s.typeset[field];
   changes.push({page,slot,field,prior,next,...(breaks?{lines:breaks}:{}),issues:t.issues});
 }
 return {slides,changes};
}
// Page text comes from ppt/slides/*.xml. A requested wrap that did not fit
// is never recorded as a confirmed wrap.
export function finishReport(changes,native){
 return changes.map(c=>{
  const text=native[c.page-1]?.text?.map(norm)??[];
  const written=text.join('').includes(norm(c.next));
  const reflow=!c.lines||text.some((_,i)=>c.lines.every((line,j)=>text[i+j]===norm(line)));
  return {...c,written,reflow,ok:written&&reflow};
 });
}
export async function finishEdition(job,route,issues,options,read){
 const targets=finishTargets(route,issues,options);
 const orders=options.orders??[];
 if(!targets.length&&!orders.length)return;
 const specs=targets.map(t=>{
   const s=route.slides[t.page-1];
   const issuesHere=t.issues.map(i=>issues[i]);
   const requestedLines=t.flow&&!t.rewrite?quotedWrap(t.prior,issuesHere.map(i=>i.change).join(' ')):undefined;
   const x=issuesHere.length===1?issuesHere[0]:undefined;
   let shorter;
   if(options.priorWrites&&t.avoid&&t.rewrite&&!t.bound&&x?.role==='copy'&&x.from&&x.to?.trim()&&
      /缩短|精简|压缩/u.test(x.change)&&x.to.length<x.from.length&&t.prior.split(x.from).length===2){
     const next=t.prior.replace(x.from,()=>x.to);
     if(applyFinish(route,[t],[{id:t.id,after:next,lines:[]}]).changes.length)shorter=next;
   }
   return {...t,issues:issuesHere,requestedLines,shorter,limit:t.field==='title'?20:52,
     unchanged:literals(t.prior),context:[s.title,s.body,s.notes.split('　资料来源')[0].slice(0,270)]};
 });
 const schema={type:'object',required:['edits'],additionalProperties:false,properties:{edits:{type:'array',minItems:targets.length,maxItems:targets.length,items:{
   type:'object',additionalProperties:false,required:['id','after','lines'],properties:{
    id:{type:'integer',minimum:1,maximum:Math.max(1,targets.length)},after:{type:'string',maxLength:52},lines:{type:'array',maxItems:6,items:{type:'string',maxLength:52}}}}}}};
 if(orders.length){
   schema.required.push('photos');
   schema.properties.photos={type:'array',minItems:orders.length,maxItems:orders.length,items:{type:'object',additionalProperties:false,
     required:['slot','prompt'],properties:{slot:{type:'integer',enum:orders.map(o=>o.slot)},prompt:{type:'string',maxLength:320}}}};
 }
 const prompt=['你是收尾编辑。只处理已定位的建议。按 id 各交一条。after 是这个字段的完整定稿，用自然、短而明确的口语解决歧义。不要贴原建议的长句。保留产品动作和结果、专名、原有数字和限定词 unchanged 的顺序，不编造体验。保留原有揭晓顺序、叙事人称和购买理由。不能安全改则照抄原文。',
   'rewrite=false 只能原样抄写 prior。flow=false 时 lines 为空数组。flow=true 时按语义排每一行到 lines，不得添加斜杠或换行符。逐行拼接必须与 after 相同，标题一般两行，正文每行约 9 到 15 字。解决指定的断词，明确要求断行的位置优先。若同一字段有两种建议，先改文案再给新文断句。不要拆动作、量词、数字单位或专名。',
   ...(specs.some(t=>t.shorter)?['已精修但同句仍然偏长的字段已附上独立审读给出的 shorter，按原句位置缩短。after 仅填完整的 shorter，不要改写其他句子。若改变事实或原意则保留 prior。']:[]),
   ...(specs.some(t=>t.bound)?['资料页只允许使用原来源中逐字引用的短语。带 bound 的 after 必须完全照抄 bound.replacement，不能再改动其余字句。']:[]),
   ...(options.priorWrites?.length?['实页已写入前一轮修改，但复验仍指出具体问题。按当前问题重做，避免恢复到 avoid，解决断词时让指定词组完整出现在同一行。']:[]),
   ...(specs.some(t=>t.requestedLines)?['有 requestedLines 时，按给出的原文逐行填入 lines。过长的行可以继续拆短，已经指定的分界要保留。']:[]),
   ...(options.followUp?['只再精修已改过的字段。avoid 是不能退回的旧句。正文优先控制在 40 至 46 字，避开冒号和分号，句末标点和引号必须完整。采用直接对话时，可在完整的短句后直接接带引号的对话。不要裁掉句尾。']:[]),
   ...(orders.length?['另将每个补拍任务写成明确的摄影指令，返回 photos，slot 原样保留。写清哪一刻、谁在做什么、哪里接触。只有补拍没有文案时 edits 返回空数组。禁止修改主视觉。',JSON.stringify(orders.map(o=>({...o,body:route.slides.find(s=>s.slot===o.slot)?.body})))]:[]),
   JSON.stringify({brief:job.project.brief,feedback:options?.request,targets:specs})].join('\n');
 job.onEvent(route.key+' · '+[targets.length?'校对 '+targets.length+' 处措辞与断行':'',orders.length?'安排 '+orders.length+' 个补拍镜头':''].filter(Boolean).join('，')+'。');
 function validate(v){
  if(orders.length&&(v.photos?.length!==orders.length||orders.some(o=>v.photos.filter(f=>f.slot===o.slot&&f.prompt?.trim()).length!==1)))throw Error('每个已批准的镜头只交一条指令，不能改位置。');
  if(!Array.isArray(v.edits)||v.edits.length!==targets.length||!targets.every(t=>v.edits.filter(e=>e.id===t.id).length===1))throw Error('请按 id 每项提交一次。');
  for(const e of v.edits){
   const t=targets[e.id-1],requested=specs[e.id-1].requestedLines;
   if(specs[e.id-1].shorter&&e.after!==specs[e.id-1].shorter&&e.after!==t.prior)
     throw Error('请按对应项的 shorter 缩短已经指出的原句，不能替换其他句子。若不安全可保留原文。');
   if(t.bound&&e.after!==t.bound.replacement)throw Error('资料页只允许逐字写入 bound.replacement。');
   if(requested){
     const ends=e.lines.map((_,i)=>e.lines.slice(0,i+1).join(''));
     if(requested.some((_,i)=>!ends.includes(requested.slice(0,i+1).join(''))))
       throw Error('第 '+e.id+' 项未按指定位置换行，请保留 requestedLines 中的分界。');
   }
   if(e.after!==t.prior&&(!intactSentence(e.after,t.field)||/[：:；;]/u.test(e.after)))
     throw Error('第 '+e.id+' 项有断句、冒号、引号未闭合或达到上限被截断。请重新压缩整句，正文控制在 45 字之内，禁用冒号和分号，补齐引号与句号，不能改则照抄原文。');
   if(!e.after.trim()||[...e.after].length>(t.field==='title'?20:52)||(!t.rewrite&&e.after!==t.prior)||
       t.flow&&e.lines.length&&!breaksFor(e.after,e.lines))throw Error('第 '+e.id+' 项超长、越权或断行与原文不符。保留原句也可以。');
  }
  return v;
 }
 let answer;
 try{
   answer=await read(job,'finish-'+route.key+'-'+options.round,prompt,[],schema,validate);
 }catch(error){
   // A bad, optional wording suggestion must not discard approved copy or previous repairs.
   if(job.signal?.aborted||error.code!=='INVALID_STAGE_OUTPUT')throw error;
   const reason='建议精修未通过校验，保留原文和已完成的修改。';
   if(options.onSkip)options.onSkip(reason);
   else job.onEvent(route.key+' · '+reason);
   return;
 }
 const {trace,result}=answer;
 const {slides,changes}=applyFinish(route,targets,result.edits);
 return {slides,changes,targets,result,trace,before:digest(route.slides),...(orders.length?{orders}:{})};
}
