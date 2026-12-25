import { useState, useRef } from 'react';
import type { Project } from '../live';
import type { Act } from './ChatPanel';
import './KVSelection.css';

type Review={
  shortlist:{main:string; backups:string[]; why:string; potential:string; revision:string};
  concepts:{id:string;title:string;idea:string}[];
};
function review(p:Project):Review|undefined{
  const file=p.artifacts.find(a=>a.stage==='visual' && a.name==='十稿建议.json');
  if(file?.text) try{return JSON.parse(file.text)}catch{return undefined}
}

export function KVSelection({p,act,busy,library}:{p:Project;act:Act;busy:boolean;library:()=>void}){
  const shots=p.artifacts.filter(a=>a.stage==='visual' && a.kind==='image' && /^KV-(0[1-9]|10)\.png$/.test(a.name))
    .map(a=>({...a,id:a.name.slice(3,5)})).sort((a,b)=>a.id.localeCompare(b.id));
  const {ids=[],lead=''}=p.kvSelection || {};
  const [index,setIndex]=useState(0);
  const modal=useRef<HTMLDialogElement>(null);
  const selected=shots[index];
  const advice=review(p), verdict=advice?.shortlist, idea=advice?.concepts.find(c=>c.id===selected?.id);
  const save=(next:string[],first:string)=>act('pick_kv',first,[],{candidateIds:next.sort()});
  const controls=(id:string)=>{
    const keep=ids.includes(id);
    return <div className="kv-mark">
      <b>{id}</b>
      <button disabled={busy} type="button" aria-pressed={keep} aria-label={id+' 带进讨论'}
        onClick={()=>save(keep?ids.filter(n=>n!==id):[...ids,id],lead===id?'':lead)}>{keep?'✓ 留下':'＋ 留下'}</button>
      <button disabled={busy} type="button" aria-pressed={lead===id} aria-label={id+' 标记深化'} title="只标记要深化的方向，不会生成新图"
        onClick={()=>save(keep?[...ids]:[...ids,id],lead===id?'':id)}>{lead===id?'★ 已标记':'☆ 标记深化'}</button>
    </div>;
  };
  const move=(n:number)=>setIndex(i=>(i+n+shots.length)%shots.length);
  return <main className="kv-selection">
    <header className="pd-section-title">
      <h2>选创意</h2>
      <span role="status">{!ids.length ? (p.kvSelection?'这批暂时不选':'可多选留下，标记一张深化。只保存选择。') :
        '留下 '+ids.join('、')+(lead?'　已标记 '+lead+' 待深化':'　标记只保存选择')}</span>
      <div>{(ids.length>0 || !p.kvSelection) && <button className="link-btn" type="button" disabled={busy} onClick={()=>save([],'')}>都不选</button>}
        <button className="link-btn" type="button" onClick={library}>项目资料 ↗</button></div>
    </header>
    <section className="kv-grid" aria-label="十张原件">
      {shots.map((s,i)=><article key={s.id}>
        <button className="kv-zoom" type="button" onClick={()=>{setIndex(i);modal.current?.showModal()}}>
          <img src={s.url} alt={'放大 '+s.id} />
        </button>{controls(s.id)}</article>)}
    </section>
    {verdict && <details className="kv-advice"><summary>查看 AI 选稿建议</summary>
      <b>{verdict.main==='无'?'本轮没有主推':'主推 '+verdict.main}</b>
      {verdict.backups.filter(n=>n!=='无').map(n=><span key={n}>　备选 {n}</span>)}
      <p>{verdict.why}</p>
      {verdict.potential!=='无' && <p>值得再改 · {verdict.potential}　{verdict.revision}</p>}
    </details>}
    {selected && <dialog ref={modal} className="kv-dialog" aria-label="查看原件" onKeyDown={e=>{
      if(e.key==='ArrowLeft')move(-1);
      if(e.key==='ArrowRight')move(1);
    }}>
      <div><button type="button" onClick={()=>move(-1)}>← 上一张</button>
        <button type="button" onClick={()=>move(1)}>下一张 →</button>
        <a href={selected.url} download={selected.name}>下载原图</a>
        <button type="button" onClick={()=>modal.current?.close()}>关闭 ×</button></div>
      <img src={selected.url} alt={selected.id}/>{controls(selected.id)}
      {idea && <details key={selected.id}><summary>创意说明</summary><b>{idea.title}</b><p>{idea.idea}</p></details>}
    </dialog>}
  </main>;
}
