import { useState } from 'react';
import { BrainstormDirector, directorStatus } from './BrainstormDirector';
import BrainstormDelivery from './BrainstormDelivery';
import type { Entry } from './brainstormArchive';
import { BrainstormDialog, DownloadText } from './BrainstormDialog';
import { galleryEntries, proposalLimit } from './brainstormProposal';
import { maxParents, modes, note, type Session, type Piece, type Round } from './brainstormTypes';

const states = { running:'生成中', pending:'排队中', stopped:'已停止', failed:'未完成', done:'完成', partial:'部分完成' };
export function BrainstormGallery({ session:s, selected, select, busy, error, retry, review, favorite, adopt, edit }: {
  session:Session; selected:string[]; select:(ids:string[])=>void; busy:boolean; error:string;
  review:(round:Round)=>void; retry:(round:Round,piece?:Piece)=>void; favorite:(ids:string[])=>void; adopt:(id:string)=>void; edit:()=>void
}) {
  const [revealed,reveal]=useState('');
  const [roundId,view]=useState('latest'), [pure,blind]=useState(true);
  const [pair,compare]=useState<string[]>([]), [show,open]=useState<string[]>([]);
  const [zoom,enlarge]=useState(''), [info,explain]=useState(false);
  const latest=s.rounds.at(-1)!;
  const history=galleryEntries(s.rounds);
  const get=(id:string)=>history.find(h=>h.piece.id===id);
  const round=s.rounds.find(r=>r.id===roundId) || latest;
  const special=roundId==='favorites'||roundId==='selected';
  const list=history.filter(h=>roundId==='favorites'?s.favorites.includes(h.piece.id):roundId==='selected'?selected.includes(h.piece.id):round===h.round);
  const done=list.filter(h=>h.piece.status==='done'&&h.piece.url);
  const offerFavorites=!selected.length&&s.favorites.length>0;
  const canPickAll=s.favorites.length<=proposalLimit&&s.favorites.every(id=>{
    const piece=get(id)?.piece;
    return piece?.status==='done'&&piece.url;
  });
  const [delivery,deliver]=useState<Entry[]>();
  const batch=special||!selected.length?done:history.filter(v=>selected.includes(v.piece.id)&&v.piece.status==='done'&&v.piece.url);
  const [active]=show;
  const running=s.rounds.some(r=>r.status==='running');
  const label=(id:string)=>get(id)?.n||id;
  function display(ids:string[]){open(ids);enlarge('');explain(!pure)}
  function move(delta:number){
    if(done.length&&show.length===1)display([done[(done.findIndex(v=>v.piece.id===active)+delta+done.length)%done.length].piece.id]);
  }
  function toggle(id:string) {
    const ids=pair.includes(id)?pair.filter(v=>v!==id):[...pair.slice(0,1),id];
    compare(ids);if(ids.length===2)display(ids);
  }
  function controls(id:string) {
    const picked=selected.includes(id),saved=s.favorites.includes(id);
    return <div className="bs-row bs-tight bs-picks">
      <label title="勾选后可以转入提案、延伸或打包"><input type="checkbox" checked={picked} aria-label={'勾选 '+label(id)}
        disabled={!picked&&selected.length>=maxParents} onChange={()=>select(picked?selected.filter(v=>v!==id):[...selected,id])}/>{picked?'已选':'勾选'}</label>
      <button className="bs-fav" title={saved?'移出候选':'收藏为候选'} disabled={busy} aria-label={'候选收藏 '+label(id)} aria-pressed={saved}
        onClick={()=>favorite([id])}>{saved?'♥':'♡'}</button>
      <button title="加入并排比较" aria-label={'比较 '+label(id)} aria-pressed={pair.includes(id)} onClick={()=>toggle(id)}>对比</button>
    </div>
  }
  const fmt=(ids:string[])=>ids.map(id=>{const v=get(id);return v?'#'+v.n+'　'+v.piece.title+'\n'+v.piece.idea:''}).join('\n\n');
  const {director}=round;
  const complete=done.length===10;
  const showAdvice=revealed===round.id;
  const canRetry=['failed','stopped','partial'].includes(round.status)&&!complete;
  const canReview=director&&complete&&!director.review&&['failed','stopped'].includes(director.stage);
  return <section className="bs-gallery">
    <div className="bs-line bs-title">
      <div className="bs-row"><h1 title={s.title}>{s.title||'脑暴作品'}</h1>
        <select aria-label="选择轮次" value={roundId} onChange={e=>{reveal('');view(e.target.value)}}>
          <option value="latest">最新 · 第 {latest.number} 轮</option>
          {s.rounds.slice(0,-1).reverse().map(r=><option key={r.id} value={r.id}>第 {r.number} 轮</option>)}
          <option value="selected">已勾选 {selected.length}</option>
          <option value="favorites">候选收藏 {s.favorites.length}</option>
        </select></div>
      <div className="bs-row"><button className="bs-outline" onClick={edit}>查看创意原点</button>
        <button className="btn btn-dark" disabled={!batch.length} onClick={()=>deliver(batch)}
          title={special||!selected.length?'打包当前列表的已完成作品':'打包跨轮勾选作品'}>延展与打包 · {batch.length}</button></div>
    </div>
    <div className="bs-line bs-tabs">
      <div className="bs-tablist">{[['latest','本轮'],['selected','已勾选 '+selected.length],['favorites','候选收藏 '+s.favorites.length]].map(([key,t])=>
        <button key={key} aria-pressed={roundId===key} onClick={()=>{reveal('');view(key)}}>{t}</button>)}</div>
      <div className="bs-row bs-tight">
        {offerFavorites&&(canPickAll?
          <button className="bs-outline" disabled={busy} onClick={()=>select([...s.favorites])}>勾选全部收藏 · {s.favorites.length} 张</button>:
          roundId!=='favorites'&&<button className="bs-outline" onClick={()=>{reveal('');view('favorites')}}>从收藏中勾选</button>)}
        {!!pair.length&&<><button className="bs-outline" onClick={()=>pair.length===2?display(pair):compare([])}>
          {pair.length===2?'并排查看 ':'待对比 '}{pair.map(label).join(' / ')}</button><button onClick={()=>compare([])}>清除对比</button></>}
        <button onClick={()=>blind(!pure)}>{pure?'看创意':'只看图'}</button>
        {special&&list.length>0&&<DownloadText name={s.title+'-选片'} label="导出选择" text={fmt(list.map(x=>x.piece.id))}/>}
      </div>
    </div>
    {!special&&<div className="bs-line bs-tools">
      <small role="status">{modes[round.mode]}　{director?directorStatus(director,complete):states[round.status]}　{done.length} / 10
        {!!round.parentIds.length&&'　母图 '+round.parentIds.map(label).join('、')}</small>
      <div className="bs-row">
        {director?.review&&<button className="link-btn" aria-expanded={showAdvice} onClick={()=>reveal(showAdvice?'':round.id)}>
          {showAdvice?'收起总监建议':'查看总监建议'}
        </button>}
        {canReview&&!running&&<button className="bs-outline" disabled={busy} onClick={()=>review(round)}>重新评审</button>}
        {canRetry&&!running&&<button className="bs-outline" disabled={busy} onClick={()=>retry(round)}>重试未完成项</button>}
        <details><summary>本轮依据</summary><div className="bs-note">{note(round)}</div></details></div>
    </div>}
    {!special&&round.error&&<p className="bs-warning">{round.error}</p>}
    {!special&&director?.error&&director.error!==round.error&&<p className="bs-warning" role="alert">{director.error}</p>}
    {!special&&director&&<BrainstormDirector key={round.id} director={director} label={label} revealed={showAdvice}/>}
    <div className="bs-wall">
      {list.map(({piece:p,round:r,n})=><figure key={p.id} data-piece={p.id}>
        {p.status==='done'&&p.url?<button className="bs-image" aria-pressed={selected.includes(p.id)} aria-label={'查看 '+n}
          onClick={()=>display([p.id])}><img src={p.url} alt={'作品 '+n}/></button>:
          <div className="bs-placeholder"><p>{states[p.status]}</p><small>{p.error}</small>
            {!running&&['failed','stopped'].includes(p.status)&&<button className="bs-outline" disabled={busy} onClick={()=>retry(r,p)}>重试</button>}</div>}
        <figcaption className="bs-line"><span className="bs-code">{n}</span>{p.status==='done'&&p.url&&controls(p.id)}</figcaption>
        {!pure&&<><strong>{p.title}</strong><p className="bs-muted">{p.idea}</p></>}
      </figure>)}
      {!special&&round.status==='running'&&Array.from({length:Math.max(10-list.length,0)},(_,i)=>
        <div className="bs-placeholder" key={i}>正在构思…</div>)}
    </div>
    {special&&!list.length&&<div className="bs-empty">{roundId==='favorites'?'点图下的心形，留存跨轮候选。':'勾选作品，转入新提案或准备下一轮。'}<br/>
      <button className="bs-outline" onClick={()=>view('latest')}>回到本轮</button></div>}
    {!!show.length&&<BrainstormDialog kind="bs-dark" title={show.map(label).join(' / ')} close={()=>display([])}
      onKeyDown={e=>{
        if(zoom)return;
        if(e.key==='ArrowRight')move(1);
        if(e.key==='ArrowLeft')move(-1);
        if(e.key.toLowerCase()==='f'&&!e.repeat&&!busy&&show.length===1&&!e.metaKey&&!e.ctrlKey)favorite([active]);
      }} escape={()=>zoom?enlarge(''):display([])}>
      <div className="bs-show" tabIndex={-1}>
        {error&&<p role="alert">{error}</p>}
        <div className="bs-row bs-show-tools">
          {show.length===1&&<><button onClick={()=>move(-1)}>← 上一张</button><button onClick={()=>move(1)}>下一张 →</button></>}
          <button onClick={()=>explain(!info)}>{info?'收起创意':'看创意'}</button>
          {show.length===2&&<button onClick={()=>display([show[1]])}>返回单图</button>}
          {show.length===1&&get(active)?.piece.parentIds.filter(id=>get(id)?.piece.url).map(id=>
            <button className="bs-outline" key={id} onClick={()=>display([id,active])}>对照母图 {label(id)}</button>)}
        </div>
        <div className="bs-panes">{show.map(id=>{
          const hit=get(id);if(!hit)return null;
          const {piece:p,round:r,n}=hit;
          return <article className="bs-pane" key={id}>
            <button className="bs-image" aria-label="放大原图" onClick={()=>enlarge(p.url||'')}><img src={p.url} alt={n}/></button>
            <div className="bs-line"><div className="bs-row"><span>{n}</span>{controls(id)}</div>
              <div className="bs-row"><a href={p.url} download>下载原图</a><button className="bs-outline" onClick={()=>deliver([hit])}>延展与打包</button><button className="bs-outline" disabled={busy} onClick={()=>adopt(p.id)}>转入新提案</button></div></div>
            {info&&<div className="bs-explain"><strong>{p.title}</strong><p>{p.idea}</p>
              <small>{r.refs.filter(v=>p.refIds.includes(v.id)).map(v=>v.title+'　'+v.take).join(' / ')}</small></div>}
          </article>
        })}</div>
      </div>
      {zoom&&<div className="bs-zoom" onClick={()=>enlarge('')}><img src={zoom} alt="原图"/><button>收起原图 ×</button></div>}
    </BrainstormDialog>}
    {delivery&&<BrainstormDelivery entries={delivery} close={()=>deliver(undefined)}/>}
  </section>;
}
