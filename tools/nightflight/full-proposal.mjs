import {hasReviewCopy} from './client-copy.mjs';
import {selectedDecision} from './brand-memory.mjs';
import {readDecision} from './decision-insight.mjs';
import {slotsOf} from './whole-book.mjs';
import {designBooks} from './book-director.mjs';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runCreativeTeamAI} from './creative-team-ai.mjs';
import {originalName,fusionName} from './creative-team-publication.mjs';
import {macroResearchGaps} from './auto-pipeline.mjs';
import {fullLength,fullIntact} from './full-contract.mjs';
export {fullLength,fullIntact};

import {bindRoutes,validateHandoff} from './route-strategy.mjs';
import {planShoot,shootBook} from './storyboard.mjs';
import {makePhotos} from './full-photos.mjs';
export {record};
const hash=data=>createHash('sha256').update(data).digest('hex');
const assert=(ok,text)=>{if(!ok) throw Error(text)};
const clean=s=>typeof s==='string' && s.trim();
const unique=items=>new Set(items).size===items.length;
function record(name,obj) {
  const bytes=Buffer.from(typeof obj==='string'?obj:JSON.stringify(obj,null,2));
  return {name,bytes,kind:'text',sha256:hash(bytes)};
}
function getText(project,stage){
  const text=project.artifacts.findLast(f=>f.stage===stage && f.kind==='text')?.text;
  assert(clean(text),'未找到上游阶段稿 '+stage);
  return text;
}
export function projectEvidence(p) {
  const research=p.research;
  assert(research?.ready && !macroResearchGaps(research,p).length,'外部研究尚未覆盖市场、同类与人群，需补查后再选稿');
  const findings=['market','audience','competitor'].flatMap(subject=>{
    const facts=research.findings.filter(f=>f.subject===subject && !f.visualOnly && /^https?:\/\//.test(f.url) &&
      [f.source,f.evidence,f.conclusion,f.implication].every(clean));
    assert(facts.length,'研究缺少可回查的外部来源 '+subject);
    return facts.slice(0,3).map(({source,url,conclusion,implication,boundary,year})=>({source,url,conclusion,implication,boundary,year,subject}));
  });
  const strategy=getText(p,'strategy');
  const section=key=>strategy.split('## '+key)[1]?.split('## ')[0].trim();
  const directions=p.copyReview?.draft?.directions;
  assert(p.directions?.length===3 && directions?.length===3 && directions.every((d,i)=>clean(d.main) && d.name===p.directions[i]),'请先交接本次三组文案');
  const study=selectedDecision(readDecision(research.decisionStudy,p));
  const routes=p.strategicRoutes||p.strategyChecks?.[1]?.routesHash ? validateHandoff(p,p.research.findings,study?.opportunity) : undefined;
  return {routes,...(study?{consumerDecision:study}:{}),task:getText(p,'brief').slice(0,1400),findings,insight:study?.design?.offer.front||(study?.brand && (section('人群洞察')||study.brand.decision.reason))||study?.choice||section('人群洞察')||findings.find(f=>f.subject==='audience').implication,
    strategy:section('核心策略')||strategy.slice(0,300),proposition:section('核心主张'),measure:section('衡量方式'),
    directions:directions.map(({id,main,name,secondary,claim,mechanism})=>({id,main,name,secondary,claim,mechanism})),
    recommendation:p.copyReview.recommendation,feedback:p.feedback?.map(f=>f.text),
    ...(p.feedback?.some(f=>f.source&&f.source!=='user')?
      {userFeedback:p.feedback.filter(f=>!f.source||f.source==='user').map(f=>f.text)}:{})};
}
export function routeInputs(team){
  const {decision:d,reviews}=team;
  assert(d && d.backups?.length===2 && [d.main,...d.backups].every(id=>/^(0[1-9]|10)$/.test(id)) &&
    unique([d.main,...d.backups]) && reviews?.length===2 && reviews.every(r=>['fusion','original'].includes(r.pick)),'主备必须独立且经过双重复核');
  return [reviews.every(r=>r.pick==='fusion')?'fusion':d.main,...d.backups];
}
export function validatePages(slides,plan){
  assert(Array.isArray(slides)&&slotsOf({slides,plan}).length===slides.length,'整本页数不足');
  const theme=slides.find(s=>s.slot===10)??slides[9];
  const echo=slides.at(-1)?.title===theme?.title && slides.at(-1)?.body!==theme?.body;
  assert(unique((echo?slides.slice(0,-1):slides).map(s=>s.title)),'请删掉重复的标题');
  for(const [i,page] of slides.entries()){
    assert(![page.title,page.body,page.notes].some(hasReviewCopy),'第'+(i+1)+'页含内部质检提示，请保留事实限定并删去补证指令');
    assert([page.title,page.body,page.notes].every(clean)&&[...page.title].length<=20 && [...page.body].length<=52 &&
      !/内部编号|主推|备选|选稿|复核|评审|融合稿|稿号|原稿\s*\d|方案\s*[ABC]\b/u.test(page.title+page.body+page.notes),'第'+(i+1)+'页缺少正文、讲稿或含内部流程字样');
  }
}
async function visual(job,library){
  const {project,dir,checkpointDir,signal,onEvent}=job;
  const upstream=projectEvidence(project);
  const uploads=(project.attachments||[]).filter(f=>/\.(png|jpe?g|webp)$/i.test(f.name));
  if(project.kvSprint){
    const run=await runCreativeTeamAI({brief:project.brief,upstream,uploads,dir,checkpointDir,signal,
      execute:job.executeKV,onEvent:e=>onEvent(e.text),explore:true,includeScenes:'board',stopAfter:'shortlist'});
    const files=run.concepts.map(({id,sha256,path})=>({name:'KV-'+id+'.png',kind:'image',sha256,path}));
    assert(files.length===10 && unique(files.map(f=>f.sha256)),'十稿原件缺失或有重复');
    const {shortlist,votes,frameReview,search,receipts}=run;
    files.push(record('十稿建议.json',{shortlist,votes,concepts:run.concepts.map(({id,title,idea,prompt,sha256})=>({id,title,idea,prompt,sha256})),
      frameReview,search,receipts}));
    return {files,team:{progress:'10 张 KV 已完成。请先看图，按需展开选稿建议。'}};
  }
  let art;
  const projectArt=async(images,plans)=>{
    art=await designBooks(job,images,plans);
    return art.result;
  };
  const result=await runCreativeTeamAI({projectArt,brief:project.brief,upstream,library,uploads,dir,checkpointDir,signal,onEvent:e=>onEvent(e.text),includeScenes:upstream.routes&&!library?'board':true,stopAfter:'visual'});
  const {brand,product,concepts,votes,decision,fusion,reviews,scenes,receipts}=result;
  const files=[];
  function image(name,source){files.push({name,kind:'image',path:source.path,sha256:source.sha256});return name;}
  const candidates=concepts.map(c=>({id:c.id,title:c.title,idea:c.idea,file:image(originalName(c.id),c)}));
  const team={version:2,identity:{brand,product},insight:upstream.insight,strategy:upstream.strategy,candidates,
    brand:votes[0],shopper:votes[1],decision,fusion:image(fusionName,fusion),reviews,reused:!!library,
    progress:'十稿已对读，主推和两个备选进入整本提案。'};
  routeInputs(team);
  if(upstream.routes){
    team.commerce=bindRoutes(team,upstream.routes);
    team.candidates.forEach((c,i)=>{c.strategyId=upstream.routes[i<3?0:i<6?1:2].id});
  }
  image('媒介底图.png',scenes.board);
  if(!upstream.routes){
    image('使用场景.png',scenes.user);image('产品细节.png',scenes.product);
  }
  assert(files.length===(upstream.routes?12:14)&&unique(files.map(f=>f.sha256)),'本次选稿素材不全或有重复');
  const refs=routeInputs(team).map(id=>id==='fusion'?fusion:concepts.find(c=>c.id===id));
  if(team.commerce){
    art??=await designBooks(job,refs,team.commerce);
    team.artSystems=art.result;
    team.version=3;
    receipts.push(art.trace);
  }
  const photos=[];
  if(team.artSystems&&team.commerce){
    team.photoBooks=true;
    const shoot=team.storyboard=await planShoot(job,refs,team.commerce,team.artSystems);
    for(const [i,book] of shoot.books.entries()){
      photos.push(...await shootBook(job,book,refs[i],team.commerce,team.artSystems));
    }
  }else{
    const book=undefined;
    const batch=await makePhotos({book,dir,checkpointDir,signal,brief:project.brief,ref:scenes.product,refs,strategies:team.commerce,art:team.artSystems,onEvent});
    photos.push(...batch);
  }
  for(const {receipt,...file} of photos){files.push(file);receipts.push(receipt)}
  assert(unique(files.map(f=>f.sha256)),'使用和接触场景不可重复');
  files.push(record('创意选稿记录.json',{team,receipts,upstream,frameReview:result.frameReview,prompts:concepts.map(({id,prompt})=>({id,prompt})),outputs:files.map(({name,sha256})=>({name,sha256}))}));
  return {files,team};
}
export async function runFullStage(job,library){
  assert(job.project.fullProposal && job.project.mode==='auto' && job.project.proposalKind==='kv','当前项目不适用三套比稿');
  job.signal.throwIfAborted();
  assert(!job.project.kvSprint || job.stage==='visual','十稿试选只交付 KV，不继续排版');
  const work={visual,layout:async job=>(await import('./full-layout.mjs')).layout(job),
    final:async job=>(await import('./full-review.mjs')).final(job)}[job.stage];
  assert(work,'只在视觉、排版与终审接入创意团队');
  return {stage:job.stage,...await work(job,library)};
}
