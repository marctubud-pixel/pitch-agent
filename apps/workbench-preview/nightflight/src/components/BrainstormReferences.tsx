import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Icon } from './Icon';
import { api, encodeFile } from '../live';
import { B, maxRefs, message, type Session, type Catalog, type Draft, type Reference } from './brainstormTypes';
import { BrainstormDialog } from './BrainstormDialog';

const tabs = { catalog:'自己挑图', ai:'AI 找参考', refs:'已选参考' };
const breadths = { close:'同类', adjacent:'相邻品类', cross:'跨界', random:'随机' };
const initial = { items:[], total:0, industries:[], techniques:[] };
const uses = ['创意手法','构图','光影','氛围','材质','包装'];

type Tab = keyof typeof tabs;
export default function BrainstormReferences({ inputVersion, draft, change, busy, session, files, inputIssue, finding, setFinding, tab, setTab }: {
  inputVersion:number; tab:Tab|undefined; setTab:(tab:Tab|undefined)=>void;
  draft:Draft; change:(refs:Reference[])=>void; busy:boolean; session?:Session; files:File[]; inputIssue:string; finding?:AbortController; setFinding:(controller?:AbortController)=>void
}) {
  const panel=useRef<HTMLElement>(null);
  const requestRef=useRef<AbortController | undefined>(undefined);
  const [catalog,setCatalog] = useState<Catalog>(initial);
  const [industry,I] = useState(''), [technique,T] = useState(''), [q,Q] = useState('');
  const [offset,page] = useState(0), [reading,read] = useState(true), [rep,reload] = useState(0);
  const [breadth,widen] = useState<keyof typeof breadths>('adjacent');
  const [picks,recommend] = useState<Reference[]>([]);
  const [query,setQuery] = useState(''), [aiError,failAI] = useState(''), [catalogError,failCatalog] = useState('');
  const error=tab==='ai'?aiError:tab==='catalog'?catalogError:'';
  const [detail,open] = useState<Reference>(), [confirm,ask] = useState(false);
  const { refs,brief,seed,target } = draft;
  const selected = (r:Reference) => refs.find(v=>v.id===r.id);
  const current = detail && (selected(detail) || detail);
  const shown = tab==='catalog' ? catalog.items : tab==='ai' ? picks : refs;
  const full = refs.length>=maxRefs;
  const canFind = !!brief.trim()&&!inputIssue;
  const targetName=target==='kv'?'主视觉':'包装设计';
  const jump = (n:number) => { page(n); panel.current?.scrollTo(0,0) };
  const keywords = (x:string) => { Q(x);page(0) };
  function edit(v:Reference) { change(refs.map(r=>r.id===v.id?v:r)) }
  function toggle(r:Reference) {
    if (selected(r)) change(refs.filter(v=>v.id!==r.id));
    else if (!full) change([...refs,r]);
  }
  function stop() {
    if(!requestRef.current)return;
    requestRef.current.abort();
    requestRef.current=undefined;
    setFinding(undefined);
  }
  function close() {
    stop();
    setTab(undefined);
  }
  useEffect(()=>()=>requestRef.current?.abort(),[]);
  useEffect(()=>{
    if(!tab){stop();open(undefined);ask(false)}
    else panel.current?.scrollTo(0,0);
  },[tab]);
  useEffect(()=>{
    stop();setQuery('');recommend([]);failAI('');ask(false);open(undefined);
  },[inputVersion,breadth]);

  useEffect(()=>{
    if(tab!=='catalog')return;
    const controller=new AbortController();
    const {signal}=controller;
    read(true);failCatalog('');
    const timer=setTimeout(()=>{
      const search=new URLSearchParams({industry,technique,q,offset:String(offset),limit:'30'});
      api<Catalog & {available?:boolean}>(B+'/catalog?'+search,undefined,signal)
        .then(v=>{
          if(signal.aborted)return;
          setCatalog(v);
          if(v.available===false)failCatalog('本机图库暂不可用，若正同步请稍后重试。');
        })
        .catch(e=>{if(!signal.aborted){failCatalog(message(e));setCatalog(initial)}})
        .finally(()=>{if(!signal.aborted)read(false)});
    },q?230:0);
    return ()=>{controller.abort();clearTimeout(timer)};
  },[industry,technique,q,offset,tab,rep]);

  async function discover() {
    if(busy||finding||requestRef.current||!canFind||tab!=='ai')return;
    const request=new AbortController();
    const {signal}=request;
    requestRef.current=request;setFinding(request);failAI('');ask(false);
    try {
      const uploads=session?undefined:await Promise.all(files.map(encodeFile));
      if(signal.aborted)return;
      const response=await api<{items:Reference[]}>(B+'/recommend',{
        brief:brief.trim(),seed,target,breadth,sessionId:session?.id,
        uploads,
        exclude:Array.from(new Set([...refs,...picks].map(x=>x.id)))
      },signal);
      if(signal.aborted)return;
      recommend(response.items);setQuery(breadths[breadth]+' · 仅选中的图会用于本轮');
    } catch(e) { if(!signal.aborted)failAI(message(e)) }
    finally {
      if(requestRef.current===request){
        requestRef.current=undefined;
        if(!signal.aborted)setFinding(undefined);
      }
    }
  }
  function button(r:Reference) {
    const on=!!selected(r);
    return <button className={'bs-outline'+(on?' bs-active':'')} aria-pressed={on}
      disabled={busy||(!on&&full)} onClick={()=>toggle(r)}>{on?'✓ 已选':'+ 选作参考'}</button>;
  }
  const pending = picks.filter(p=>!selected(p)).slice(0,maxRefs-refs.length);
  if(!tab)return null;
  return <>
    <BrainstormDialog kind="bs-library" title="找参考" close={close}>
    <section className="bs-panel" ref={panel}>
    <div className="bs-tablist bs-tabs" role="group" aria-label="找参考">
      {(Object.keys(tabs) as Tab[]).map(k=>
        <button key={k} aria-pressed={tab===k} onClick={()=>setTab(k)}>
          {k==='catalog'?<Icon name="image"/>:k==='ai'?<Sparkles size={16} aria-hidden="true"/>:null}
          {tabs[k]}{k==='refs'&&' '+refs.length}
        </button>)}
    </div>
    {tab==='refs'&&refs.length>0&&<p className="bs-library-hint">点图编辑借鉴点，锁定可跨轮沿用。</p>}
    {tab==='catalog'&&<div className="bs-search bs-row">
      <input type="search" aria-label="检索图库" value={q} placeholder="搜索关键词、画面或手法" onChange={e=>keywords(e.target.value)}/>
      <select aria-label="行业" value={industry} onChange={e=>{I(e.target.value);page(0)}}>
        <option value="">所有行业</option>{catalog.industries.map(s=><option key={s}>{s}</option>)}</select>
      <select aria-label="手法" value={technique} onChange={e=>{T(e.target.value);page(0)}}>
        <option value="">所有手法</option>{catalog.techniques.map(s=><option key={s}>{s}</option>)}</select>
      <small>{catalog.total.toLocaleString('zh')} 张</small>
      {(q||industry||technique)&&<button onClick={()=>{keywords('');I('');T('')}}>重置</button>}
    </div>}
    {tab==='ai'&&canFind&&<>
      <div className="bs-ai-source">
        <strong>按你的{targetName}需求找图</strong>
        <p>{brief}</p>
        {!!seed.trim()&&<p>方向 · {seed}</p>}
      </div>
      <div className="bs-line bs-tools"><div className="bs-toggle">{(Object.keys(breadths) as (keyof typeof breadths)[]).map(k=>
        <button key={k} disabled={!!finding} aria-pressed={k===breadth} onClick={()=>widen(k)}>{breadths[k]}</button>)}</div>
        <button className="btn btn-dark bs-primary" disabled={busy||!!finding||!canFind} onClick={()=>ask(true)}>{finding?'正在为'+targetName+'找图…':picks.length?targetName+' · 换一批':'为'+targetName+'找图'}</button>
      </div>
      {picks.length>0&&<div className="bs-line bs-tools"><small>{query}</small>
        <button className="bs-outline" disabled={busy||!!finding||!pending.length} onClick={()=>change([...refs,...pending])}>
          {pending.length===picks.filter(p=>!selected(p)).length?'全部加入':'加入前 '+pending.length+' 张'}</button></div>}
    </>}
    {tab==='refs'&&refs.some(v=>!v.locked)&&<div className="bs-row bs-tools">
      <button disabled={busy} onClick={()=>change(refs.filter(v=>v.locked))}>移除未锁定</button></div>}
    {error&&<p role="alert" className="bs-warning">{error} {tab==='catalog'&&<button onClick={()=>reload(v=>v+1)}>重试</button>}</p>}
    {tab==='catalog'&&reading?<div className="bs-empty">正在读取图库…</div>
      :!shown.length&&!error?<div className="bs-empty">
      {tab==='catalog'?(q.trim()||industry||technique
        ?'没有匹配的图片，试试减少筛选条件。'
        :<>本机图库暂无可预览的图片。<br/><button className="bs-outline" onClick={()=>reload(v=>v+1)}>重新读取</button></>)
      :tab==='refs'?<>还没有选图。参考图可以留空。<br/>
        <button className="bs-outline" onClick={()=>setTab('catalog')}>去图库挑图</button></>
      :finding?'正在寻找合适的参考…'
      :!canFind?<><p>{inputIssue||'先写一句想法，或上传文字简报。'}</p>
          <p>AI 会根据简报推荐图片。</p>
          <div className="bs-row bs-pages">
            <button className="bs-outline" onClick={()=>{
              close();
              requestAnimationFrame(()=>document.getElementById('bs-brief-text')?.focus());
            }}>返回填写</button>
            <button className="bs-outline" onClick={()=>setTab('catalog')}>自己去挑图</button>
          </div></>
      :query?'没有匹配，试试换个范围。':'AI 会查看候选图，你来决定用哪几张。'}
    </div>:<div className="bs-refgrid">{shown.map(r=>{
      const v=selected(r)||r;
      return <figure key={r.id} className="bs-ref" data-id={r.id}>
        <button className="bs-image" aria-label={'查看参考 '+v.title} aria-pressed={!!selected(r)} onClick={()=>open(r)}>
          <img src={r.url} loading="lazy" alt={r.title}/></button>
        <figcaption className="bs-line"><span title={v.title}>{v.title||v.technique||v.id}</span>{button(r)}</figcaption>
        {tab!=='catalog'&&v.take&&<small className="bs-clamp">{v.take}</small>}
        {selected(r)&&<div className="bs-row bs-tight"><button onClick={()=>open(r)}>编辑借鉴点</button>
          <button aria-pressed={!!v.locked} disabled={busy} onClick={()=>edit({...v,locked:!v.locked})}>{v.locked?'已锁定':'锁定'}</button></div>}
      </figure>
    })}</div>}
    {tab==='catalog'&&catalog.total>30&&<div className="bs-row bs-pages">
      <button disabled={offset===0||reading} onClick={()=>jump(offset-30)}>← 上一页</button>
      <span>{1+offset/30} / {Math.ceil(catalog.total/30)}</span>
      <button disabled={offset+30>=catalog.total||reading} onClick={()=>jump(offset+30)}>下一页 →</button></div>}
    </section>
    <div className="bs-library-footer bs-line">
      <span role="status">已选 {refs.length} / {maxRefs}{finding?' · 正在找图':''}</span>
      {finding?<button className="bs-outline" onClick={stop}>中止找图</button>
        :<button className="btn btn-dark bs-primary" onClick={close}>完成选图</button>}
    </div>
    </BrainstormDialog>
    {confirm&&<BrainstormDialog title={'为'+targetName+'找图'} close={()=>ask(false)}>
      <div className="bs-pad">将把简报、上传的图片和图库候选图交给模型，为{targetName}寻找{breadths[breadth]}参考。可能产生费用。
        <div className="bs-actions"><button onClick={()=>ask(false)}>取消</button><button className="btn btn-dark bs-primary" onClick={discover}>确认找图</button></div>
      </div></BrainstormDialog>}
    {current&&<BrainstormDialog kind="bs-wide" title="查看参考" close={()=>open(undefined)}>
      <div className="bs-reference-detail"><img src={current.url} alt={current.title}/>
        <div className="bs-pad"><h3>{current.title}</h3>
          <small>{[current.industry,current.technique,current.tags].filter(Boolean).join(' · ')}</small>
          <div className="bs-line bs-tools">{button(current)}
            {/^https?:\/\//i.test(current.source)&&<a href={current.source} target="_blank" rel="noopener noreferrer">查看原出处 ↗</a>}</div>
          {selected(current)?<>
            <label className="bs-field"><span>借鉴点</span>
              <textarea rows={3} maxLength={1000} disabled={busy} value={current.take||''} placeholder="比如，只借构图中的尺度反差" onChange={e=>edit({...current,take:e.target.value})}/></label>
            <div className="bs-row bs-tight">{uses.map(u=><button key={u} className="bs-outline" disabled={busy||current.take?.includes(u)}
              onClick={()=>edit({...current,take:[current.take,u].filter(Boolean).join('、')})}>{u}</button>)}</div>
            <label className="bs-field"><span>避开</span><textarea rows={2} maxLength={1000} disabled={busy} value={current.avoid||''}
              placeholder="原图的品牌、文字与特定图案" onChange={e=>edit({...current,avoid:e.target.value})}/></label>
            <label className="bs-row bs-tools"><input type="checkbox" checked={!!current.locked} disabled={busy}
              onChange={e=>edit({...current,locked:e.target.checked})}/>锁定，后续轮次继续使用</label>
          </>:<><p>{current.take}</p><small>{full?'已达到本轮参考上限，先移除一张。':'选作参考后可编辑借鉴点与限制。'}</small></>}
          <div className="bs-actions"><button className="btn btn-dark bs-primary" onClick={()=>open(undefined)}>完成</button></div>
        </div></div></BrainstormDialog>}
  </>;
}
