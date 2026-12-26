import { useEffect, useMemo, useRef, useState } from 'react';
import { api, encodeFile } from '../live';
import { Logo } from './TopBar';
import { LogBar } from './LogBar';
import { Box } from 'lucide-react';
import { Icon } from './Icon';
import { B, maxParents, message, modes, note, refPayload, targets, where,
  type Director, type Draft, type Mode, type Piece, type Reply, type Round, type Session, type Summary, type Target } from './brainstormTypes';
import { BrainstormDialog, DownloadText } from './BrainstormDialog';
import { BrainstormGallery } from './BrainstormGallery';
import { galleryEntries, proposalDraft, proposalEntries, proposalLimit } from './brainstormProposal';
import type { Entry } from './brainstormArchive';
import References from './BrainstormReferences';
import './Brainstorm.css';
import PhotoStudio from './PhotoStudio';

interface Props {
  initialBrief:string; initialFiles:File[]; initialTarget?:Target;
  onBack:()=>void; onAdopt:(brief:string,files:File[],target:Target)=>void;
}
const blank:Draft={ brief:'',seed:'',target:'kv',refs:[] };
const pictures='.png,.jpg,.jpeg,.webp', documents='.txt,.md,.pdf,.docx,.pptx';
const accept=pictures+','+documents;
const imageFile=(file:File)=>/\.(png|jpe?g|webp)$/i.test(file.name);
const reviewCalls=(version?:Director['version'])=>version==='2.5'?12:8;
const directorCost=(version:Director['version'])=>version==='2.5'
  ?'约多 13 次模型调用，含 4 次创意潜力视觉复核，费用可能增加。'
  :'约多 9 次文字或视觉模型调用，费用可能增加。';
const hints:Record<Mode,string>={
  free:'从本轮材料出发，探索 10 个新方向。',
  extend:'沿用选中作品的创意，换场景或表现手法。',
  mix:'组合多张作品的亮点。',
  deepen:'选一张，细化构图、光影和质感。'
};
const issue=(files:File[])=>{
  const images=files.filter(imageFile);
  if(files.length>32)return '最多上传 32 个文件。';
  if(files.some(f=>!accept.split(',').some(ext=>f.name.toLowerCase().endsWith(ext))))return '请移除不支持的文件。支持图片、PDF、DOCX、PPTX、TXT 和 MD。';
  if(images.length>4||images.some(f=>f.size>8*1024*1024))return '最多 4 张图片，每张不超过 8 MB。';
  if(files.reduce((n,f)=>n+f.size,0)>28*1024*1024)return '全部文件合计不超过 28 MB。';
  if(files.some(f=>!f.size))return '请移除空文件。';
  return '';
};
// Bind a local extraction to the exact file selection. Removing or replacing
// a document must invalidate its text immediately, even while a read is pending.
function useBriefFiles(files:File[], invalid:string){
  const docs=useMemo(()=>files.filter(f=>!imageFile(f)),[files]);
  const [result,setResult]=useState<{docs:File[];text:string;error:string}>();
  useEffect(()=>{
    if(!docs.length||invalid)return;
    const controller=new AbortController();
    const {signal}=controller;
    async function read(){
      try{
        const uploads=await Promise.all(docs.map(encodeFile));
        if(signal.aborted)return;
        const {brief}=await api<{brief:string}>(B+'/brief',{uploads},signal);
        if(!brief?.trim())throw Error('简报中没有可读文字，请换一份文件。');
        if(!signal.aborted)setResult({docs,text:brief,error:''});
      }catch(e){
        if(!signal.aborted)setResult({docs,text:'',error:message(e)});
      }
    }
    void read();
    return ()=>controller.abort();
  },[docs,invalid]);
  const current=result?.docs===docs?result:undefined;
  return {text:current?.text||'',error:current?.error||'',pending:!!docs.length&&!invalid&&!current};
}
function Upload({ file,remove }:{file:File;remove:()=>void}) {
  const [url,setURL]=useState('');
  useEffect(()=>{
    if(!imageFile(file))return;
    const src=URL.createObjectURL(file);setURL(src);return ()=>URL.revokeObjectURL(src);
  },[file]);
  return <div className="bs-file bs-line">{url&&<img src={url} alt=""/>}<span>{file.name}</span>
    <button aria-label={'移除 '+file.name} onClick={remove}>×</button></div>;
}
function ProposalDialog({entries,dirty,close,onAdopt}:{
  entries:Entry[]; dirty:boolean; close:()=>void; onAdopt:Props['onAdopt'];
}){
  const [target,setTarget]=useState(entries.at(-1)!.round.target);
  const [pending,setPending]=useState(false);
  const [error,fail]=useState('');
  const current=useRef<AbortController|undefined>(undefined);
  useEffect(()=>()=>current.current?.abort(),[]);
  async function transfer(){
    if(current.current)return;
    const request=new AbortController();
    current.current=request;
    setPending(true);fail('');
    try{
      const {brief,files}=await proposalDraft(entries,request.signal);
      if(!request.signal.aborted)onAdopt(brief,files,target);
    }catch(e){
      if(!request.signal.aborted)fail(e instanceof TypeError?'读取原图失败，请重试。':message(e));
    }finally{current.current=undefined;setPending(false)}
  }
  return <BrainstormDialog title="转入新提案" close={close}>
    <div className="bs-pad">
      <p>将 {entries.length} 张作品、各自的创意说明和出图时的简报带入同一份提案草稿。</p>
      <div className="bs-transfer-list">{entries.map(({piece,round,n})=>
        <div key={piece.id} className="bs-row"><img src={piece.url} alt=""/>
          <span className="bs-code">{n}</span><span>{piece.title}</span><small>第 {round.number} 轮 · {targets[round.target]}</small>
        </div>)}</div>
      {entries.some(e=>e.round.target!==entries[0].round.target)&&
        <label className="bs-row bs-transfer-target">提案类型
          <select disabled={pending} value={target} onChange={e=>setTarget(e.target.value as Target)}>
            <option value="kv">{targets.kv}</option><option value="packaging">{targets.packaging}</option>
          </select>
        </label>}
      <p>因为附有图片，将使用常规提案。提交前可以继续修改，这一步不会启动生成。</p>
      {dirty&&<p className="bs-warning">下一轮的修改尚未保存。转入会放弃这些修改，可先取消并保存会话。</p>}
      {error&&<p role="alert" className="bs-warning">{error}</p>}
      <div className="bs-actions">
        <button onClick={close}>取消</button>
        <button disabled={pending} className="btn btn-dark bs-primary" onClick={()=>void transfer()}>
          {pending?'正在读取作品…':'转入新提案'}
        </button>
      </div>
    </div>
  </BrainstormDialog>;
}
type Confirm = {kind:'retry'; round:Round; piece?:Piece}|{kind:'review';round:Round}|{kind:'start'}|{kind:'leave'; go:()=>void};

function SessionMenu({back,create,disabled}:{back:()=>void;create:()=>void;disabled:boolean}) {
  const settings=window.webkit?.messageHandlers?.openModelSettings;
  const [open,toggle]=useState(false);
  const wrap=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open)return;
    const outside=(e:Event)=>{if(!wrap.current?.contains(e.target as Node))toggle(false)};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('focusin',outside);
    };
  },[open]);
  function close(){toggle(false);trigger.current?.focus()}
  return <div className="menu-wrap" ref={wrap} onKeyDown={e=>{if(open&&e.key==='Escape')close()}}>
    <button className="btn" ref={trigger} aria-expanded={open} onClick={()=>toggle(!open)}>
      <Icon name="menu"/>菜单
    </button>
    {open&&<div className="menu">
      <button className="menu-item" disabled={disabled} onClick={()=>{close();create()}}><Icon name="new"/>新建会话</button>
      <button className="menu-item" disabled={disabled} onClick={()=>{close();back()}}><Icon name="home"/>返回提案台</button>
      {settings&&<><div className="menu-sep"/>
        <button className="menu-item" onClick={()=>{close();settings.postMessage(null)}}><Icon name="menu"/>模型与 API…</button></>}
    </div>}
  </div>;
}

export default function Brainstorm({onBack,onAdopt,initialBrief,initialFiles,initialTarget}:Props) {
  const [s,setSession]=useState<Session>();
  const [version,nextVersion]=useState(0);
  const [inputVersion,changeInput]=useState(0);
  const [draft,setDraft]=useState<Draft>({...blank,brief:initialBrief,target:initialTarget||'kv'});
  const [files,setFiles]=useState(initialFiles);
  const [director,setDirector]=useState(false);
  const [directorVersion,setDirectorVersion]=useState<Director['version']>('2.4');
  const [setup,compose]=useState(true), [busy,wait]=useState(false);
  const [selected,pick]=useState<string[]>([]), [mode,setMode]=useState<Mode>('free');
  const [history,list]=useState<Summary[]>(), [confirm,ask]=useState<Confirm>();
  const [tab,setTab]=useState<'catalog'|'ai'|'refs'>();
  const [hasDirection,setDirectionOpen]=useState(false);
  const [preview,inspect]=useState(false);
  const [proposal,prepareProposal]=useState<Entry[]>();
  const [enlarged,viewUpload]=useState<Session['uploads'][number]>();
  const [finding,setFinding]=useState<AbortController>();
  const [dropping,drag]=useState(false);
  const picker=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>finding?.abort(),[finding]);
  const [error,fail]=useState(''),[success,say]=useState(''),[dirty,mark]=useState(false);
  const [pollError,warn]=useState('');
  const [photo,openPhoto]=useState(false);
  const revision=useRef(0), root=useRef<HTMLDivElement>(null);
  const rounds=s?.rounds||[], active=rounds.find(r=>r.status==='running');
  const completed=active?.images.filter(p=>p.status==='done').length;
  const parents=galleryEntries(rounds).filter(e=>selected.includes(e.piece.id)).map(({piece,n})=>({...piece,n}));
  const overLimit=selected.length>proposalLimit;
  function adopt(ids:string[]){
    try {prepareProposal(proposalEntries(rounds,ids));fail('')}
    catch(e){fail(message(e))}
  }
  const ids=mode==='free'?[]:selected;
  const missing=mode==='mix'&&ids.length<2?'至少勾选两张，才能融合。':mode==='deepen'&&ids.length!==1?'深化需要且只用一张母图。':
    mode==='extend'&&!ids.length?'请先勾选要延伸的作品。':'';
  const fileIssue=issue(files);
  const parsed=useBriefFiles(files,fileIssue);
  const images=files.filter(imageFile);
  const typed=/[^\s\p{Cc}\p{Cf}]/u.test(draft.brief)?draft.brief.trim():'';
  const brief=[typed,parsed.text].filter(Boolean).join('\n\n');
  const prepared={...draft,brief};
  const inputIssue=fileIssue||parsed.error||(brief.length>150000?'简报合计超过 15 万字，请缩短文字或移除部分文档。':'');
  const firstRound=rounds.length===0;
  const needBrief=firstRound&&!brief;
  const readIssue=parsed.pending?'正在读取简报…':inputIssue;
  const empty=!(typed||draft.seed.trim()||files.length||s?.uploads.length||draft.refs.length||ids.length);
  const materials=[
    typed&&'想法', parsed.text&&'文字简报', draft.seed.trim()&&'创意方向',
    !!images.length&&images.length+' 张上传图', !!s?.uploads.length&&s.uploads.length+' 张上传图',
    !!draft.refs.length&&draft.refs.length+' 张参考图', !!ids.length&&ids.length+' 张母图',
  ].filter(Boolean).join('、');
  const summary=needBrief?'写一句想法，或上传文字简报。':
    empty?'请提供本轮创意起点。':'本轮 · '+materials;
  const freeze=busy||!!active||!!finding;
  const header=()=>root.current?.scrollTo(0,0);
  function edit(v:Partial<Draft>){
    // Only changes to the creative inputs invalidate recommendations. Saving converts
    // attachments into session data, and picking a reference leaves the input unchanged.
    if(!v.refs)changeInput(n=>n+1);
    setDraft(d=>({...d,...v}));mark(true);fail('');say('');
  }
  function choose(types:string){
    if(picker.current){picker.current.accept=types;picker.current.click()}
  }
  function attach(items:FileList|null){
    if(!items?.length||freeze)return;
    const added=Array.from(items);
    if(s&&added.some(imageFile)){fail('保存后上传图片已固定。请使用「找参考」或新建会话。');return}
    setFiles(prev=>[...prev,...added]);
    edit({});
  }
  function select(v:string[]) {
    pick(v);
    if(!v.length)setMode('free');
    else if(mode==='free'||(mode==='deepen'&&v.length!==1)||(mode==='mix'&&v.length===1))setMode('extend');
  }
  function load(session?:Session) {
    setDirector(false);setDirectorVersion('2.4');setTab(undefined);drag(false);setDirectionOpen(!!session?.seed);
    setSession(session);nextVersion(v=>v+1);
    setDraft(session?{brief:session.brief,seed:session.seed,target:session.target,refs:session.refs}:blank);
    setFiles([]);select([]);list(undefined);mark(false);say('');fail('');warn('');
    compose(!session?.rounds.length);header();
  }
  function leave(go:()=>void){if(dirty)ask({kind:'leave',go});else go()}
  useEffect(()=>{
    if(!active||!s||busy)return;
    let stopped=false,timer:number;
    async function poll(id:string) {
      const rev=revision.current;
      try {
        const state=await api<Reply>(where(id));
        if(!stopped&&rev===revision.current){setSession(state.session);warn('')}
      } catch(e){if(!stopped)warn(message(e)+'　正在重新连接…')}
      if(!stopped)timer=window.setTimeout(()=>poll(id),1700);
    }
    timer=window.setTimeout(()=>poll(s.id),1200);
    return ()=>{stopped=true;window.clearTimeout(timer)};
  },[active?.id,s?.id,busy]);

  async function task(run:()=>Promise<void>){
    if(busy)return;
    revision.current++;wait(true);fail('');say('');
    try { await run() } catch(e){fail(message(e))}
    finally{ wait(false) }
  }
  function save(start=false) {
    if(freeze||readIssue||(start&&!canStart))return;
    // Consume the opt-in on submission, even if the response is interrupted.
    if(start){setDirector(false);setDirectorVersion('2.4')}
    void task(async()=>{
      const payload={...prepared,refs:draft.refs.map(refPayload)};
      let current=s;
      if(!current) {
        const uploads=await Promise.all(images.map(encodeFile));
        current=(await api<Reply>(B,{brief,seed:draft.seed,target:draft.target,uploads})).session;
        payload.brief=current.brief;
        setSession(current);setFiles([]);setDraft(d=>({...d,brief:payload.brief}));
      }
      if(start&&mode==='free'&&selected.length){
        for(const id of selected){
          if(current.favorites.includes(id))continue;
          current=(await api<Reply>(where(current.id),{action:'favorite',id,selected:true})).session;
          setSession(current);
        }
      }
      if(start||s||payload.refs.length){
        const request=start?{action:'start',...payload,mode,parentIds:ids,...(director?{director:true,directorVersion}:{})}:{action:'save',...payload};
        current=(await api<Reply>(where(current.id),request)).session;
      }
      setSession(current);setFiles([]);mark(false);setDraft({brief:current.brief,seed:current.seed,target:current.target,refs:current.refs});
      if(start){compose(false);select([]);header()}
      else say('已保存到会话历史')
    });
  }
  function action(params:object){
    if(s)void task(async()=>{setSession((await api<Reply>(where(s.id),params)).session)});
  }
  function favorite(items:string[],force=false){
    if(!s)return;
    void task(async()=>{
      for(const id of items){
        const saved=s.favorites.includes(id);
        if(force&&saved)continue;
        const state=await api<Reply>(where(s.id),{action:'favorite',id,selected:!saved});
        setSession(state.session);
      }
      if(force)say('勾选作品已加入候选')
    });
  }
  function go(){
    if(!confirm)return;
    ask(undefined);
    switch(confirm.kind){
      case 'leave': confirm.go();break;
      case 'start': save(true);break;
      case 'review': action({action:'review',roundId:confirm.round.id});break;
      case 'retry': action({action:'retry',roundId:confirm.round.id,id:confirm.piece?.id});break;
    }
  }
  const renderUpload=(file:File,index:number)=><Upload key={index} file={file} remove={()=>{
    setFiles(files.filter((_,i)=>i!==index));edit({});
  }}/>;
  const openSetup=()=>{compose(true);header()};
  const showGallery=()=>{compose(false);header()};
  const showDirection=hasDirection||!empty||rounds.length>0;
  const canStart=!freeze&&!needBrief&&!empty&&!missing&&!readIssue;
  const status=finding?'正在找参考…':busy?'正在处理…':readIssue||missing||summary;
  return <div className="bs" ref={root}><div className="bs-frame" data-round={rounds.length||undefined}>
    {setup&&<LogBar events={[]} expanded={false} onToggle={()=>{}} mode={null} live={false} idleText={status}/>}
    <header className="topbar">
      <div className="topbar-left"><Logo onClick={()=>leave(onBack)}/></div>
      <div className="topbar-right">
        <button className="btn" disabled={freeze} onClick={()=>openPhoto(true)}>摄影样机</button>
        <button className="btn" disabled={busy||!!finding} onClick={()=>void task(async()=>{
          list((await api<{sessions:Summary[]}>(B)).sessions);
        })}><Icon name="log"/>会话历史</button>
        <SessionMenu disabled={busy||!!finding} back={()=>leave(onBack)} create={()=>leave(()=>load())}/>
      </div>
    </header>
    {photo&&<PhotoStudio close={()=>openPhoto(false)} initial={draft.target}/>}
    {setup||!s?<main className="entry bs-setup">
      <div className="entry-box">
        {!!rounds.length&&<div className="bs-line">
          <button className="link-btn" disabled={!!finding} onClick={showGallery}>← 返回作品墙</button>
          <span className="eyebrow">第 {rounds.length+1} 轮</span>
        </div>}
        <fieldset disabled={freeze} className="bs-form">
          <div className="bs-line bs-intro">
            <h1 className="entry-title">创意脑暴</h1>
            <div className="bs-outputs" role="group" aria-label="生成类型">
              {(['kv','packaging'] as const).map(t=>
                <button type="button" key={t} className={'btn'+(draft.target===t?' btn-dark':'')}
                  aria-pressed={draft.target===t} onClick={()=>{if(t!==draft.target)edit({target:t})}}>
                  {t==='kv'?<Icon name="image" size={18}/>:<Box aria-hidden="true" size={18} strokeWidth={1.6}/>}
                  {targets[t]}
                </button>)}
            </div>
          </div>
          {!!rounds.length&&<section className="bs-next">
            <div className="bs-line">
              <h2>发散方式</h2>
              <div className="bs-toggle">{(Object.keys(modes) as Mode[]).map(k=>
                <button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{modes[k]}</button>)}</div>
            </div>
            <p className="bs-hint">{mode==='free'&&selected.length?'勾选的作品只收藏，本轮不参考。':hints[mode]}</p>
            {!!parents.length&&<div className="bs-row bs-chosen">{parents.map(p=>
              <button key={p.id} className="bs-outline" aria-label={'取消勾选 '+p.n} title={p.title}
                onClick={()=>select(selected.filter(id=>id!==p.id))}>
                {p.url&&<img src={p.url} alt=""/>}{p.n} ×
              </button>)}</div>}
            {missing&&<p className="bs-warning">{missing} <button onClick={showGallery}>去选作品 →</button></p>}
          </section>}
          <div className="bs-brief">
            <div className="bs-line bs-label-row">
              <label htmlFor="bs-brief-text">想法或简报
                {firstRound&&<span className="bs-required">必填</span>}
              </label>
              <input type="file" ref={picker} hidden multiple accept={accept}
                onChange={e=>{attach(e.target.files);e.target.value=''}}/>
              <button className="link-btn bs-import" title="TXT、MD、PDF、DOCX 或 PPTX，需包含文字"
                onClick={()=>choose(documents)}><Icon name="upload"/>上传简报</button>
            </div>
            <div className="bs-composer" data-dropping={dropping||undefined}>
              <span className="sr-only" id="bs-help" role="status">{status}</span>
              <textarea id="bs-brief-text" className="entry-input" rows={firstRound?4:3} aria-label="想法或简报"
                aria-required={firstRound&&!parsed.text}
                aria-describedby="bs-help" maxLength={150000} value={draft.brief} onChange={e=>edit({brief:e.target.value})}
                onDragOver={e=>{
                  if(!e.dataTransfer.types.includes('Files'))return;
                  e.preventDefault();e.dataTransfer.dropEffect='copy';
                  drag(true);
                }}
                onDragLeave={()=>drag(false)}
                onDrop={e=>{
                  if(!e.dataTransfer.types.includes('Files'))return;
                  e.preventDefault();drag(false);attach(e.dataTransfer.files);
                }}
                onKeyDown={e=>{
                  if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&!e.nativeEvent.isComposing){
                    e.preventDefault();
                    if(canStart)ask({kind:'start'});
                  }
                }}
                placeholder={parsed.text?'简报已读取，可以在这里补充想法。':draft.target==='kv'?
                  '例如，让中秋海报里的月亮变成一杯茶。':'例如，打开茶礼盒，月亮就升起来。'}/>
              {dropping&&<div className="bs-drop"><Icon name="upload" size={24}/>松开添加文件</div>}
            </div>
            {files.map((f,i)=>!imageFile(f)&&renderUpload(f,i))}
            {parsed.pending&&<small role="status">正在读取简报…</small>}
            {parsed.text&&!inputIssue&&<small role="status">简报已读取。</small>}
            {inputIssue&&<p className="bs-warning" role="alert">{inputIssue}</p>}
            {needBrief&&!empty&&!readIssue&&<p className="bs-missing">还需填写想法或上传文字简报。</p>}
          </div>
          <div className="entry-tools bs-extras" role="group" aria-label="补充素材，选填">
            <span className="bs-optional">选填</span>
            {!s&&<button className="btn" title="PNG、JPEG 或 WebP，也可直接拖入输入框" onClick={()=>choose(pictures)}>
              <Icon name="upload"/>上传图片
            </button>}
            <button className="btn" aria-haspopup="dialog" onClick={()=>setTab('catalog')}>
              <Icon name="image"/>找参考
            </button>
            <button className="link-btn" data-reserve={!showDirection||undefined}
              aria-expanded={hasDirection} aria-controls="bs-direction" onClick={()=>setDirectionOpen(!hasDirection)}>
              {hasDirection?'收起创意方向':draft.seed?'查看创意方向':'补充创意方向'}
            </button>
          </div>
          {!!images.length&&<div>
            {files.map((f,i)=>imageFile(f)&&renderUpload(f,i))}
            <small>保存后图片固定，每轮使用。</small>
          </div>}
          {!!s?.uploads.length&&<div className="bs-row bs-files">{s.uploads.map(f=>
            <button key={f.id} className="bs-thumb" title={f.name} aria-label={'查看上传图 '+f.name}
              onClick={()=>viewUpload(f)}><img alt={f.name} src={f.url}/></button>)}<small>每轮使用</small></div>}
          <label id="bs-direction" hidden={!hasDirection} className="bs-field">
            <span>{rounds.length?'本轮创意方向':'指定创意方向'} <small>选填</small></span>
            <textarea rows={2} maxLength={6000} value={draft.seed} onChange={e=>edit({seed:e.target.value})}
              placeholder="比如，只用茶汤的倒影表现月亮。"/>
          </label>
          {!hasDirection&&!!draft.seed&&<button className="bs-seed-summary" onClick={()=>setDirectionOpen(true)}>
            <b>创意方向</b><span>{draft.seed}</span></button>}
          {!!draft.refs.length&&<div className="bs-row bs-selection">
            {draft.refs.map(r=><div key={r.id} className="bs-small-ref">
              <button className="bs-ref-open" aria-label={'查看已选参考 '+r.title} onClick={()=>setTab('refs')}>
                <img src={r.url} alt={r.title}/>{r.locked&&<small>已锁定</small>}
              </button>
              <button className="bs-ref-remove" aria-label={'移除参考 '+r.title}
                onClick={()=>edit({refs:draft.refs.filter(x=>x.id!==r.id)})}>×</button>
            </div>)}
            <button onClick={()=>setTab('refs')} className="link-btn">编辑参考 · {draft.refs.length} 张</button>
          </div>}
          <div className="bs-director-option">
            <label className="bs-row">
              <input type="checkbox" checked={director} aria-describedby="bs-director-hint" onChange={e=>setDirector(e.target.checked)}/>
              创意总监评审
            </label>
            <div className="bs-row">
              {director&&<select aria-label="总监评审版本" value={directorVersion}
                onChange={e=>setDirectorVersion(e.target.value as Director['version'])}>
                <option value="2.5">V2.5 · 创意潜力</option>
                <option value="2.4">V2.4 · 提案组合</option>
                <option value="2.3">V2.3 · 经典</option>
              </select>}
              <small id="bs-director-hint">{director ? '14 选 10，出图后逐张评审。' : '仅本轮，额外消耗模型额度。'}</small>
            </div>
            {director&&<small className="bs-director-cost" role="status">{directorCost(directorVersion)}</small>}
          </div>
        </fieldset>
        {(error||pollError)&&<p className="bs-warning" role="alert">{error||pollError}</p>}
        {success&&<small role="status">{success}</small>}
        <div className="bs-submit">
          <button className="btn btn-dark btn-xl" disabled={!canStart} onClick={()=>ask({kind:'start'})}>
            {rounds.length>0&&modes[mode]+' · '}生成 10 张{draft.target==='kv'?'主视觉':'包装效果图'} <Icon name="arrow" size={18}/>
          </button>
        </div>
        <div className="bs-line bs-save" data-reserve={empty||undefined}>
          <button className="link-btn" disabled={freeze||!!readIssue} onClick={()=>save()}>保存会话</button>
          <button className="link-btn" disabled={!!finding||!!readIssue} onClick={()=>inspect(true)}>预览与导出</button>
        </div>
      </div>
      <References key={version} inputVersion={inputVersion} tab={tab} setTab={setTab} draft={prepared} finding={finding} setFinding={v=>{say('');setFinding(v)}}
        session={s} files={images} inputIssue={readIssue} change={refs=>edit({refs})} busy={freeze}/>
    </main>:<main className="bs-main">
      <BrainstormGallery key={version} session={s} selected={selected} select={select} busy={busy} error={error} favorite={favorite}
        review={round=>ask({kind:'review',round})} retry={(round,piece)=>ask({kind:'retry',round,piece})} adopt={id=>adopt([id])} edit={openSetup}/>
    </main>}
    {!setup&&<footer className="bs-bottom">
      {(error||pollError)&&<p className="bs-warning" role="alert">{error||pollError}</p>}
      {success&&<small role="status">{success}</small>}
      <div className="bs-line">
        {active?<><div role="status"><i className="dot dot-live"/>第 {active.number} 轮　已生成 {completed} / 10
          {active.director?.stage==='reviewing'?'　正在评审':<progress max={10} value={completed}/>}</div>
          <button disabled={busy} className="bs-outline" onClick={()=>action({action:'stop'})}>{active.director?.stage==='reviewing'?'停止评审':'停止生成'}</button></>:
        <><div className="bs-row"><span>勾选 {selected.length} / {maxParents}</span>
          {!!selected.length&&<><button disabled={busy} onClick={()=>select([])}>清空</button>
            <button disabled={busy} onClick={()=>favorite(selected,true)}>收藏勾选作品</button></>}</div>
          <div className="bs-row">
            {!selected.length?<small>♡ 收藏备用，勾选 1–{proposalLimit} 张转入新提案</small>:<>
              {overLimit&&<span className="bs-warning" role="status">转入提案最多 {proposalLimit} 张，请减少勾选。</span>}
              <button className="btn" disabled={busy||overLimit} onClick={()=>adopt(selected)}>转入新提案 · {selected.length} 张</button>
            </>}
            <button disabled={busy} className="btn btn-dark bs-primary" onClick={openSetup}>准备下一轮 <Icon name="arrow"/></button></div></>}
      </div>
    </footer>}
    {proposal&&<ProposalDialog entries={proposal} dirty={dirty} close={()=>prepareProposal(undefined)} onAdopt={onAdopt}/>}
    {enlarged&&<BrainstormDialog title={enlarged.name} kind="bs-wide" close={()=>viewUpload(undefined)}>
      <img className="bs-upload-preview" src={enlarged.url} alt={enlarged.name}/>
    </BrainstormDialog>}
    {preview&&<BrainstormDialog title="脑暴起点" close={()=>inspect(false)}>
      <div className="bs-pad">
        <div style={{whiteSpace:'pre-wrap'}}>{note(prepared)}</div>
        {images.length>0&&<p className="bs-muted">上传图片　{images.map(f=>f.name).join('、')}</p>}
        {s?.uploads.map(f=><p key={f.id}>{f.name}</p>)}
        <p>{modes[mode]}　{ids.map(id=>parents.find(p=>p.id===id)?.n).join('、')}</p>
        <div className="bs-actions"><DownloadText text={[note(prepared),modes[mode],...ids.map(id=>parents.find(p=>p.id===id)?.title),
          ...images.map(f=>f.name),...(s?.uploads.map(f=>f.name)||[])].join('\n')} name="脑暴起点" label="导出起点"/></div>
      </div></BrainstormDialog>}
    {history&&<BrainstormDialog title="会话历史" close={()=>list(undefined)}>
      <div className="bs-pad">{!history.length&&<p>还没有保存的会话。</p>}
        {history.map(h=><button className="bs-history" key={h.id} disabled={busy} onClick={()=>{
          list(undefined);leave(()=>void task(async()=>load((await api<Reply>(where(h.id))).session)))
        }}><span>{h.title}</span><small>{new Date(h.updatedAt).toLocaleString('zh-CN')}</small></button>)}
      </div></BrainstormDialog>}
    {confirm&&<BrainstormDialog title={{leave:'还有未保存的修改',start:'开始本轮脑暴',retry:'重试出图',review:'重新评审'}[confirm.kind]} close={()=>ask(undefined)}>
      <div className="bs-pad">
        {confirm.kind==='leave'?'离开会丢失本次未保存的修改。可以先返回保存会话。':
          confirm.kind==='review'?<>
            <p>只重新评审第 {confirm.round.number} 轮的 10 张作品，不重新出图。</p>
            <p>预计调用视觉模型 {reviewCalls(confirm.round.director?.version)} 次，服务重试另计，可能产生费用。已发出的请求在停止后仍可能计费。</p>
          </>:<>
          <p>{confirm.kind==='retry'?(confirm.piece?'仅重试这张作品。':'只重试本轮未完成项。'):
            targets[draft.target]+' · '+modes[mode]+' · 10 张。本轮使用'+materials+'。'+(!draft.refs.length?'未添加图库参考。':'')}</p>
          {confirm.kind==='start'&&director&&<p className="bs-director-notice">
            <b>创意总监 V{directorVersion}</b>　创意 14 选 10，生成后逐张评审 10 张作品。{directorVersion==='2.4'&&'另给出单稿或两稿互补的建议。'}{directorVersion==='2.5'&&'分别推荐值得和客户讨论的构思、当前稿件和提案组合。'}图库只用已选参考，建议不会自动采用。{directorCost(directorVersion)}
          </p>}
          {confirm.kind==='retry'&&confirm.round.director&&<p className="bs-director-notice">
            本轮已开启创意总监。{!confirm.round.images.length&&'将重新构思和筛选，预计调用模型 2 次。'}补齐 10 张后会自动评审，预计调用视觉模型 {reviewCalls(confirm.round.director?.version)} 次，服务重试另计。
          </p>}
          {confirm.kind==='start'&&mode==='free'&&!!selected.length&&<p>已勾选作品会存入候选，本轮不会使用这些图。</p>}
          <p className="bs-muted">简报和相关图片将发给已配置的模型，可能收费。停止后，已发出的请求仍可能计费。</p>
        </>}
        <div className="bs-actions"><button onClick={()=>ask(undefined)}>取消</button>
          <button className="btn btn-dark bs-primary" onClick={go}>{{leave:'放弃修改',start:'确认生成',retry:'确认重试',review:'确认评审'}[confirm.kind]}</button></div>
      </div></BrainstormDialog>}
  </div></div>;
}
