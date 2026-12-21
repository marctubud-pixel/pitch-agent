import {SelectedBook, FinishSummary} from './SelectedBook';
import {useState,type ReactNode} from 'react';
import {STAGES,STAGE_BY_ID} from '../data/project';
import type {StageId, BotStatus} from '../types';
import {phase,safeURL,canLock,type Project,type TeamRoute,type Commerce,type VisualIdea,type CreativeTeam} from '../live';
import type {Act} from './ChatPanel';
import {BotCard} from './Bot';
import {Icon} from './Icon';
import './ProposalDesk.css';

type Navigate=(stage:StageId, sub?:string)=>void;
const labels={A:'主推',B:'备选一',C:'备选二'};
const picture=(p:Project,file:string)=>safeURL(p.artifacts.find(a=>a.name===file && a.kind==='image')?.url ?? '');
export function titleOnly(c:{id:string;title:string}){
  return c.title.replace(new RegExp('^'+c.id+'[｜|　 .、·-]+','u'),'');
}
function summary(r:TeamRoute) {
  return r.commerce?.choice || r.why.split(/(?<=[。！？])/u)[0];
}
const ideaRows:[string,keyof VisualIdea][]=[
  ['画面细节','detail'],['趣味在哪','discovery'],['产品作用','effect'],['用户感受','feeling'],['换个品牌','brand']
];
const strategyRows:[string,keyof Omit<Commerce,'visualIdea'>][]=[
  ['购买时机','occasion'],['顾虑','tension'],['策略','choice'],['产品依据','proof'],
  ['取舍','tradeoff'],['创意叙事','arc'],['现场行动','action'],['验证指标','metric'],['如何验证','test']
];
export function StrategyGrid({plans,headings,brief=false}:{plans:Commerce[];headings?:ReactNode[];brief?:boolean}) {
  const shared = plans[0]?.commonMeasure && plans.every(r => r.commonMeasure === plans[0].commonMeasure) ? plans[0].commonMeasure : undefined;
  return <><div className="pd-table-wrap" tabIndex={0} role="region" aria-label="三条策略对照">
    <table className="pd-table">
      <thead><tr><th scope="col">方向</th>{plans.map((r,i)=>
        <th scope="col" key={r.id}>{headings?.[i]||r.name}</th>)}</tr></thead>
      <tbody>{strategyRows.filter(([,k])=>!brief||['tension','choice','arc','metric'].includes(k)).map(([label,k])=>
        <tr key={k}><th scope="row">{shared && k === 'metric' ? '辅助指标' : label}</th>{plans.map(r=><td key={r.id}>{k==='test' && [...r.test].length===76 && !/[。！？.!?]$/u.test(r.test)
          ? '策略底稿此句未写完，请核对提案的「验证方法」页。' : r[k]}</td>)}</tr>)}
      </tbody>
      {shared && <tfoot><tr><th scope="row">共同比较</th><td colSpan={plans.length}>{shared}</td></tr></tfoot>}
    </table>
  </div>
  {!brief && plans.length===3 && plans.every(p=>p.visualIdea) && (
    <details className="pd-detail pd-ideas">
      <summary>查看三案的画面构思</summary>
      <div className="pd-table-wrap" tabIndex={0} role="region" aria-label="画面构思对照">
        <table className="pd-table">
          <thead><tr><th scope="col">方向</th>{plans.map(r=><th scope="col" key={r.id}>{r.name}</th>)}</tr></thead>
          <tbody>{ideaRows.map(([label,key])=>
            <tr key={key}><th scope="row">{label}</th>{plans.map(r=><td key={r.id}>{r.visualIdea?.[key]}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  )}</>;
}

function routeStatus(team:CreativeTeam|undefined,key:string) {
  const review=team?.audit?.byRoute?.[key];
  if(!review)return '';
  const labels={ready:'复验通过',revise:'待精修',hold:'待核上游',limit:'修订到限',failed:'补拍待核'};
  return labels[review.state];
}

function reviewItems(team:CreativeTeam,route:TeamRoute) {
  const reviews=(team.audit?.reports||[]).filter(row=>row.key.startsWith(route.key+'　'));
  const issues=reviews.flatMap(row=>row.issues.map(text=>{
    const match=/^P(\d+)　(必改 · )?/u.exec(text);
    return {role:row.role, text:text.slice(match?.[0].length || 0),page:Number(match?.[1]||0),required:!!match?.[2]};
  }));
  const pages=Array.from(new Set(issues.filter(i=>i.required).map(i=>i.page))).sort((a,b)=>a-b);
  return {reviews,pages,issues};
}

export function PlansGallery({p,routes,select,nav,compare=false,act,busy}:{p:Project;act?:Act;busy?:boolean;nav?:ReactNode;routes:TeamRoute[];select:(r:TeamRoute)=>void;compare?:boolean}) {
  const [table,toggle]=useState(compare);
  const commerce=routes.map(r=>r.commerce).filter((d):d is Commerce=>!!d);
  const detailed=commerce.length===3;
  const showing=detailed && table;
  return <section className={'pd-plans'+(showing?' pd-comparing':'')}>
    <div className="pd-section-title">
      {nav || <h2>{showing?'策略对比':'一主两备'}</h2>}
      {detailed && <div className="nf-team-switch" aria-label="浏览方式">
        <button type="button" aria-pressed={!showing} onClick={()=>toggle(false)}>看画面</button>
        <button type="button" aria-pressed={showing} onClick={()=>toggle(true)}>比策略</button>
      </div>}
    </div>
    {!showing && <div className="pd-gallery">
      {routes.map(r=><article key={r.key}>
        <button type="button" className="pd-open" onClick={()=>select(r)} aria-label={'查看 '+r.key+' 版提案 '+r.theme}>
          <div className="pd-print"><img src={picture(p,r.kv)} alt={r.theme}/></div>
          <div className="pd-label"><b>{r.key}　{labels[r.key]}</b><span>{p.focus?.key===r.key?(p.delivery?.cleared?'已定稿':'已选定'):routeStatus(p.creativeTeam,r.key)||'看提案'} ↗</span></div>
          <h3>{r.theme}</h3>
        </button>
        <p>{summary(r)}</p>
        {act && canLock(p) && <button className="btn pd-pick" type="button" disabled={busy}
          onClick={()=>act('lock_route','',[],{route:r.key})}>选定 {r.key} 案</button>}
      </article>)}
    </div>}
    {showing && <StrategyGrid plans={commerce} headings={routes.map(r=>
      <button key={r.key} type="button" className="pd-col-open" aria-label={'查看 '+r.key+' 版提案 '+r.theme} onClick={()=>select(r)}>
        <span>{r.key}　{labels[r.key]}　↗</span>{r.theme}
      </button>)} brief/>}
  </section>;
}

export function ProposalDesk({p,open,act,busy,library,bot}:{
  p:Project;open:Navigate;act:Act;busy:boolean;library:()=>void;bot:BotStatus;
}){
  const team=p.creativeTeam;
  const ready=team?.routes?.length===3 && team.routes.every(r=>r.slides?.length && r.pptx);
  const required=team && p.delivery?.state==='blocked' ?
    (team.routes||[]).reduce((n,r)=>n+reviewItems(team,r).pages.length,0) : 0;
  const current=STAGE_BY_ID[p.stage];
  const active=p.status==='running';
  const stopped=p.status==='failed';
  const paused=stopped && p.error?.startsWith('已暂停');
  const final=p.stage==='final' && !active;
  const pausedLabel=paused?'已暂停':stopped?'中断':'待处理';
  const latest=p.events.at(-1)?.text;
  const phases=p.kvSprint ? STAGES.slice(0,5) : STAGES;
  const nextStage=phases[current.index];
  const strategies=p.strategicRoutes;
  const brand=team?.identity?.brand;
  return <div className="nf-team-workspace pd-desk">
    <aside className="pd-nav">
      <BotCard bot={bot}/>
      <ol aria-label="提案阶段">
        {phases.map(s=>{
          const state=phase(p,s.id);
          const isCurrent=p.stage===s.id;
          return <li key={s.id}>
            <button type="button" className={'stage-head pd-stage is-'+state} aria-current={isCurrent?'step':undefined}
              onClick={()=>open(s.id)}>
              <span className="stage-no">{String(s.index).padStart(2,'0')}</span>
              <span className="stage-name">{s.name}</span>
              <span className="stage-status">{isCurrent && !p.delivery?.cleared ? active?'进行中':p.delivery?.state==='review'?'待验收':p.focus?.state==='locked'?'待意见':pausedLabel:
                state==='done'?<span aria-label="已完成">✓</span>:<span aria-label="未开始">·</span>}</span>
            </button>
          </li>
        })}
      </ol>
      {(active||stopped) && <button className="btn btn-sm" type="button" disabled={busy} onClick={()=>act(active?'pause':'retry','')}>{active?'暂停':paused?'继续生成':'重试当前阶段'}</button>}
      <button type="button" className="link-btn pd-history" onClick={library}><Icon name="library"/>资料与版本</button>
    </aside>
    <main className="pd-stage-main">
      {stopped && <div className="pd-warning" role="alert">{p.error || '任务中断'}</div>}
      {p.focus?<SelectedBook key={p.focus.origin} p={p} act={act} busy={busy}
        inspect={n=>open('layout','deck/'+p.focus?.key+'/'+n)}/> : ready && team?.routes ?
        <>
          <PlansGallery p={p} act={act} busy={busy} routes={team.routes} select={r=>open('layout','deck/'+r.key)}/>
          <div className="pd-actions">
            <button className="link-btn" type="button" onClick={()=>open('visual','selection')}>选稿与融合 ↗</button>
            <button className="btn" type="button" onClick={()=>open('layout')}>同页比较</button>
            <button className="btn btn-dark" type="button" onClick={()=>open('final')}>{!final?'查看进度':required?'查看必改页（'+required+'）':'终审与交付'} →</button>
          </div>
          {p.delivery && (p.delivery.state==='stale' || (p.delivery.state==='blocked' && !required)) && <p className="pd-warning" role="alert">{p.delivery.reason}</p>}
        </> :
        <>
          <div className="pd-section-title"><h2>{current.name}</h2>
            {p.stage==='visual' && !team && active ?
              <span className="pd-caption" role="status">{p.kvSprint ? '10 张 KV · '+(latest || '自动创作中') : '自动创作中'}</span> :
              <button className="link-btn" type="button" onClick={()=>open(p.stage)}>查看详情 ↗</button>}
          </div>
          {p.status==='waiting' && <div className="pd-warning" role="status">
            {p.research?.next || p.briefScope?.reason || latest}
            <button type="button" className="btn" onClick={()=>open(p.stage)}>处理</button>
          </div>}
          <div className="pd-reading">
            {team?.candidates?.length ? <div className="pd-contact">
              {team.candidates.map(c=><button key={c.id} onClick={()=>open('visual','selection/'+c.id)}>
                <img src={picture(p,c.file)} alt={titleOnly(c)}/>{c.id}
              </button>)}</div> : strategies?.length ? <>
                <h3>已定策略</h3>
                {strategies.map(s=><div key={s.id} className="pd-lead"><b>{s.name}</b><p>{s.choice}</p></div>)}
                <button type="button" className="link-btn" onClick={()=>open('strategy')}>对比策略 ↗</button>
              </> : <>
                <h3>{brand || p.brief.split('\n')[0].slice(0,45)}</h3>
                <p className="pd-brief">{p.brief.split('\n').slice(1).join('\n') || (p.brief.length>45?p.brief:'')}</p>
              </>}
          </div>
          {active && nextStage && <p className="pd-caption">下一步　{nextStage.name}</p>}
        </>}
    </main>
  </div>;
}

export function ReviewGroups({team,routes,inspect,record}:{
  record?:string;
  team:CreativeTeam;routes:TeamRoute[];inspect:(r:TeamRoute,page:number)=>void;
}){
  return <div className="pd-reviews">
    {routes.map(route=>{
      const {reviews,pages,issues}=reviewItems(team,route);
      if(!reviews.length)return null;
      const failed=team.audit?.byRoute?.[route.key]?.reason;
      const optional=issues.filter(i=>!i.required);
      const jump=(page:number)=>page>0 && page<=(route.slides?.length||0) ?
        <button type="button" className="pd-jump-to" onClick={()=>inspect(route,page)}
          aria-label={'打开 '+route.key+' 版第 '+page+' 页'}>第 {page} 页 ↗</button> : <span>全案</span>;
      return <details key={route.key} open={pages.length>0||!!failed}>
        <summary><strong>{route.key}　{route.theme}</strong><span className={pages.length||failed?'pd-urgent':''}>
          {routeStatus(team,route.key)}　{pages.length?pages.length+' 页必改':failed?'需核对':'无必改'}　{optional.length} 条建议</span></summary>
        {failed && <p className="pd-warning">{failed}</p>}
        {pages.map(page=>{
          const items=issues.filter(i=>i.required && i.page===page);
          return <div key={page} className="pd-review-row">
            {jump(page)}
            <div>{items[0].text.split('　')[0]}
              <details><summary>查看修改意见</summary>
                {items.map((item,i)=><p key={i}><b>{item.role}　</b>{item.text}</p>)}
              </details>
            </div>
          </div>;
        })}
        {route.direction?.design && <div className="pd-role">
          <details className="pd-minor"><summary>整本终审 · {route.slides?.length} 页</summary>
            <p>{reviews.find(r=>r.role==='创意总监')?.summary}</p>
          </details>
          <FinishSummary text={record} book={route} inspect={n=>inspect(route,n)}/>
          <details className="pd-minor"><summary>{route.direction.label}　·　查看取舍</summary>
            <p>{route.direction.basis}</p>
            {route.history?.map(pass=><div key={pass.round}>
              <h3>第 {pass.round} 轮　{pass.from} → {pass.to} 页　补拍 {pass.retakes.length} 张</h3>
              {pass.cuts.map(c=><p key={c.slot}>合并　{c.why}</p>)}
              {pass.retakes.map(c=><p key={c.slot}>补拍　{c.why}</p>)}
            </div>)}
          </details>
        </div>}
        {!!optional.length && <details className="pd-minor"><summary>一般建议</summary>
          {reviews.filter(r=>r.role!=='创意总监').map(r=><div key={r.role} className="pd-role">
            <h3>{r.role}</h3>
            {optional.filter(i=>i.role===r.role).map((issue,i)=>
              <div key={i} className="pd-review-row">{jump(issue.page)}<p>{issue.text}</p></div>)}
          </div>)}
        </details>}
        {!issues.length && !failed && <p>本轮未发现问题。</p>}
      </details>
    })}
  </div>;
}
