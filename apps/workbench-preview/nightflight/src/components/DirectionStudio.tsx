import { useEffect, useState } from 'react';
import { safeURL, type Project } from '../live';
import type { Act } from './ChatPanel';
import './DirectionStudio.css';

type Frame = {number:number; role:string; title:string; image:string; label?:string; notes?:string; editorial?:{sourceNumber:number;part:number;total:number;task?:string;reason?:string;lineage?:{copy:string;image:string;layout:string;options:number};sourceChars?:number;screenChars?:number}};
type Study = {id:string; name:string; description:string; pages:Frame[]};
type Packet = {source:string; total:number; studies:Study[]; edition?:"talk"|"full"|"director"; sourceCount?:number; curated?:boolean; summary?:{original:number;current:number;added:number}};
const labels: Record<string,string> = {
  cover:'封面',strategy:'策略',insight:'洞察',work:'主视觉',breakdown:'设计拆解',application:'落地应用',
  audience:'人群洞察',close:'收尾',compare:'选案建议',decision:'落地步骤',brief:'任务',trend:'趋势',peers:'同类作品',direction:'方向',execution:'执行原则',
};

export function DirectionStudio({p,act,busy}:{p:Project;act:Act;busy:boolean}) {
  const meta=p.directionStudy;
  const file=meta && p.artifacts.find(a=>a.name===meta.name && a.stage==='layout');
  const url=file && safeURL(file.url);
  const [open,setOpen]=useState(false);
  const [packet,load]=useState<Packet>();
  const [edition,setEdition]=useState<'talk'|'full'|'director'>(meta?.edition || p.deckEdition || 'full');
  const [failed,fail]=useState(false);
  const [choice,choose]=useState('');
  const [large,enlarge]=useState('');
  const [idx,turn]=useState(0);

  const active=p.directionActivity;
  const disabled=busy || p.status==='running' || !p.canSwitchDeckStyle;
  useEffect(()=>{
    load(undefined); fail(false); choose(''); enlarge(''); turn(0);
    if(!url || !open) return;
    const controller=new AbortController();
    fetch(url,{cache:'no-store',signal:controller.signal}).then(async r=>{
      if(!r.ok) throw Error();
      const data:Packet=await r.json();
      const studies=data.studies;
      if(data.source!==meta?.source || data.total!==meta?.total || studies.length!==3 ||
         studies.some(s=>!s.pages.length || s.pages.length!==studies[0].pages.length ||
           s.pages.some((page,i)=>page.number!==studies[0].pages[i].number ||
             !page.image.startsWith('data:image/jpeg;base64,')))) throw Error();
      if(!controller.signal.aborted) load(data);
    }).catch(()=>{if(!controller.signal.aborted) fail(true);});
    return ()=>controller.abort();
  },[url,meta?.source,meta?.total,open]);
  useEffect(()=>{
    if(active==='sampling') setOpen(true);
    if(active==='rendering') {setOpen(false); choose(''); enlarge('');}
  },[active]);
  if(!active && !p.canSwitchDeckStyle) return null;
  const ready=packet?.source===meta?.source && url && packet?.edition===meta?.edition ? packet : undefined;
  const selected=ready?.studies.find(s=>s.id===choice);
  const changed=Boolean(ready && (ready.edition || 'full')!==edition);
  const frame=ready?.studies[0].pages[idx];
  const applied=(p.deckEdition || 'full')!==(ready?.edition || 'full') ? undefined : ready?.studies.find(s=>s.id===p.deckStyle);
  const pages=ready?.studies[0].pages;
  const sample=()=>{choose('');void act('study_directions',edition);};
  return <section className="direction-studio" aria-label="艺术指导">
    <header>
      <button type="button" className="ds-toggle" data-testid="open-studio" aria-expanded={open} disabled={!!active}
        onClick={()=>setOpen(!open)}>
        {open?'收起样张':meta?'比较三套样张':'先看三套版式'} <span aria-hidden="true">{open?'−':'＋'}</span>
      </button>
      {active ? <span role="status">{active==='sampling'?'正在试排…':'正在生成整本…'}</span>
        : open && !ready && (meta && !failed && url ? <span role="status">正在读取样张…</span>
          : <button className="btn btn-dark" type="button" disabled={disabled} onClick={sample}>制作三套样张</button>)}
    </header>
    {p.error && <div role="alert">{p.error}</div>}
    {!active && open && <div className="ds-edition">
      <div role="group" aria-label="提案用途">
        <button type="button" aria-pressed={edition==='full'} disabled={disabled} onClick={()=>setEdition('full')}>完整阅读</button>
        <button type="button" aria-pressed={edition==='talk'} disabled={disabled} onClick={()=>setEdition('talk')}>现场提案</button>
        <button type="button" aria-pressed={edition==='director'} disabled={disabled} onClick={()=>setEdition('director')}>创意总监</button>
      </div>
      <small>{edition==='director'?'根据原稿重写主句、选图和排版，不套用专稿。':edition==='talk'?'先提炼每页主句，按讲述顺序拆页，细节移入演讲备注。':'按逐页稿保留完整文字和原页序。'}</small>
      {changed && <button type="button" className="btn btn-dark" onClick={sample} disabled={disabled}>按{edition==='director'?'创意总监':edition==='talk'?'现场提案':'完整阅读'}重新试排</button>}
    </div>}
    {open && meta && (failed || !url) && <small role="alert">未能读取本版样张，可重新制作。现有提案已保留。</small>}
    {!active && ready && pages && open && !changed && <>
      {(ready.edition==='talk' || ready.edition==='director') && <small>{ready.edition==='director'?'创意总监':ready.curated?'专门编辑':ready.summary?'自动精编':'自动精简'}　·　原稿 {ready.sourceCount} 页，现场提案 {ready.total} 页
        {ready.summary && <span className="ds-counts">标题和正文 {ready.summary.original} → {ready.summary.current} 字符</span>}</small>}
      <nav aria-label="同步翻看样张">{pages.map((frame,i)=>
        <button type="button" key={frame.number} title={frame.title} aria-pressed={idx===i} onClick={()=>turn(i)}>
          {String(frame.number).padStart(2,'0')}　{(frame.editorial && frame.editorial.total>1 && frame.label) || labels[frame.role] || '内页'}
        </button>)}</nav>
      <div className="ds-prints">
        {ready.studies.map((s,i)=><article key={s.id}>
          <button className="ds-picture" type="button" aria-label={'放大'+s.name} aria-expanded={large===s.id}
            onClick={()=>enlarge(large===s.id?'':s.id)}><img src={s.pages[idx].image} alt={s.name+' · '+s.pages[idx].title} /></button>
          <button className="ds-name" type="button" aria-pressed={choice===s.id} onClick={()=>choose(s.id)}>
            <b>{'ABC'[i]}　{s.name}</b><span>{choice===s.id?'✓ 已选':applied===s?'当前版':'选择'}</span>
          </button>
          <small>{s.description}</small>
        </article>)}
      </div>
      {ready.studies.filter(s=>s.id===large).map(s=><button key={s.id} className="ds-large" type="button"
        onClick={()=>enlarge('')} aria-label="收起放大图"><img alt={s.name+' · '+s.pages[idx].title} src={s.pages[idx].image}/></button>)}
      {frame?.editorial?.lineage ? <div className="ds-judgement ds-creative">
        <div><strong>文案</strong>{frame.editorial.lineage.copy}</div>
        <div><strong>画面</strong>{frame.editorial.lineage.image}</div>
        <div><strong>版式</strong>{frame.editorial.lineage.layout}</div>
      </div> : frame?.editorial?.reason && <p className="ds-judgement">
        <strong>{frame.editorial.task}</strong>{frame.editorial.reason}
      </p>}
      {frame?.notes && <details className="ds-notes">
        <summary>查看演讲备注　·　原稿第 {frame.editorial?.sourceNumber} 页
          {frame.editorial && frame.editorial.total>1 && '　拆分 '+frame.editorial.part+' / '+frame.editorial.total}</summary>
        <p>{frame.notes}</p>
      </details>}
      <footer><button type="button" onClick={sample} disabled={disabled}>重新制作样张</button>
        <small>点图放大，点名称选定。原稿会保留。</small>
        <button type="button" className="btn btn-dark" disabled={!selected || disabled}
          onClick={()=>selected && void act('choose_direction',selected.id+'/'+ready.source)}>
          {selected?'用「'+selected.name+'」生成整本 '+ready.total+' 页':'选定后生成整本'}
        </button></footer>
    </>}
  </section>;
}
