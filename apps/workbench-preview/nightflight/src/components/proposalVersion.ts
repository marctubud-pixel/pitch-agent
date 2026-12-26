import {safeURL, type CreativeTeam, type Project, type TeamRoute} from '../live';

const roles = {A:'创意主推', B:'备选一', C:'备选二'};
const results = {ready:'复验通过', revise:'待精修', hold:'上游待核', limit:'修订已到上限', failed:'补拍待核'};

export function routeStatus(team:CreativeTeam, key:string) {
  const review=team.audit?.byRoute?.[key];
  return review ? results[review.state] : '';
}

export function reviewItems(team:CreativeTeam,route:TeamRoute) {
  const reviews=(team.audit?.reports||[]).filter(row=>row.key.startsWith(route.key+'　'));
  const issues=reviews.flatMap(row=>row.issues.map(text=>{
    const match=/^P(\d+)　(必改 · )?/u.exec(text);
    return {role:row.role, text:text.slice(match?.[0].length || 0),page:Number(match?.[1]||0),required:!!match?.[2]};
  }));
  const pages=Array.from(new Set(issues.filter(i=>i.required).map(i=>i.page))).sort((a,b)=>a-b);
  return {reviews,pages,issues};
}

// A route identifies a creative direction. Only its exact file can inherit a decision.
export function proposalVersion(p:Project,book:TeamRoute) {
  const {focus,delivery,creativeTeam:team}=p;
  const original=team?.routes?.find(r=>r.key===book.key);
  const selected=focus?.result?.book??original;
  const current=!!book.pptx && focus?.key===book.key && selected?.key===book.key && selected.pptx===book.pptx;
  const role=!focus ? roles[book.key] : current ? '当前稿' : focus.key===book.key ? '原稿' : '备选稿';
  const info=(status:string,warning=false)=>({role,status,current,warning});
  if(delivery?.state==='stale')return info('原件待核对',true);
  if(delivery?.state==='unverified')return info('待重新核验',true);
  if(!book.pptx)return info('待排版');
  const file=p.artifacts.find(a=>a.kind==='pptx' && a.name===book.pptx);
  if(!file?.url?.trim() || !safeURL(file.url))return info('原件待核对',true);
  if(current && focus.state!=='locked'){
    if(focus.state==='pending')return p.status==='failed'?info('修改中断',true):info('修改中');
    if(focus.state==='blocked')return info('有待处理项',true);
    if(focus.result && focus.state==='accepted' && delivery?.state==='accepted' && delivery.cleared)return info('已定稿');
    if(focus.result && focus.state==='review' && delivery?.state==='review')return info('复验通过 · 待你确认');
    return info('待重新核验',true);
  }
  if(!team || original?.pptx!==book.pptx)return info('待核验');
  const required=reviewItems(team,book).pages.length;
  if(required)return info(required+' 页必改',true);
  const review=team.audit?.byRoute?.[book.key];
  if(review && review.state!=='ready')return info(routeStatus(team,book.key),true);
  if(!focus && delivery?.state==='accepted' && delivery.cleared)return info('三案已验收');
  if(!focus && delivery?.state==='review')return info('复验通过 · 待你验收');
  if(review?.state==='ready')return info(current?'复验通过 · 待意见':'复验通过 · 未定稿');
  return info(p.stage==='final' && p.status==='running'?'终审中':'待核验');
}

// Start with the actual inventory, never a filename inferred from the route letter.
export function proposalFiles(p:Project) {
  const routes=p.fullProposal ? p.creativeTeam?.routes : undefined;
  const revised=p.focus?.result?.book;
  return p.artifacts.filter(a=>a.kind==='pptx').map(file=>{
    const book=routes && (revised?.pptx===file.name ? revised : routes.find(r=>r.pptx===file.name));
    const version=book && proposalVersion(p,book);
    const current=version?.current??false;
    const label=book && version ? [book.key+' 案',version.role,version.status].join(' · ')
      : routes && p.focus && 'focusRound' in file ? '旧修订稿' : '';
    const url=file.url?.trim() && !(routes && p.delivery?.state==='stale') ? safeURL(file.url) : undefined;
    return {file,label,current,warning:version?.warning??false,url};
  }).sort((a,b)=>Number(b.current)-Number(a.current));
}
