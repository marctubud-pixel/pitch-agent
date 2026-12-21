import {studyHandoff,checkStudy,validActivity,confirmedStudy} from './study-repair.mjs';
import {automaticShots,photoProof} from './review-tasks.mjs';
import {screenPacket,readProjected,onScreenRule} from './screen-insight.mjs';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {finishEdition,applyFinish,finishReport,quotedWrap} from './finish-edits.mjs';
import {reflowOf,finishScope,acceptPolish,repairTargets,insightPages,ensure,digestOf,parts,constrain,splitNotes,fields,applyEdits,checkScope,checkAnswers} from './focus-contract.mjs';
import {mayRetake,posterDetails} from './whole-book.mjs';
import {projectEvidence,record,validatePages} from './full-proposal.mjs';
import {readWithReceipt} from './book-director.mjs';
import {renderBooks} from './full-layout.mjs';
import {editionTool} from './final-review.mjs';
import {final} from './full-review.mjs';
import {refineShots} from './storyboard.mjs';

const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const choice=(...values)=>({type:'string',enum:values});
const integer=maximum=>({type:'integer',minimum:1,maximum});
const text=maxLength=>({type:'string',maxLength});
const list=(items,minItems,maxItems=minItems)=>({type:'array',items,minItems,maxItems});
const sha=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
const pageList=r=>r.slides.map(({slot,title,body,notes,source},i)=>({page:i+1,title,body,notes:splitNotes(notes)[0],source,
 photo:mayRetake(r.plan,slot),fit:posterDetails(r.plan).includes(slot)&&!r.fullViews?.includes(slot)}));
const prompts={
  insight:'你是策略编辑。仅从本案已有材料、简报与意见提炼一条最能解释为何改变原有选择的洞察。ordinary 还原现有选择在哪些时刻已经够好。moment 找出消费者在乎的一个很小、具体且适合与人讲述的瞬间。basis 从简报逐字连续摘取形成差别的产品事实。value 讲清为什么值得为这个瞬间花钱、付出代价，换成别的产品为何很难做到。boundary 写出限制和有待验证之处。每项用 80 字内的完整短句，ordinary 同时讲明特定场景下原有做法的局限。不要复述功能和技术参数充当体验。不要虚构访谈和产品保证。',
  plan:'你是提案制片人。若有 previousReview，它列出提案人明确要求修正的终审意见。只需在正文和讲稿把验证口径与推论收回到原定目标，保留原策略和主视觉，不是更换策略，不要误报为越权。已有承载洞察和价值的两页时，只更新这两页的正文及要求同步的讲稿，不改其他页面的创意介绍。给出的实页指示优先，分别列出每条明确要求的 body 和 notes。只核对保留的海报用 keep。按 items 原顺序逐条圈定实页和字段，每条一个 index，从 1 开始。全文前后限制对所有条适用。不要执行改写。针对加深消费洞察、体验差异、改用理由的意见，优先圈定承载原有选择与用户动机、价值兑现的最少几处正文，不得仅改备注或反问。若要求同步讲稿，标记对应 notes。先看 sequence.reveal 标注的实页。比较体验时，选择能在揭晓之前呈现原有做法局限的正文和能在揭晓时呈现体验兑现的正文，优先动原有洞察与完整主视觉旁的解说，保留转场页悬念。不要顺带扩写无关页的产品说明、资料页或封面。保持主视觉即海报原件不变。如果指定了另一套方案，所有条目都记为 clarify。mode=edit 只列实际需要修改的字段，keep 是仅核对不改，clarify 是有歧义、越权或做不到。后两种 targets 留空。title 标题、body 正文、notes 讲稿，讲稿仅在明确或同步要求时修改，留意末句作用范围。一次最多重拍两张，超出时写明范围并设为 clarify。只在明确要求补拍且该页 photo=true 时用 photo，fit=true 时可用 fit 恢复完整海报。不能换方案、策略、原海报、页序、增删页、改事实、来源、全局版式。含多处的一条列全 targets。重复字段在第一处列一次，其他作为核对项。why 给可验证的完成标准，越界须具体说明。',
  edit:'你是独立提案编辑。如果顾客给出了一个已经能解决问题的替代做法，先承认它合理。找到这种做法依赖什么，哪一个真实动作会令这个条件消失，消费者又要付出什么麻烦。让正文说出这一刻和新体验。保留选定方案的利益，不把另一套的主题和口号搬过来。用自然的使用者口语，不能编出访谈、卫生风险、额外性能或百分比。在讲稿写清哪些人用原办法就够了，以及怎样靠行为检验换购动机，区分假设和结论。针对验证问题，使用 previousReview 中的原策略。不要修改产品卖点或引入另一种利益来比较。明确哪一个变量改变、什么保持一致、唯一可以推断什么、不能推断什么。写清实际行为、同一时段去重的分子分母、无差别怎样处理。只能衡量完成的动作，不能解释动机。注意实际导出讲稿不使用分号。只填入 work 中的各字段，每项一条，index 是意见编号。保留指定原句每一个字和标点，没要求变的词句照旧。只删尾缀时不要改写。标题至多20字、正文52字、讲稿700字，讲稿写完整口语句，系统另行保留所有原出处。photo 写横版摄影重拍要求，fit 写还原全图。不要写过程、编号、未经证实的新事实。注意简报中海报限字仅针对原海报。若有 decision，采用最有说服力的生活片段，把洞察中的一句好话放进屏幕正文。正文必须直接回答顾客的疑问。当要求比较时，正文写原办法在想要分享或完成某件事时具体哪里不够，和产品动作怎样让同一件事变得不同。观察者不能靠讲稿推断这些。实际页码早于 sequence.reveal 的各页，包括 notes，只写真实困境、愿望和已允许的线索，不能提前透露 story.hidden 或讲出答案。揭晓页的正文要讲清变化，保留个人感觉最具体的一句。不要把核心答案埋进讲稿。不要写空洞反问，不凭空添加产品能力或绝对化对比。存在复核反馈时只修 work 列出的字段，以 retry.last 的实际稿为起点，严格保留已改好的句子和用户原意。终审必改时先删无依据的承诺，再按简报写最小替代，切勿重写其他内容。',
  check:'你独立验收已导出的演示文稿。用户要求讲透洞察、购买动机或体验差异时，投影片正文必须让客户读到具体答案，只有反问或备注才给答案应判 fail。按用户整段原话和 items 逐条核对真实修改前后内容、投影及讲稿，检查有没有漏执行、改错页、违背原意或越权。以原话为准。integrity 是系统从原件和交付文件实测的 SHA-256 对照。另两案按整本和逐页文件核对，未改页按整张投影和原生内容核对，图片、配色、页序都有独立证据。相同指纹证明内容一致。图片顺序见 imageOrder。每条按原编号写结果和人能对照的证据，逐字指定的原句必须完全相同。无证据、含糊或未执行用 fail。另核对未编号的全局要求和覆盖完整性，有任何遗漏 covered=no 并写出 missing，否则填 yes 和空字符串。'
};
const ask=(job,id,data,images,schema,validate)=>readWithReceipt(job,'focus-'+id,prompts[id]+'\n'+JSON.stringify(data),images,schema,validate);

async function render(job,book,plan,edits,original,attempt,media,extra){
 const {project:p,signal,onEvent}=job;
 const {key,round,request}=p.focus,prefix='选定-'+key+'-'+round+'-';
 const draft=applyEdits(book,request,plan,edits);
 const ordered=extra?[extra.earlier,extra].filter(Boolean):[];
 const layoutOnly=edits.map(e=>reflowOf(book.slides[e.page-1],e,original.items[e.index-1])).filter(Boolean);
 const automatic=[...ordered.flatMap(e=>e.changes),...layoutOnly];
 for(const item of ordered){
   const corrected=applyFinish(draft,item.targets,item.result.edits);
   ensure(digestOf(corrected.changes)===digestOf(item.changes),'终审建议与对应原文不同版。');
   draft.slides=corrected.slides;
 }
 validatePages(draft.slides,draft.plan);
 const dir=await mkdtemp(join(job.dir,'revision-'));
 const paths=new Map(p.artifacts.map(a=>[a.name,a.path]));
 const file=n=>{ensure(paths.get(n),'缺少原件 '+n);return paths.get(n)};
 const files=[],retakes=edits.filter(e=>e.field==='photo').map(e=>({slot:draft.slides[e.page-1].slot,why:plan[e.index-1].why,prompt:e.value,...(original.previousReview?{source:'review-suggestion'}:{})}));
 if(extra?.orders?.length){
   ensure(!retakes.length,'不能覆盖提案人指定的补拍。');
   for(const task of extra.orders){
     const spec=extra.result.photos.find(t=>t.slot===task.slot);
     retakes.push({...task,prompt:task.prompt+'。'+spec.prompt});
     automatic.push({page:draft.slides.findIndex(s=>s.slot===task.slot)+1,field:'photo'});
   }
 }
 let photography;
 if(retakes.length){
   draft.history=[...(draft.history??[]),{retakes,round,from:book.slides.length,to:book.slides.length,cuts:[],thesis:'依选定稿意见重拍'}];
   const extraArt=extra?.orders?.length&&media.demo?.fresh||[];
   const cameraJob={...job,dir,project:{...p,artifacts:[...extraArt,...p.artifacts]}};
   const result=extra?.orders?.length?await refineShots(cameraJob,draft,{retakes},false,2)
     :media.shots??=await refineShots(cameraJob,draft,{retakes},false,2);
   if(extra?.orders?.length&&result.failed)throw Error('建议补拍未通过。'+result.failed.reason);
   ensure(!result.failed,result.failed?.reason);
   photography={reads:result.reads,shots:result.replacements.map(x=>x.receipt)};
   for(const shot of result.replacements){
     const name=prefix+shot.name;
     paths.set(name,shot.path);files.push({...shot,name});
     draft.photographs=[...(draft.photographs??[]).filter(x=>x.slot!==shot.slot),{slot:shot.slot,name,sha256:shot.sha256,round:2}];
   }
 }
 let activity;
 const activityName='活动示意-'+key+'.png';
 if(media.handoff&&book.plan?.origin?.camera&&!paths.has(activityName)){
   const page=book.slides.findIndex(s=>s.slot===18)+1;
   ensure(page&&(!retakes.length||extra?.orders?.length)&&!plan.some(o=>o.targets.some(t=>t.page===page)),'需单独核实活动页或摄影修改。');
   onEvent(key+' 案 · 核对原分镜要求的活动示意及邻接镜头。');
   const scene={...draft,history:[...(draft.history??[]),{retakes:[]}],photographs:draft.photographs??[]};
   const result=media.demo??=await refineShots({...job,dir},scene,{retakes:[]},true,2);
   ensure(!result.failed,result.failed?.reason);
   const art=result.fresh[0];
   ensure(art?.name===activityName&&result.fresh.length===1,'缺少本案活动示意。');
   activity={page,name:activityName,digest:art.sha256,reads:result.reads};
   paths.set(art.name,art.path);files.push(art);
   automatic.push({page,field:'photo'});
 }
 const team=structuredClone(p.creativeTeam),carried=new Map(),routes=[];
 const scripts=team.routes.map(r=>r.key===key?draft:r);
 for(const r of scripts){
   routes.push({id:r.key,name:r.kv,path:file(r.kv),sha256:await sha(file(r.kv))});
   if(r.key!==key)carried.set(r.key,await Promise.all([r.pptx,...r.slides.map(s=>s.preview)].map(async(name,i)=>({
     name,path:file(name),kind:i?'image':'pptx',sha256:await sha(file(name))}))));
 }
 const layoutName='逐页稿与编排记录.json';
 const {receipts}=JSON.parse(await readFile(file(layoutName)));
 const pub=await renderBooks({dir,signal,team,scripts,routes,context:projectEvidence(p),file,receipts,onEvent,refined:paths.has('活动示意-'+key+'.png'),carried});
 const next=pub.team.routes.find(r=>r.key===key);
 const fresh=new Map(pub.files.map(x=>[x.name,x]));
 const before=await Promise.all(book.slides.map(s=>sha(file(s.preview))));
 const after=next.slides.map(s=>fresh.get(s.preview).sha256);
 const changed=checkScope(book,next,plan,before,after,automatic);
 const publish=(name,alias)=>{
   const item=fresh.get(name);
   files.push({...item,name:alias});paths.set(alias,item.path);return alias;
 };
 next.pptx=publish(next.pptx,prefix+'提案.pptx');
 next.slides.forEach((s,i)=>{s.preview=publish(s.preview,prefix+'第'+(i+1)+'页.png')});
 const inspect=async b=>JSON.parse(await editionTool('inspect',file(b.pptx),[],signal));
 const [was,now]=await Promise.all([inspect(book),inspect(next)]);
 ensure(was.length===now.length&&was.length===book.slides.length,'实页数量改变。');
 for(const [i,page] of now.entries()){
   const norm=x=>x.normalize('NFKC').replace(/\s/gu,'');
   const row=next.slides[i];
   ensure([row.title,row.body].every(value=>norm(page.text.join('')).includes(norm(value)))&&
     norm(page.notes.join('')).includes(norm(row.notes)),'实页文字或备注没有写入原生 PPT。');
   const changes=[...plan.flatMap(o=>o.targets),...automatic].filter(t=>t.page===i+1).map(t=>t.field);
   for(const [field,permitted] of [['text',['title','body']],['notes',['notes']],['images',['photo','fit']]]){
     if(permitted.some(f=>changes.includes(f)))continue;
     // The first placement of the activity picture narrows its text box.
     // Only line boundaries may move. Every glyph and its order must match.
     if(field==='text'&&activity?.page===i+1)ensure(page.text.join('')===was[i].text.join(''),'活动页的原文字序发生变化。');
     else ensure(JSON.stringify(page[field])===JSON.stringify(was[i][field]),'PPT 第 '+(i+1)+' 页出现未授权的 '+field+' 变化。');
   }
 }
 if(activity){
   const row=now[activity.page-1];
   activity.embedded=row.images.find(im=>im.sha256===activity.digest)?.sha256;
   ensure(validActivity(activity,next),'活动示意、验图依据和投影片没有对应。');
 }
 const others=[];
 for(const [key,assets] of carried){
   const after=[];
   for(const a of assets){
     const output=fresh.get(a.name);
     ensure(output?.path===a.path && await sha(output.path)===a.sha256,'另案交付文件变化');
     after.push(output.sha256);
   }
   others.push({key,pages:assets.length-1,pptx:[assets[0].sha256,after[0]],
     previews:[digestOf(assets.slice(1).map(a=>a.sha256)),digestOf(after.slice(1))]});
 }
 const pair=(a,b)=>[digestOf(a),digestOf(b)];
 const signature=r=>r.slides.map(s=>s.slot);
 const lockedPages=book.slides.map((_,i)=>i).filter(i=>!changed.includes(i+1));
 const integrity={others,originalKV:[routes.find(r=>r.id===key).sha256,await sha(file(next.kv))],
   artDirection:pair(book.direction,next.direction),pageOrder:pair(signature(book),signature(next)),
   unchangedPages:lockedPages.map(i=>i+1),unchangedPreviews:pair(lockedPages.map(i=>before[i]),lockedPages.map(i=>after[i])),
   unchangedNative:pair(lockedPages.map(i=>was[i]),lockedPages.map(i=>now[i])),
   embeddedPictures:pair(was.map(s=>s.images),now.map(s=>s.images)),changedNotes:was.flatMap((s,i)=>digestOf(s.notes)===digestOf(now[i].notes)?[]:[i+1])};
 const images=[],imageOrder=[];
 for(const page of changed){
   const i=page-1;
   for(const [b,digests,label]of [[book,before,'前'],[next,after,'后']]){
     if(label==='前'&&changed.length>11)continue;
     imageOrder.push('第'+page+'页'+label);
     images.push({id:'view'+images.length,path:file(b.slides[i].preview),sha256:digests[i],mediaType:'image/png'});
   }
 }
 if(photography){
   photography.embedded=photography.shots.map(({slot,sha256})=>{
     const page=next.slides.findIndex(s=>s.slot===slot)+1;
     ensure(now[page-1]?.images.some(i=>i.sha256===sha256)&&!was[page-1].images.some(i=>i.sha256===sha256),'补拍与原生图像不匹配。');
     return {page,slot,digest:sha256};
   });
 }
 const lineChecks=finishReport(layoutOnly,now);
 ensure(lineChecks.every(c=>c.ok),'要求的断行未能写入实页，请按本页实际宽度分成较短的完整词组。');
 const checks=extra?finishReport(extra.changes,now):[];
 const summary={...original,...(lineChecks.length?{lineChecks}:{}),...(activity?{completion:'本案前次停在终审，原定现场示意图待补。本次按既有分镜完成原计划的活动内页。检查主视觉原图不变，其他图片不变。',activityPage:activity.page}:{}),...(extra?{automatic:checks,photoOrders:extra.orders,earlier:extra.earlier?.checks,rule:'photoOrders 是终审建议的定向补拍，要看重拍后确有对应的动作证据。除用户意见外，终审还可在不改变原意和保留要求的前提下消除歧义和美术断行。核对 automatic 的每项内容是否等义、无新增承诺、没有违反原要求，否则 covered=no。'}:{}),integrity,after:pageList(next),changed,imageOrder,native:changed.map(n=>({page:n,text:now[n-1].text,notes:now[n-1].notes}))};
 const verified=await ask(job,'check',summary,images,obj({covered:choice('yes','no'),missing:text(400),
  rows:list(obj({index:integer(plan.length),verdict:choice('pass','fail'),evidence:text(210)}),plan.length)}),v=>{
   checkAnswers(plan,v.rows);ensure(v.covered==='yes'?!v.missing.trim():v.missing.trim(),'未覆盖项需列明。');return v;
 });
 // The all-book manifest keeps the render names. These aliases live only inside
 // the review job. The durable proof below binds the published, unique names.
 const layout=join(dir,layoutName);
 await writeFile(layout,fresh.get(layoutName).bytes);
 const project={...p,creativeTeam:pub.team,artifacts:[{name:layoutName,path:layout},...files,...pub.files.filter(f=>f.path),...p.artifacts]};
 let study;
 if(media.handoff){
   onEvent(key+' 案 · 策略复核员独立检查实际试验页和收尾页。');
   study=await checkStudy(job,readWithReceipt,media.handoff,next,attempt);
 }
 return {files,book:next,integrity,changed,photography,lineChecks,verified,checks,activity,study,reviewJob:{...job,dir,project},attempt};
}

export async function reviseFocused(job){
 const {project:p,onEvent}=job;
 const f=p.focus,{key,round,request}=f,items=parts(request);
 const book=f.result?.book??p.creativeTeam.routes.find(r=>r.key===key);
 const reveal=book.slides.findIndex(s=>s.slot===12)+1;
 const sequence=reveal&&book.plan?.story?{reveal,story:book.plan.story}:undefined;
 const sourceReport=n=>JSON.parse(p.artifacts.find(a=>a.name===n)?.text||'{}');
 const initial=sourceReport('终审记录.json').logs?.find(l=>l.pptx===p.creativeTeam.routes.find(r=>r.key===key).pptx);
 const previous=f.result?.receipt?sourceReport(f.result.receipt):undefined;
 const latest=previous?.log??initial;
 const previousReview=/终审/u.test(request)&&latest?.issues?.length?
   {problems:latest.issues,strategy:book.commerce,hold:latest.director?.hold}:undefined;
 const data={key,brief:p.brief,request,items,before:pageList(book),sequence,previousReview};
 if(request.includes('仅调断行')){
   const pages=JSON.parse(await editionTool('inspect',p.artifacts.find(a=>a.name===book.pptx).path,[],job.signal));
   data.currentLines=pages.map((s,i)=>({page:i+1,lines:s.text}));
   data.automaticBreaks=items.map((line,i)=>{
     const page=Number(line.match(/第\s*(\d+)\s*页/u)?.[1]),s=book.slides[page-1];
     if(!s||!line.includes('仅调断行'))return;
     const lines=quotedWrap(line.includes('标题仅调断行')?s.title:s.body,line);
     return lines?{index:i+1,page,lines}:undefined;
   }).filter(Boolean);
   data.rules='automaticBreaks 中的项目已由排版引擎按指定位置断好，原文直接分行，不由模型改写，这几项只需给 value 填“按要求断行”。其他非断行类文案只允许单段文字，用句号分隔、不换行。若有新终审建议，忽略已经修复的旧试验问题。本轮对特定页的建议已获得授权，逐项仅改用户指定字段。仅调断行的项目属于 edit，目标为 body 或 title，不要改字，使用实际换行符给出逐行排好的完整 value；不允许反斜杠字面量。参考 currentLines 的现有实页行宽，逐字原样保留标点与用词。不要把两句粘在同一行，有引号中建议的断行就按建议。若指定后两行不变，就从 currentLines 照抄。获准重拍的项目仅选 photo，任务是让照片清晰表现指定的人物与物件动作，保留原文。';
 }
 const target={page:integer(book.slides.length),field:choice(...fields)},index=integer(items.length);
 onEvent('正在对照 '+key+' 案的实页，确认意见范围。');
 const scope=await ask(job,'plan',data,[],obj({plan:list(obj({index,mode:choice('edit','keep','clarify'),
   why:text(180),targets:list(obj(target),0,book.slides.length*fields.length)}),items.length)}),v=>constrain(book,request,v.plan));
 const plan=scope.result,work=plan.flatMap(o=>o.targets.map(t=>({...t,index:o.index})));
 const proof={pin:f.pin,key,round,request,plan,scope:scope.trace,attempts:[],prior:f.result?.sha256,book,changed:[],covered:false};
 const save=(rows,reason,files=[],state='blocked')=>{
   const itemsWithProof=items.map((text,i)=>({...rows[i],text,targets:plan[i].targets}));
   const report=record('意见验收-'+key+'-'+round+'.json',{...proof,items:itemsWithProof,reason,
     outputs:files.map(({name,sha256})=>({name,sha256}))});
   return {files:[...files,report],focus:{...f,state,result:{reason,book:proof.book,changed:proof.changed,items:itemsWithProof,receipt:report.name,sha256:report.sha256}}};
 };
 if(!work.length||plan.some(o=>o.mode==='clarify')){
   return save(plan.map(o=>({index:o.index,verdict:'fail',evidence:o.mode==='clarify'?o.why:'本轮未写入，原稿保持不变。'})),
     '请先确认修改范围。原稿和其他两案都没有改动。');
 }
 const report=sourceReport;
 const prior=[...p.artifacts].reverse().find(a=>a.name.startsWith('意见验收-'+key+'-')&&report(a.name).log);
 const originalAudit=initial;
 const original=prior?report(prior.name).log:originalAudit;
 ensure(original?.pptx===book.pptx&&original.sha256===await sha(p.artifacts.find(a=>a.name===book.pptx).path),'未找到上一版对应的整本审读。');
 const inherited=previous?.study&&confirmedStudy(previous.study,book)&&
   previous.log?.director?.ready&&previous.log.pptx===book.pptx&&previous.covered&&previous.items?.every(x=>x.verdict==='pass')&&
   previous.study.h.prior===originalAudit.sha256;
 if(inherited)proof.inheritedStudy={receipt:f.result.receipt,sha256:f.result.sha256};
 const handoff=!prior&&studyHandoff(originalAudit,book,request,plan);
 if(handoff)onEvent(key+' 案 · 按原策略复核已授权的试验结论和统计口径，主张、主视觉及保留项不动。');
 proof.upstream=handoff||inherited?'':originalAudit?.director?.hold||(!p.artifacts.some(a=>a.name==='活动示意-'+key+'.png')&&book.plan?.origin?.camera?
   '原稿尚未完成活动图复验，请回到三案原稿处理原有必改项。':'');
 proof.protocol=2;
 const pages=proof.screenPages=insightPages(book,request,plan);
 const insight=pages.length>0;
 const compare=proof.compare=insight&&pages.length>=2&&/差别|差异|不同|区别|替代|换用|为什么.{0,12}(?:还|换|买)/u.test(request);
 const direction=insight?{consumer:projectEvidence(p).consumerDecision,strategy:book.commerce,screenPages:pages}:undefined;
 if(insight){
   onEvent(key+' 案 · 从原有选择、改变的时刻和具体收益中提炼购买理由。');
   const picked=await ask(job,'insight',{...data,...direction},[],obj({
     ordinary:text(180),moment:text(210),basis:text(180),value:text(250),boundary:text(250)
   }),v=>{
     ensure(Object.values(v).every(x=>x.trim())&&v.basis.length>=4&&p.brief.includes(v.basis),'产品依据必须逐字摘自本案简报。');
     for(const [field,limit] of Object.entries({ordinary:180,moment:210,value:250,boundary:250})){
       const line=v[field].trim();
       ensure([...line].length<limit-1||/[。！？!?][”」』）]?$/u.test(line),'提炼文字在句中截断，请用完整短句收尾。');
     }
     return v;
   });
   proof.insight={result:picked.result,trace:picked.trace};
 }
 const media={handoff};
 const originalPass=await runRevisionPasses({book,request,plan,work,proof,original,
   edit:async(todo,retry,kept,attempt)=>{
     onEvent(key+' 案 · '+(retry?.kind==='final'?'按终审必改修正第 '+[...new Set(todo.map(t=>t.page))].join('、')+' 页':attempt===1?'按授权字段修改':'仅重做未通过项')+'，再核对导出的文件。');
     const packet={...data,plan,work:todo,retry,...(insight?{direction,decision:proof.insight.result,rule:onScreenRule}:{})};
     return ask(job,'edit',packet,[],obj({edits:list(obj({...target,index,value:text(700)}),todo.length)}),v=>{
       const edits=[...kept,...v.edits];
       verifyDelta(todo,v.edits,retry);
       validatePages(applyEdits(book,request,plan,edits).slides,book.plan);
       return edits;
     });
   },
   render:async(edits,attempt)=>{
     const trial=await render(job,book,plan,edits,data,attempt,media);
     if(insight){
       onEvent(key+' 案 · 隐去讲稿，核对观众能从正文读出的动机和收益。');
       const slides=screenPacket(pages.map(page=>({page,body:trial.book.slides[page-1].body})));
       const read=await readProjected(readWithReceipt,job,slides,attempt,compare);
       trial.reading={result:read.result,trace:read.trace,source:digestOf(slides)};
     }
     return trial;
   },
   review:async(trial,original,turn)=>{
     onEvent(key+' 案 · '+(turn===2?'意见核对结束':'已重排并重新核对全部意见')+'，独立复验逻辑、文案、美术和整本叙事。');
     return final(trial.reviewJob,{key,original,round:turn,study:trial.study});
   }
 });
 const {trial,review,gap}=await refineAccepted(job,book,data,proof,originalPass,media);
 const {verified,files}=trial;
 if(handoff){
   proof.study=trial.study;
   proof.activity=trial.activity;
   if(!trial.study?.passed)proof.upstream=trial.study?.result?.why||originalAudit.director.hold;
 }
 if(inherited&&!confirmedStudy(previous.study,trial.book))proof.upstream='原试验结论对应文字已变化，需按本版重新核实。';
 proof.integrity=trial.integrity;proof.changed=trial.changed;proof.book=trial.book;
 proof.verification=verified.trace;proof.covered=verified.result.covered==='yes';
 const {rows,missing}=verified.result;
 proof.log=review.log;proof.reports=review.reports;
 const unresolved=review.log.issues.filter(x=>x.level==='P0');
 const block=proof.upstream||unresolved[0]?.problem||review.log.director?.hold||(!review.log.director?.ready?'整本仍有必改项，详见审读记录。':'');
 const failure=rows.find(x=>x.verdict==='fail')?.evidence||missing||gap||block;
 return save(rows,failure?'尚未定稿。'+failure:key+' 案 '+items.length+' 条意见和整本复验均已通过，请确认。',files,failure?'blocked':'review');
}

const sameTarget=(a,b)=>a.field===b.field&&a.page===b.page&&a.index===b.index;
export function verifyDelta(todo,updates,retry){
 ensure(updates.length===todo.length&&todo.every(t=>updates.filter(e=>sameTarget(e,t)).length===1),'本轮每个目标必须按编号恰好返回一次。');
 if(!retry)return;
 const changed=updates.filter(e=>!retry.last.some(t=>sameTarget(e,t)&&t.value.trim()===e.value.trim()));
 if(retry.kind==='final')ensure(changed.length===todo.length,'请逐项修正终审退回的必改原句。');
 else {
   // Related pages are resubmitted for cross-checking. Require a real delta,
   // but only insist on specific indexes when the item reviewer failed them.
   const required=retry.issues?.length?retry.issues:retry.studyGap?[]:todo;
   ensure(changed.length&&required.every(t=>!todo.some(e=>e.index===t.index)||changed.some(e=>e.index===t.index)),
     '每条可编辑的未通过意见至少改进一处，已经合适的字段照上次填写。');
 }
}
export async function runRevisionPasses({book,request,plan,proof,work,original,edit,render,review}){
 let todo=work,prior=[],retry,previous=original,turn=1;
 const seen=new Set();
 for(let attempt=1;attempt<=3;attempt++){
   const update=await edit(todo,retry,prior,attempt);
   const edits=update.result;
   const trial=await render(edits,attempt);
   const {rows,covered,missing}=trial.verified.result;
   const entry={attempt,edits,write:update.trace,check:trial.verified.trace,reply:trial.verified.result,
     rows,covered,missing,photography:trial.photography,lineChecks:trial.lineChecks,reading:trial.reading,targets:todo,reason:retry?.kind??'request'};
   proof.attempts.push(entry);
   const gap=trial.study&&!trial.study.passed?trial.study.result.why:trial.reading?.result.judgment==='fail'?trial.reading.result.gap:'';
   const bad=rows.filter(x=>x.verdict==='fail');
   const text=t=>['title','body','notes'].includes(t.field);
   todo=work.filter(w=>text(w)&&(bad.some(x=>x.index===w.index)||(gap&&w.field==='body'&&proof.screenPages.includes(w.page))));
   const signature=digestOf(trial.book.slides.map(s=>[s.title,s.body,s.notes]));
   const repeat=seen.has(signature);
   seen.add(signature);
   const canRetry=attempt<3&&!repeat&&!proof.upstream;
   if(trial.study&&!trial.study.passed)todo=work.filter(w=>text(w)&&trial.study.h.entries.some(e=>e.page===w.page));
   if(canRetry&&todo.length){
     retry={kind:'feedback',missing,issues:bad,gap,last:edits,...(trial.study&&!trial.study.passed?{studyGap:true}:{})};
   }else{
     const audit=await review(trial,previous,++turn);
     const log=audit.log;
     const fixes=repairTargets(trial.book,request,plan,log);
     if(!canRetry||!fixes.length||bad.length||covered!=='yes'||gap)return {trial,review:audit,gap};
     entry.audit=log;
     previous=log;
     todo=fixes;
     retry={kind:'final',issues:log.issues.filter(x=>x.level==='P0'),last:edits};
   }
   prior=edits.filter(e=>!todo.some(t=>sameTarget(e,t)));
 }
 throw Error('未获取最终审读。');
}

// Stay within the two-retry budget. The last correction may only touch a
// field just polished and must not undo it. Publish only after the same
// client request, body-only read and independent whole-book checks all pass.
export async function refineAccepted(job,book,data,proof,originalPass,media={}){
 let accepted=originalPass;
 for(let i=proof.attempts.length;i<3;i++){
   const next=await refineOne(job,book,data,proof,accepted,media);
   if(next===accepted)return accepted;
   accepted=next;
   if(proof.finish?.orders?.length)break;
 }
 return accepted;
}
async function refineOne(job,book,data,proof,originalPass,media){
 const {trial:previous,review,gap}=originalPass;
 const {plan,request,screenPages,attempts}=proof;
 const log=review.log,last=attempts.at(-1);
 if(!log.director?.ready||log.director.hold||log.issues.some(x=>x.level==='P0')||gap||proof.upstream||
    last.covered!=='yes'||last.rows.some(x=>x.verdict!=='pass')||attempts.length>=3)return originalPass;
 const round=log.director.round+1;
 const reason=why=>{
   proof.finishSkipped={reason:why,round};
   job.onEvent('保留已通过版本。'+why);
   return originalPass;
 };
 try{
   const orders=automaticShots(log,request,plan);
   const extra=await finishEdition(job,previous.book,log.issues,{...finishScope(request,plan),orders,round,followUp:proof.finish?.changes,onSkip:reason},readWithReceipt);
   if(!extra)return originalPass;
   if(!extra.changes.length&&!extra.orders?.length)return reason('没有符合保留要求的改法。');
   extra.earlier=proof.finish;
   const trial=await render(job,book,plan,last.edits,data,attempts.length+(proof.finish?2:1),media,extra);
   const {result:reply,trace:check}=trial.verified;
   const {result,targets,changes,trace:write,before}=extra;
   const evidence={result,targets,changes,write,before,checks:trial.checks,reply,check};
   if(extra.orders?.length){
     Object.assign(evidence,{orders:extra.orders,photography:trial.photography});
     trial.photoVerified=photoProof(evidence,previous.book,trial.book);
     if(!trial.photoVerified)return reason('建议补拍未通过实图与原生页的对应检查。');
   }
   if(screenPages.length){
     const pages=screenPacket(screenPages.map(page=>({page,body:trial.book.slides[page-1].body})));
     const read=await readProjected(readWithReceipt,job,pages,'finish-'+round,proof.compare);
     evidence.reading=trial.reading={result:read.result,trace:read.trace,source:digestOf(pages)};
   }
   const fail=explanation=>{
     reason(explanation);
     proof.finishSkipped.evidence=evidence;
     return originalPass;
   };
   if((trial.study&&!trial.study.passed)||!acceptPolish(trial,log,screenPages.length))return fail('润色后原意见、实页或洞察未通过复验。');
   job.onEvent(book.key+' · 重新审读精修实页及整本叙事。');
   const audit=await final(trial.reviewJob,{key:book.key,original:log,round,study:trial.study});
   if(!acceptPolish(trial,audit.log,screenPages.length)){
     proof.revertedReview=audit.log;
     return fail('润色稿没有通过独立整本复验。');
   }
   // No new user round, no change to the original opinion, no implicit acceptance.
   proof.finish={...evidence,basis:previous.book,priorLog:log,earlier:proof.finish,...reply};
   return {trial,review:audit,gap:''};
 }catch(e){
   if(job.signal.aborted||e.name==='AbortError'||e.code==='ABORT_ERR')throw e;
   // Bad layout or an invalid optional edit cannot displace the approved candidate.
   if(!/建议补拍未通过|补拍与原生图像不匹配|版面容量|断行与原文|未授权字段|终审建议与|版心|渲染变化与意见|超出可用宽度|目标页|超过本页限字|标题正文超出|请删掉重复的标题/u.test(e.message))throw e;
   return reason(e.message.slice(0,160));
 }
}
