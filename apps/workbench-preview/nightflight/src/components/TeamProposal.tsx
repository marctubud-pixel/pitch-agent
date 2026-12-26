import {proposalDownload} from './proposalDownload';
import { useEffect, useRef } from 'react';
import { safeURL, type Project, type TeamRoute } from '../live';
import {proposalVersion} from './proposalVersion';
import './ProposalVersion.css';

const labels = { A: '主推', B: '备选一', C: '备选二' };
// Follow the same content after editing. When a chapter is folded into another,
// follow its destination across any subsequent editorial passes.
export function locateChapter(route: TeamRoute | undefined, slot: number) {
  const pages=route?.slides??[];
  if(!pages.length)return 0;
  if(route?.plan&&[4,5,6].includes(slot)&&!route.plan.slots.includes(slot))
    slot=route.plan.slots.find(n=>[4,5,6].includes(n))??slot;
  for(const pass of route?.history??[]){
    const fold=pass.cuts.find(x=>x.slot===slot);
    if(fold)slot=fold.into;
  }
  const slots=pages.map((s,i)=>s.slot??i+1);
  const nearest=Math.min(...slots.filter(n=>n>=slot));
  return Number.isFinite(nearest)?slots.indexOf(nearest):pages.length-1;
}
export function TeamProposal({p,routes,active,choose,page,turn,review,lock,busy}:{
  lock?:()=>void;busy?:boolean;
  p: Project; routes: TeamRoute[]; active: TeamRoute; choose: (key: string) => void;
  page: number; turn: (page: number) => void; review: () => void;
}) {
  const show = useRef<HTMLDialogElement>(null);
  const slides = active.slides || [];
  const index = Math.min(page, slides.length - 1);
  const current = slides[index];
  const slot=current?.slot;
  const order=slot&&active.plan?.origin?.camera?.frames[slot];
  const frame=slot&&active.plan?.frames?.[slot];
  const readings=p.creativeTeam?.storyboard?.books.find(b=>b.key===active.key)?.attempts;
  const observed=frame&&readings?.at(-1)?.result[frame]?.seen;
  const repairs=frame?readings?.map(a=>a.result[frame]?.repair).filter(Boolean):[];
  const url = (preview: string) => {
    const f = p.artifacts.find(a => a.kind === 'image' && a.name === preview);
    return f && safeURL(f.url);
  };
  const file = p.artifacts.find(a => a.kind === 'pptx' && a.name === active.pptx);
  const download = file && p.delivery?.state !== 'stale' ? proposalDownload(p,file) : undefined;
  const version = p.fullProposal ? proposalVersion(p,active) : undefined;
  const backup = version && p.focus && !version.current && p.delivery?.state!=='stale';
  const prev = () => turn(Math.max(0,index-1));
  const next = () => turn(Math.min(slides.length-1,index+1));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if(e.isComposing || (e.target instanceof Element && e.target.closest('textarea,input,select,[contenteditable]:not([contenteditable="false"])')))return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.key === 'ArrowLeft') prev(); else next();
      } else {
        const match = routes.find(r => r.key === e.key.toUpperCase());
        if (match?.slides?.length) { e.preventDefault(); choose(match.key); }
      }
    };
    window.addEventListener('keydown',onKey);
    return () => window.removeEventListener('keydown',onKey);
  });
  const controls = <div className="ct-controls">
    <button type="button" className="btn btn-sm" aria-label="上一页" disabled={!index} onClick={prev}>←</button>
    <span aria-live="polite">{index+1}　/　{slides.length}</span>
    <button type="button" className="btn btn-sm" aria-label="下一页" disabled={index === slides.length - 1} onClick={next}>→</button>
  </div>;
  if (!current) return <p className="pending">本版尚无可用预览。</p>;
  return <>
    <div className="ct-deck-head">
      <div><p className="mono-label">{version ? <>版式　/　{version.role}　·　<span className={version.warning?'pv-warning':undefined}>{version.status}</span></> : '04　提案预览　/　'+labels[active.key]}</p>
        <h1>{active.key}　{active.theme}</h1></div>
      <div className="btn-row">
        {lock && <button type="button" className="btn" onClick={lock} disabled={busy}>选定 {active.key} 案</button>}
        <button type="button" className="btn" onClick={() => show.current?.showModal()}>放映提案　▷</button>
        {download?.href && <a className="btn btn-dark" href={download.href} download={download.name}>下载 {active.key} 版{download.label} PPTX ↓</a>}
      </div>
    </div>
    <div className="ct-deck">
      <section>
        <button type="button" className="ct-screen" onClick={() => show.current?.showModal()}>
          <img src={url(current.preview)} alt={current.title}/>
        </button>
        <details className="pd-detail" open={!p.fullProposal}><summary>全部 {slides.length} 页</summary>
        <div className="ct-strip">{slides.map((slide,i) => <button key={slide.preview} type="button"
          onClick={() => turn(i)} aria-label={'第 ' + (i+1) + ' 页'} aria-current={index === i ? 'page' : undefined}>
          <img src={url(slide.preview)} alt={slide.title}/>{String(i+1).padStart(2,'0')}
        </button>)}</div></details>
      </section>
      <aside>
        <h3>{active.direction?.design?'同章节切换':'同页切换'}</h3>
        {routes.map(r => {
          const item=p.fullProposal && proposalVersion(p,r);
          return <button type="button" key={r.key} className="ct-choice" aria-pressed={r.key === active.key}
            disabled={!r.slides?.length} onClick={() => choose(r.key)}>{r.key}　{r.theme}
            <small>{r.direction?.design && !p.focus ? r.direction.label : item ? item.role : labels[r.key]}
              {item && <span className={item.warning?'pv-warning':undefined}>{item.status}</span>}
            </small>
          </button>;
        })}
        {controls}
        {p.fullProposal && (slides.length===20||current.slot!==undefined) && <div className="pd-jump">
          {([[8,'策略'],[12,'主视觉'],[16,'灯箱'],[18,'活动']] as const).map(([n,label])=>
            <button type="button" key={n} aria-pressed={index===locateChapter(active,n)} onClick={()=>turn(locateChapter(active,n))}>{label}</button>)}
        </div>}
        {active.plan&&<details className="pd-detail">
          <summary>提案节奏 · {active.plan.origin?.cue && <>第 {locateChapter(active,12)+1} 页揭晓 · </>}第 {locateChapter(active,active.plan.peak)+1} 页高潮</summary>
          {active.plan.story&&<>
            <p className="ct-body">{active.plan.story.question}</p>
            <p className="ct-caption">{active.plan.story.clue}</p>
            <button type="button" className="link-btn" onClick={()=>turn(locateChapter(active,12))}>看揭晓页 ↗</button>
            <p className="ct-body">{active.plan.story.answer}</p>
          </>}
          {active.plan.origin&&!active.plan.story&&<p className="ct-body">{active.plan.opening} {active.plan.turn}</p>}
          {(!active.plan.story||active.plan.peak!==12)&&
            <button type="button" className="link-btn" onClick={()=>turn(locateChapter(active,active.plan!.peak))}>看高潮页 ↗</button>}
          {active.plan.origin?<><p className="ct-body">{active.plan.payoff} {active.plan.finish}</p>
          <p className="ct-caption">{active.plan.reason}</p></>:<p className="ct-body">{slides[locateChapter(active,active.plan.peak)]?.title}</p>}
        </details>}
        {order && observed && <details key={current.preview} className="pd-detail">
          <summary>首版分镜与验图{repairs?.length?' · 重拍 '+repairs.length+' 次':''}</summary>
          <p className="ct-body"><b>拍到</b>　{order.show}</p>
          <p className="ct-body"><b>避开</b>　{order.hide}</p>
          {repairs?.map((why,i)=><p key={i} className="ct-caption">重拍　{why}</p>)}
          <p className="ct-body"><b>验图</b>　{observed}</p>
        </details>}
        <details className="pd-detail" open={!p.fullProposal}><summary>演讲备注</summary>
          <p className="ct-body">{current.notes}</p>
          <p className="ct-caption">← → 翻页　·　A / B / C 切换方案</p>
        </details>
        <button type="button" className="link-btn" onClick={review}>{backup?'回到选定的 '+p.focus?.key+' 案':'看复核意见'} ↗</button>
        {!backup && !p.delivery?.cleared && <p className="ct-caption">{p.fullProposal && !p.focus && p.status==='running' && p.stage==='final' ? '正在终审，当前文件供预览。' : p.delivery?.reason || '仅供内部审看。'}</p>}
      </aside>
    </div>
    <dialog ref={show} aria-label="提案放映" className="ct-show">
      <button type="button" onClick={next} className="ct-screen"><img src={url(current.preview)} alt={current.title}/></button>
      <div className="ct-deck-head">{controls}
        <button type="button" onClick={() => show.current?.close()}>退出放映 ×</button>
      </div>
    </dialog>
  </>;
}
