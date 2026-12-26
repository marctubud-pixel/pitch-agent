import {proposalDownload} from './proposalDownload';
import { useEffect, useRef, useState } from 'react';
import { api, encodeFile, endpoint, safeURL, projectStatus, type Asset, type Artifact, type Project, type Summary } from '../live';
import { Icon } from './Icon';
import {proposalFiles} from './proposalVersion';
import './ProposalVersion.css';

interface Entry { id:string; name:string; brand:string; client:string; industry:string; date?:string }
interface Catalog { projects:Entry[]; files:Asset[] }
const uploads = 'uploads';
const day = (date?:string) => date ? new Date(date).toLocaleDateString('zh-CN') : '';

export function Library({initialId, projects, close, open, pick, create, restored}:{
  initialId?:string; projects:Summary[]; close:()=>void; open?:(p:Project)=>void;
  restored?:(project:Project)=>void;
  pick?:(file:File)=>void; create?:()=>void;
}) {
  const [catalog,setCatalog] = useState<Catalog>({projects:[],files:[]});
  const [loading,setLoading] = useState(true);
  const [selected,select] = useState(initialId || ''), [mobile,setMobile] = useState(!!initialId);
  const [query,search] = useState(''), [industry,setIndustry] = useState(''), [client,setClient] = useState('');
  const [project,setProject] = useState<Project>(), [error,setError] = useState(''), [busy,setBusy] = useState(false);
  const [confirmId,confirm] = useState(''), [notice,announce] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    api<Catalog>('/api/library').then(c => { if(active) setCatalog(c) })
      .catch(e => { if(active) setError(e.message) })
      .finally(()=>{ if(active) setLoading(false) });
    return () => { active=false };
  }, []);
  useEffect(() => {
    const esc = (e:KeyboardEvent) => { if(e.key === 'Escape') close() };
    window.addEventListener('keydown',esc); return () => window.removeEventListener('keydown',esc);
  },[close]);
  const needle=query.trim().toLowerCase();
  const rows=catalog.projects.filter(x => (!client || x.client===client) && (!industry || x.industry===industry) &&
    [x.name,x.brand,x.client,x.industry,projects.find(p=>p.id===x.id)?.title || ''].some(v=>v.toLowerCase().includes(needle)));
  const entry=rows.find(x=>x.id===selected) || rows[0];
  const isUploads=selected===uploads;
  const id=isUploads ? undefined : entry?.id;
  useEffect(() => {
    let active=true; setProject(undefined); confirm(''); announce('');
    if(id) api<{project:Project}>(endpoint(id)).then(v=>{if(active)setProject(v.project)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[id]);
  const p=project?.id===id ? project : undefined;
  const clients=[...new Set(catalog.projects.map(x=>x.client).filter(Boolean))];
  const industries=[...new Set(catalog.projects.map(x=>x.industry).filter(Boolean))];
  const filtered=Boolean(client || industry || needle);
  function show(key:string){select(key);setMobile(true)}
  async function restore(restoreId:string) {
    if (!p || busy || !restoreId || restoreId!==confirmId) return;
    setBusy(true); announce(''); setError('');
    try {
      const {project:next}=await api<{project:Project}>(endpoint(p.id)+'/action',{
        kind:'restore_version', text:restoreId, expectedRevision:p.revision, opId:crypto.randomUUID(),
      });
      setProject(next); restored?.(next); confirm('');
      announce(next.versions?.at(-1)?.restoreId ? '已恢复。恢复前的进度已保存在版本历史首行。' :
        '已恢复。恢复前的原件不完整，仅留存剩余文件。');
    } catch(e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(false) }
  }
  async function upload(files:File[]) {
    setBusy(true); setError('');
    try {
      for(const file of files) {
        if(file.size > 12*1024*1024) throw Error(file.name+' 超过 12 MB');
        const saved=await api<Asset>('/api/library',await encodeFile(file));
        setCatalog(c=>({...c,files:[saved,...c.files]})); show(uploads);
      }
    } catch(e){setError(String(e))} finally {setBusy(false)}
  }
  async function attach(f:Asset) {
    const url=safeURL(f.url); if(!url || !pick) return;
    setBusy(true);
    try {const response=await fetch(url); if(!response.ok) throw Error('读取文件失败'); pick(new File([await response.blob()],f.name))}
    catch(e){setError(String(e))} finally {setBusy(false)}
  }
  function fileRow(f:Asset|Artifact,deck?:ReturnType<typeof proposalFiles>[number],historical=false) {
    const download=p && (deck || historical) && 'kind' in f && f.kind==='pptx' ? proposalDownload(p,f,historical) : undefined;
    const name=download?.name ?? f.name;
    const url=deck ? deck.url : download?.href ?? (f.url?.trim() && safeURL(f.url));
    return <li key={f.url} className={deck?.current?'pv-current':undefined}><Icon name="doc" size={20} className="doc-ico"/>
      <div className="lib-file-text"><strong>{name}</strong>
        {deck?.label ? <p className={deck.warning?'pv-warning':undefined}>{deck.label}</p> : <span>{f.name.split('.').pop()?.toUpperCase()}</span>}
      </div>
      <div className="lib-file-act">{url ? <>
        <a className="link-btn" href={url} download={name} aria-label={download ? '下载 '+(deck?.label ? deck.label+' ' : '')+name : undefined}>下载</a>
        {pick && <button className="btn btn-sm" disabled={busy} onClick={()=>attach(f)}>加入参考资料</button>}
      </> : <small>暂不可用</small>}</div></li>
  }
  function fileRows(files:Asset[],historical=false) {
    return <ul className="lib-files">{files.map(f=>fileRow(f,undefined,historical))}</ul>
  }
  const decks=p ? proposalFiles(p) : [];
  const files=p ? [...(p.attachments || []),...p.artifacts.filter(a=>a.kind!=='pptx')] : [];
  return <div className={'sheet lib '+(mobile?'show-detail':'')} role="dialog" aria-label="比稿资料库">
    <div className="sheet-bar"><button className="back-link" onClick={close}>← {create?'回到首页':'返回'}</button>
      <span className="mono-label">{new URLSearchParams(location.search).get('personal') === '1' ? '个人资料库' : '本机资料库'}</span></div>
    <div className="sheet-scroll"><div className="lib-doc">
      <header className="lib-head"><div><h1>比稿资料库</h1></div>
        <div className="lib-linked"><span className="mono-label">已归档项目</span><strong>{catalog.projects.length}</strong><span className="mono-label">个</span></div></header>
      <div className="lib-tools">
        <input aria-label="搜索资料库" className="lib-search" type="search" placeholder="搜索客户、品牌、行业或项目名" value={query} onChange={e=>search(e.target.value)}/>
        <select aria-label="按客户筛选" className="lib-select" value={client} onChange={e=>setClient(e.target.value)}><option value="">全部客户</option>{clients.map(x=><option key={x}>{x}</option>)}</select>
        <input className="sr-only" type="file" ref={input} multiple onChange={e=>{const f=Array.from(e.target.files || []);e.target.value='';void upload(f)}}/>
        <button className="btn" disabled={busy} onClick={()=>input.current?.click()}><Icon name="upload"/>上传过往文件</button>
        {create && <button className="btn" onClick={create}>新建提案</button>}
      </div>
      <div className="lib-chips" role="group" aria-label="按行业筛选">{['',...industries].map(x=><button key={x} className={x===industry?'is-on':''} aria-pressed={x===industry} onClick={()=>setIndustry(x)}>{x || '全部'}</button>)}
        {filtered && <button className="link-btn" onClick={()=>{search('');setClient('');setIndustry('')}}>清除筛选</button>}</div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="lib-panes"><section className="lib-list"><h2 className="col-title">过往项目 <span>{rows.length} / {catalog.projects.length}</span></h2>
        {!!catalog.files.length && <button className={'lib-row is-uploads '+(isUploads?'is-on':'')} onClick={()=>show(uploads)}><span className="lib-row-name">我上传的文件</span><span className="lib-row-meta">{catalog.files.length} 份原件</span></button>}
        {loading && <p className="empty" role="status">正在读取资料库…</p>}
        {!loading && !error && !rows.length && <p className="empty" role="status">
          {filtered?'没有匹配项目，请清除筛选。':'暂无项目。新建提案或上传文件即可开始。'}
        </p>}
        {rows.map(x=><button key={x.id} className={'lib-row '+(id===x.id?'is-on':'')} aria-current={id===x.id} onClick={()=>show(x.id)}>
          <span className="lib-row-top"><span className="lib-row-name">{x.name}</span><span className="time">{day(x.date)}</span></span>
          <span className="lib-row-meta">{[x.client,x.brand].filter(Boolean).join(' · ')}</span>
          {x.industry && <span className="lib-row-foot"><span className="chip">{x.industry}</span></span>}</button>)}</section>
      <section className="lib-detail"><button className="back-link lib-back" onClick={()=>setMobile(false)}>← 项目列表</button>
        {entry && !isUploads && !p && !error && <p className="empty" role="status">正在打开项目…</p>}
        {isUploads ? <><h2 className="lib-title">我上传的文件</h2>{fileRows(catalog.files)}</> : entry && p && <>
          <header className="lib-current">
            <div><p className="mono-label">{[projectStatus(p), day(entry.date)].filter(Boolean).join(' · ')}</p>
              <h2 className="lib-title">{entry.name}</h2></div>
            {open && <button className="btn btn-dark" onClick={()=>open(p)}>进入这个项目 →</button>}
          </header>
          {!!decks.length && <section className="lib-decks">
            <h3 className="sub-title">{p.fullProposal?'提案 PPT':'当前 PPT'} · {decks.length}</h3>
            <ul className="lib-files">{decks.map(deck=>fileRow(deck.file,deck))}</ul>
          </section>}
          <details className="lib-group" key={'brief-'+p.id}>
            <summary>项目简报</summary>
            <dl className="lib-meta">{[['客户',entry.client],['品牌',entry.brand],['行业',entry.industry]].filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <p className="lib-desc">{p.brief}</p>
          </details>
          {!!files.length && <details className="lib-group" key={'files-'+p.id}>
            <summary>{decks.length?'其他文件':'项目文件'} · {files.length}</summary>{fileRows(files)}
          </details>}
          {!files.length && !decks.length && <p className="empty">这个项目还没有文件。</p>}
          {!!p.versions?.length && <details className="lib-group" key={'history-'+p.id}
            onToggle={e=>{if(!e.currentTarget.open)confirm('')}}>
            <summary>版本历史 · {p.versions.length}</summary>
            <section className="nf-versions" aria-label="版本历史">
            {notice && <p role="status">{notice}</p>}
            {p.status==='running' && !pick && <p>当前任务结束后可恢复历史版本。</p>}
            {p.versions.map((v,i)=><div className="nf-version" key={v.restoreId || v.at+i}>
              <div className="nf-version-row">
                <span><strong>{v.restoreLabel || '第 '+(i+1)+' 版'}</strong><time>{new Date(v.at).toLocaleString('zh-CN',{hour12:false})}</time></span>
                {!pick && v.restoreId && p.status!=='running' && confirmId!==v.restoreId &&
                  <button className="btn btn-sm" disabled={busy} onClick={()=>{confirm(v.restoreId!);announce('')}}>恢复此版</button>}
              </div>
              {v.restoreUnavailable && <small>{v.restoreUnavailable}</small>}
              {!v.restoreId && !v.restoreUnavailable && <small>只保留文件，无法恢复整案。</small>}
              {!pick && v.restoreId && confirmId===v.restoreId && <div className="nf-restore">
                <p>将恢复当时的方案、附件与流程进度。会先保存当前进度，不会启动生成。缺失或损坏的原件无法还原。</p>
                <button className="btn btn-dark btn-sm" disabled={busy} onClick={()=>restore(v.restoreId!)}>确认恢复</button>
                <button className="link-btn" disabled={busy} onClick={()=>confirm('')}>取消</button>
                {error && <p role="alert">{error}</p>}
              </div>}
              {!!v.artifacts.length && <details><summary>查看文件 · {v.artifacts.length}</summary>{fileRows(v.artifacts,true)}</details>}
            </div>).reverse()}
            </section>
          </details>}
        </>}</section></div></div></div></div>
}
