import {proposalDownload} from './proposalDownload';
import {useMemo} from 'react';
import {safeURL, type Project, type TeamRoute} from '../live';
import {useOpinionDraft} from './useOpinionDraft';
import {proposalVersion} from './proposalVersion';
import type {Act} from './ChatPanel';

const stage={locked:'已选定', pending:'修改与验收中', blocked:'待处理', review:'待你确认', accepted:'已定稿'};
const fieldName: Record<string,string>={title:'标题',body:'正文',notes:'讲稿',photo:'照片',fit:'海报裁切'};
function readReports(record?:string):{role:string;summary:string;issues:string[]}[]{
  try{
    const rows=record && JSON.parse(record).reports;
    return Array.isArray(rows)?rows:[];
  }catch{return []}
}
function pendingIssues(record:string|undefined, name?:string){
  try{
    const books=record && JSON.parse(record).logs;
    const book=Array.isArray(books)&&books.find(row=>row.pptx===name);
    const flags:{page:number;problem:string;level:string}[]=book?.issues||[];
    const byPage=new Map<number,string>();
    for(const flag of flags)if(flag.level==='P0'&&!byPage.has(flag.page))byPage.set(flag.page,flag.problem);
    return {hold:book?.director?.hold as string|undefined,pages:[...byPage]};
  }catch{return {hold:undefined,pages:[]}}
}
interface FinishCheck {
  page:number;slot:number;field:'title'|'body';prior:string;next:string;
  written:boolean;reflow:boolean;ok:boolean;lines?:string[];
}
interface RecordPart {
  finish?:{checks:FinishCheck[];earlier?:{checks:FinishCheck[]}};finishSkipped?:{reason:string};
  changes?:{key:string;finishing?:{checks:FinishCheck[]}}[];first?:RecordPart;
}
function readFinishing(text:string|undefined,book:TeamRoute) {
  const items=new Map<string,FinishCheck>();
  let reason:string|undefined;
  try {
    let part:RecordPart|undefined=text?JSON.parse(text):undefined;
    reason=part?.finishSkipped?.reason;
    // On a later editing round the same chapter can move or be cut.
    // Avoid reporting a correction that no longer appears in the delivered book.
    for(let i=0;part&&i<4;i++,part=part?.first){
      const entry=part.finish??part.changes?.find(c=>c.key===book.key)?.finishing;
      for(const row of [...(entry?.checks??[]),...(part.finish?.earlier?.checks??[])]){
        if(!['title','body'].includes(row.field)||!row.written)continue;
        const idx=book.slides?.findIndex(s=>s.slot===row.slot)??-1;
        const id=row.slot+'/'+row.field;
        if(idx<0||book.slides?.[idx]?.[row.field]!==row.next||items.has(id))continue;
        if(row.prior===row.next&&!row.reflow)continue;
        items.set(id,{...row,page:idx+1});
      }
    }
  }catch{return {items:[]}}
  return {items:[...items.values()].sort((a,b)=>a.page-b.page),reason};
}
export function FinishSummary({text,book,inspect}:{text?:string;book:TeamRoute;inspect:(n:number)=>void}){
  const {items,reason}=useMemo(()=>readFinishing(text,book),[text,book]);
  if(!items.length&&!reason)return null;
  return <details className="pd-minor pd-finish">
    <summary>{items.length?'自动精修 · '+items.length+' 处':'自动精修 · 保留上版'}</summary>
    {reason && <p>{reason}</p>}
    {items.map(x=><div className="pd-review-row" key={x.page+x.field}>
      <button type="button" className="link-btn" onClick={()=>inspect(x.page)}>第 {x.page} 页 ↗</button>
      <div>
        {x.next!==x.prior && <p><del>{x.prior}</del></p>}
        <p>{x.lines?.length&&x.reflow?x.lines.map((v,i)=><span className="pd-line" key={i}>{v}</span>):x.next}</p>
        {x.prior===x.next && <small>只调断行</small>}
        {!!x.lines?.length&&!x.reflow && <small>已改文案，沿用自动断行</small>}
      </div>
    </div>)}
  </details>;
}
type SelectedProps={p:Project;act:Act;busy:boolean;inspect:(page:number)=>void};
export function SelectedBook(props:SelectedProps){
  return <SelectedVersion key={props.p.opinionDraft?.token} {...props}/>;
}
function SelectedVersion({p,act,busy,inspect}:SelectedProps){
  const {draft,write,saving,failure,retry}=useOpinionDraft(p);
  const blocked=busy||saving||!!failure;
  const focus=p.focus!;
  const {key,state,result}=focus;
  const source=p.creativeTeam?.routes?.find(b=>b.key===key);
  const current=result?.book??source;
  const version=current && proposalVersion(p,current);
  const deck=p.artifacts.find(a=>a.kind==='pptx' && a.name===current?.pptx);
  const download=deck && proposalDownload(p,deck);
  const link=(name?:string)=>safeURL(p.artifacts.find(a=>a.name===name)?.url??'');
  const report=p.artifacts.find(a=>a.name===result?.receipt);
  const reviews=useMemo(()=>readReports(report?.text),[report?.text]);
  const originalLog=p.artifacts.find(a=>a.name==='终审记录.json')?.text;
  const original=useMemo(()=>pendingIssues(originalLog,source?.pptx),[originalLog,source?.pptx]);
  const initial=p.creativeTeam?.audit?.byRoute?.[key];
  const active=state==='pending',stale=p.delivery?.state==='stale';
  const submit=async()=>{
    if(!blocked && draft.trim())await act('revise_route',draft.trim(),[],{route:key});
  };
  const show=result&&!active;
  return <section className="pd-locked">
    <div className="pd-section-title">
      <h2>{key} 案　{current?.theme}</h2>
      <button type="button" className="link-btn" disabled={blocked||p.status==='running'}
        onClick={()=>act('unlock_route','',[],{route:key})}>← 回到三案原稿</button>
    </div>
    <div className="pd-focus-grid">
      <button className="pd-open" type="button" onClick={()=>inspect(1)}>
        <div className="pd-print"><img src={link(current?.kv)} alt={current?.theme}/></div>
        <div className="pd-label"><b>看整本 · {current?.slides?.length} 页</b><span>打开 ↗</span></div>
      </button>
      <div className="pd-focus-form">
        <p className="mono-label" role="status">当前稿 · {version?.status??stage[state]}　·　另两案保留原稿</p>
        {stale && <p role="alert">{p.delivery?.reason}</p>}
        {state==='locked'&&initial&&initial.state!=='ready'&&
          <details className="pd-pending">
            <summary>{initial.state==='hold'?'上游必改项仍在，局部修改后不能直接定稿':'原稿有待处理项'} · 查看原因</summary>
            {(original.hold||initial.reason)&&<p>{original.hold||initial.reason}</p>}
            {original.pages.map(([page,why])=><p key={page}>
              <button type="button" className="link-btn" onClick={()=>inspect(page)}>第 {page} 页 ↗</button>{why}</p>)}
          </details>}
        {active && <><p role="status">{p.events.at(-1)?.text}</p><details><summary>本轮意见</summary><p>{focus.request}</p></details></>}
        {show && <div className="pd-checks">
          <h3>逐条验收　{result.items.filter(x=>x.verdict==='pass').length} / {result.items.length}</h3>
          {result.items.map(item=><details key={item.index} open={item.verdict==='fail'}>
            <summary><b>{item.verdict==='pass'?'通过':'待处理'}</b> {item.text}</summary>
            <p>{item.evidence}</p>
            {[...new Set(item.targets.map(t=>t.page))].map(n=>
              <button className="link-btn" type="button" key={n} onClick={()=>inspect(n)}>
                第 {n} 页 · {item.targets.filter(t=>t.page===n).map(t=>fieldName[t.field]).join('、')} ↗
              </button>)}
          </details>)}
          {state==='blocked' && <p className="pd-warning" role="alert">{result.reason}</p>}
          {result.changed.length>0 && <details><summary>原稿与当前稿 · {result.changed.length} 页</summary>
            {result.changed.map(n=><div className="pd-pair" key={n}>
              {[source,current].map((r,i)=><figure key={i}>
                <figcaption>第 {n} 页 · {i?'当前稿':'原稿'}</figcaption>
                <img loading="lazy" src={link(r?.slides?.[n-1]?.preview)} alt={r?.slides?.[n-1]?.title}/>
                {source?.slides?.[n-1]?.notes!==current?.slides?.[n-1]?.notes &&
                  <p>{r?.slides?.[n-1]?.notes.split('　资料来源')[0]}</p>}
              </figure>)}
            </div>)}
          </details>}
          {current && <FinishSummary text={report?.text} book={current} inspect={inspect}/>}
          {!!reviews.length && <details><summary>整本复验 · {reviews.length} 项</summary>
            {reviews.map(r=><div key={r.role}>
              <b>{r.role}</b>
              <p>{r.summary}</p>
              {r.issues.map((v,i)=><p key={i}>{v}</p>)}
            </div>)}
          </details>}
          <a className="link-btn" href={link(result.receipt)} download={result.receipt}>验收记录 ↓</a>
        </div>}
        {p.status==='waiting'&&!stale&&<details className="pd-write" open={state==='locked'||state==='blocked'||!!draft}>
          <summary>{state==='locked'?'给这套提修改意见':'补充意见'}</summary>
          <textarea rows={5} maxLength={5000} value={draft} onChange={e=>write(e.target.value)} disabled={busy}
            placeholder={'一次写完，建议每条一行。\n例如，第 3 页标题改为「……」，正文和照片保留。'}
            aria-label={'给 '+key+' 案的修改意见'} />
          <div className="btn-row">
            <button type="button" className="btn btn-dark" disabled={blocked||!draft.trim()} onClick={submit}>只改 {key} 案并逐条验收</button>
            {failure ? <span role="alert">未保存 · {failure} <button type="button" className="link-btn" onClick={retry}>重试</button></span>
              : <small role="status">{saving?'保存中…':draft && p.opinionDraft?'草稿已保存 · 未提交':''}</small>}
          </div>
        </details>}
        {!active&&!stale&&<div className="pd-actions">
          {download?.href && <a className="link-btn" href={download.href} download={download.name}>下载{download.label} PPTX ↓</a>}
          {state==='review'&&p.delivery?.state==='review'&&result&&
            <button type="button" className="btn btn-dark" disabled={blocked||!!draft.trim()} onClick={()=>act('accept_route','',[],{route:key,receipt:result.sha256})}>确认 {key} 案定稿</button>}
        </div>}
      </div>
    </div>
  </section>;
}
