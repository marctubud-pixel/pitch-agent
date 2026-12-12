import { useEffect, useRef, useState } from 'react';
import { api, encodeFile } from '../live';
import { Logo } from './TopBar';
import { Icon } from './Icon';
import { B, code, maxParents, message, modes, note, refPayload, targets, where,
  type Draft, type Mode, type Piece, type Reply, type Round, type Session, type Summary, type Target } from './brainstormTypes';
import { BrainstormDialog, DownloadText } from './BrainstormDialog';
import { BrainstormGallery } from './BrainstormGallery';
import References from './BrainstormReferences';
import './Brainstorm.css';

interface Props {
  initialBrief:string; initialFiles:File[]; initialTarget?:Target;
  onBack:()=>void; onAdopt:(brief:string,files:File[],target:Target)=>void;
}
const blank:Draft={ brief:'',seed:'',target:'kv',refs:[] };
const accept='.png,.jpg,.jpeg,.webp,.txt,.md,.pdf,.docx,.pptx';
const imageFile=(file:File)=>/\.(png|jpe?g|webp)$/i.test(file.name);
const hints:Record<Mode,string>={
  free:'只用当前简报、创意原点和参考图，十张分别探索不同方向。',
  extend:'保留所选作品的创意关系，尝试不同场景或视觉表达。',
  mix:'从多张母图中提取不同优点，组合出新的表达。',
  deepen:'围绕一张母图，细化构图、色彩、光线和质感。'
};
const issue=(files:File[])=>{
  const images=files.filter(imageFile);
  if(files.some(f=>!accept.split(',').some(ext=>f.name.toLowerCase().endsWith(ext))))return '请移除不支持的文件。支持图片、PDF、DOCX、PPTX、TXT 和 MD。';
  if(images.length>4||images.some(f=>f.size>8*1024*1024))return '最多 4 张图片，每张不超过 8 MB。';
  if(files.reduce((n,f)=>n+f.size,0)>28*1024*1024)return '全部文件合计不超过 28 MB。';
  if(files.some(f=>!f.size))return '请移除空文件。';
  return '';
};
function Upload({ file,remove }:{file:File;remove:()=>void}) {
  const [url,setURL]=useState('');
  useEffect(()=>{
    if(!imageFile(file))return;
    const src=URL.createObjectURL(file);setURL(src);return ()=>URL.revokeObjectURL(src);
  },[file]);
  return <div className="bs-file bs-line">{url&&<img src={url} alt=""/>}<span>{file.name}</span>
    <button aria-label={'移除 '+file.name} onClick={remove}>×</button></div>;
}
async function proposalImage(p:Piece) {
  const response=await fetch(p.url!);
  if(!response.ok)throw Error('未能读取作品原图。');
  let blob=await response.blob();
  if(blob.type==='image/webp'){
    const im=new Image();
    im.src=p.url!;await im.decode();
    const canvas=document.createElement('canvas');
    canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('无法将图片转换为 PNG。');
    ctx.drawImage(im,0,0);
    blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('无法读取原图。'))));
  }
  const suffix=blob.type==='image/jpeg'?'jpg':'png';
  return new File([blob],'脑暴-'+p.id+'.'+suffix,{type:blob.type});
}
type Confirm = {kind:'retry'; round:Round; piece?:Piece}|{kind:'start'}|{kind:'adopt'; piece:Piece; round:Round}|{kind:'leave'; go:()=>void};

function OutputIllustration({target}:{target:Target}) {
  return <svg viewBox="0 0 68 58" width="68" height="58" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    {target==='kv'?<>
      <path d="M19 5h35v46H19z" fill="#fffdf6"/>
      <circle cx="40" cy="20" r="9" fill="#dd6742" stroke="none"/>
      <path d="M19 35l11-11 11 11 7-6 6 6v5H19z" fill="currentColor"/>
      <path d="M23 45h17m-26-31v41h32"/>
    </>:<>
      <path d="M11 14 40 5l18 9v31l-28 9-19-10z" fill="#fffdf6"/>
      <path d="M11 14l19 9v31l-19-10z" fill="#e5e0d4"/>
      <path d="M30 23l28-9M24 10l19 9"/>
      <ellipse cx="44" cy="33" rx="7" ry="8" transform="rotate(26 44 33)" fill="#dd6742" stroke="none"/>
      <path d="M37 46l14-4"/>
    </>}
  </svg>;
}

export default function Brainstorm({onBack,onAdopt,initialBrief,initialFiles,initialTarget}:Props) {
  const [s,setSession]=useState<Session>();
  const [version,nextVersion]=useState(0);
  const [inputVersion,changeInput]=useState(0);
  const [draft,setDraft]=useState<Draft>({...blank,brief:initialBrief,target:initialTarget||'kv'});
  const [files,setFiles]=useState(initialFiles);
  const [setup,compose]=useState(true), [busy,wait]=useState(false);
  const [selected,pick]=useState<string[]>([]), [mode,setMode]=useState<Mode>('free');
  const [history,list]=useState<Summary[]>(), [confirm,ask]=useState<Confirm>();
  const [tab,setTab]=useState<'catalog'|'ai'|'refs'>();
  const [hasDirection,setDirectionOpen]=useState(false);
  const [preview,inspect]=useState(false);
  const [enlarged,viewUpload]=useState<Session['uploads'][number]>();
  const [finding,setFinding]=useState<AbortController>();
  const settings=window.webkit?.messageHandlers?.openModelSettings;
  useEffect(()=>()=>finding?.abort(),[finding]);
  const [error,fail]=useState(''),[success,say]=useState(''),[dirty,mark]=useState(false);
  const [pollError,warn]=useState('');
  const revision=useRef(0), root=useRef<HTMLDivElement>(null);
  const rounds=s?.rounds||[], active=rounds.find(r=>r.status==='running');
  const completed=active?.images.filter(p=>p.status==='done').length;
  const cards=rounds.flatMap(r=>r.images.map((p,index)=>({...p,n:code((r.number-1)*10+index)})));
  const parents=cards.filter(p=>selected.includes(p.id));
  const ids=mode==='free'?[]:selected;
  const missing=mode==='mix'&&ids.length<2?'至少勾选两张，才能融合。':mode==='deepen'&&ids.length!==1?'深化需要且只用一张母图。':
    mode==='extend'&&!ids.length?'请先勾选要延伸的作品。':'';
  const inputIssue=issue(files);
  const empty=!(draft.brief.trim()||draft.seed.trim()||files.length||s?.uploads.length||draft.refs.length||ids.length);
  const materials=[
    draft.brief.trim()&&'文字需求', draft.seed.trim()&&'指定的创意方向',
    !!files.length&&files.length+' 个文件', !!s?.uploads.length&&s.uploads.length+' 张上传图',
    !!draft.refs.length&&draft.refs.length+' 张图库参考', !!ids.length&&ids.length+' 张母图',
  ].filter(Boolean).join('、');
  const summary=empty?'还需要一个起点':'本轮将使用'+materials;
  const freeze=busy||!!active||!!finding;
  const header=()=>root.current?.scrollTo(0,0);
  function edit(v:Partial<Draft>){
    // Only changes to the creative inputs invalidate recommendations. Saving converts
    // attachments into session data, and picking a reference leaves the input unchanged.
    if(!v.refs)changeInput(n=>n+1);
    setDraft(d=>({...d,...v}));mark(true);fail('');say('');
  }
  function select(v:string[]) {
    pick(v);
    if(!v.length)setMode('free');
    else if(mode==='free'||(mode==='deepen'&&v.length!==1)||(mode==='mix'&&v.length===1))setMode('extend');
  }
  function load(session?:Session) {
    setTab(undefined);setDirectionOpen(!!session?.seed);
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
    if(freeze)return;
    void task(async()=>{
      const payload={...draft,refs:draft.refs.map(refPayload)};
      let current=s;
      if(!current) {
        const uploads=await Promise.all(files.map(encodeFile));
        current=(await api<Reply>(B,{brief:draft.brief,seed:draft.seed,target:draft.target,uploads})).session;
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
        const request=start?{action:'start',...payload,mode,parentIds:ids}:{action:'save',...payload};
        current=(await api<Reply>(where(current.id),request)).session;
      }
      setSession(current);mark(false);setDraft({brief:current.brief,seed:current.seed,target:current.target,refs:current.refs});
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
      case 'retry': action({action:'retry',roundId:confirm.round.id,id:confirm.piece?.id});break;
      case 'adopt': {
        const {piece:p,round:r}=confirm;
        void task(async()=>{
          const file=await proposalImage(p);
          const composeText=(brief:string)=>[brief,r.seed&&'创意原点　'+r.seed,'脑暴采用方向　'+p.title,p.idea,
            '请参考所附作品发展提案，品牌与产品信息以原始简报为准。'].filter(Boolean).join('\n\n');
          const complete=composeText(r.brief);
          const long=r.brief.length>60000||complete.length>64000;
          const adopted=long?[file,new File([r.brief],'脑暴原始简报.txt',{type:'text/plain'})]:[file];
          onAdopt(long?composeText('完整原始简报见附件「脑暴原始简报.txt」。'):complete,adopted,r.target);
        });
      }
    }
  }
  const openSetup=()=>{compose(true);header()};
  const showGallery=()=>{compose(false);header()};
  return <div className="bs" ref={root}><div className="bs-frame">
    <header className="bs-header bs-line">
      <div className="bs-row"><Logo onClick={()=>leave(onBack)}/><span className="bs-muted">/</span><b>创意脑暴</b>
        <span className="bs-code">BRAINSTORM</span></div>
      <div className="bs-row bs-tight">
        {settings&&<button onClick={()=>settings.postMessage(null)}>模型与 API</button>}
        <button disabled={busy} onClick={()=>leave(onBack)}>返回提案台</button>
        <button disabled={busy||!!finding} onClick={()=>void task(async()=>{list((await api<{sessions:Summary[]}>(B)).sessions)})}>
          <Icon name="log"/>会话历史</button>
        <button className="bs-outline" disabled={busy||!!finding} onClick={()=>leave(()=>load())}><Icon name="plus"/>新建会话</button>
      </div>
    </header>
    {setup||!s?<main className="bs-main bs-setup">
      <div className="bs-line bs-intro">
        <h1 id="bs-output">{rounds.length ? '下一轮想生成什么？' : '这轮想生成什么？'}</h1>
        {!!rounds.length && <button className="bs-outline" disabled={!!finding} onClick={showGallery}>返回作品墙 →</button>}
      </div>
      <fieldset disabled={freeze} className="bs-form">
        <div className="bs-outputs" role="group" aria-labelledby="bs-output">
          {(['kv','packaging'] as const).map(t=>
            <button type="button" key={t} aria-label={targets[t]} className="bs-choice"
              aria-pressed={draft.target===t} onClick={()=>{if(t!==draft.target)edit({target:t})}}>
              <OutputIllustration target={t}/>
              <span><strong>{targets[t]}</strong><small>{t==='kv'?'海报、广告主画面':'包装外观、结构与材质'}</small></span>
              <span className="bs-tick">{draft.target===t&&<Icon name="check" size={14}/>}</span>
            </button>)}
        </div>
        {!!rounds.length&&<section className="bs-next">
          <div className="bs-line">
            <h2>这轮怎么做？</h2>
            <div className="bs-toggle">{(Object.keys(modes) as Mode[]).map(k=>
              <button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{modes[k]}</button>)}</div>
          </div>
          <p className="bs-hint">{mode==='free'&&selected.length?'已勾选的作品会存入候选，本轮不会参考它们。':hints[mode]}</p>
          {!!parents.length&&<div className="bs-row bs-tight bs-tools">{parents.map(p=>
            <button key={p.id} className="bs-outline" aria-label={'取消勾选 '+p.n}
              onClick={()=>select(selected.filter(id=>id!==p.id))}>{p.n} ×</button>)}</div>}
          {missing&&<p className="bs-warning">{missing} <button onClick={showGallery}>去选作品 →</button></p>}
        </section>}
        <section className="bs-inputs">
          <div className="bs-line bs-input-heading">
            <h2>{rounds.length?'本轮起点':'从什么开始？'}</h2>
            <p id="bs-help" className="bs-hint">{ids.length?'已选作品可以直接使用，也可以继续补充要求。':
              s?.uploads.length?'上传的图片会继续使用，也可以补充文字或从图库选图。':
              s?'可以修改文字需求或从图库选图。':'写一句想法、上传文件或从图库选图，任选一种即可。'}</p>
          </div>
          <div className="bs-composer">
            <textarea rows={rounds.length?3:4} aria-label="想法或简报" aria-describedby="bs-help" maxLength={150000}
              value={draft.brief} onChange={e=>edit({brief:e.target.value})}
              placeholder={draft.target==='kv'?'写下想法，或粘贴完整简报。例如，给中秋新茶做一张海报，让月亮看起来可以喝。':
                '写下想法，或粘贴完整简报。例如，设计一款茶礼盒，打开盒盖就能看到月亮升起。'}/>
            {files.map((f,i)=><Upload key={i} file={f} remove={()=>{setFiles(files.filter((_,k)=>i!==k));edit({})}}/>)}
            {!!s?.uploads.length&&<div className="bs-row bs-files">{s.uploads.map(f=>
              <button type="button" className="bs-thumb" key={f.id} title={f.name} aria-label={'查看上传图 '+f.name}
                onClick={()=>viewUpload(f)}><img alt={f.name} src={f.url}/></button>)}</div>}
            <div className="bs-line bs-composer-tools">
              {!s?<label className="bs-upload" title="支持 PNG、JPEG、WebP、TXT、MD、PDF、DOCX 和 PPTX">
                <Icon name="clip"/>上传图片或简报
                <input type="file" className="sr-only" accept={accept} multiple onChange={e=>{
                  setFiles([...files,...Array.from(e.target.files||[])]);e.target.value='';edit({})
                }}/></label>:<small>{s.uploads.length?'上传图每轮都会使用':'添加新附件请新建会话'}</small>}
              {(hasDirection || !empty || rounds.length>0) && <button className="bs-direction-btn"
                aria-expanded={hasDirection} aria-controls="bs-direction"
                onClick={()=>setDirectionOpen(!hasDirection)}>
                {!hasDirection&&!draft.seed&&<Icon name="plus"/>}
                {hasDirection?'收起创意方向':draft.seed?'查看创意方向':'补充创意方向'}
              </button>}
            </div>
          </div>
          {!!inputIssue?<p className="bs-warning" role="alert">{inputIssue}</p>:!!files.length&&
            <small className="bs-attachment-note">最多 4 张图片，简报文件会转成文字。保存后附件固定。</small>}
          <label id="bs-direction" hidden={!hasDirection} className="bs-field">
            <span>{rounds.length?'本轮创意方向':'指定创意方向'} <small>选填</small></span>
            <textarea rows={2} maxLength={6000} value={draft.seed} onChange={e=>edit({seed:e.target.value})}
              placeholder="例如，所有方案都用茶汤的倒影来表现月亮。留空由 AI 构思。"/>
          </label>
          {!hasDirection&&!!draft.seed&&<button className="bs-seed-summary" onClick={()=>setDirectionOpen(true)}>
            <b>创意方向</b><span>{draft.seed}</span></button>}
        </section>
        <section className="bs-library-entry">
          <div className="bs-line">
            <div>
              <h2>参考图库 <small>{draft.refs.length?'已选 '+draft.refs.length+' 张':'可选'}</small></h2>
              <p className="bs-hint">{draft.refs.length?'参考图只用于本轮。想沿用到下一轮，可以锁定。':
                '自己挑图可以直接开始。写下想法或上传资料后，AI 可为'+(draft.target==='kv'?'主视觉':'包装设计')+'推荐图片。'}</p>
            </div>
            <div className="bs-row">
              <button className="bs-outline" onClick={()=>setTab('catalog')}><Icon name="image"/>自己挑图</button>
              <button className="bs-outline" onClick={()=>setTab('ai')}>AI 找参考 <Icon name="arrow" size={15}/></button>
            </div>
          </div>
          {!!draft.refs.length&&<div className="bs-row bs-selection">
            {draft.refs.map(r=><div key={r.id} className="bs-small-ref">
              <button className="bs-ref-open" aria-label={'查看已选参考 '+r.title} onClick={()=>setTab('refs')}>
                <img src={r.url} alt={r.title}/>{r.locked&&<small>已锁定</small>}
              </button>
              <button className="bs-ref-remove" aria-label={'移除参考 '+r.title}
                onClick={()=>edit({refs:draft.refs.filter(x=>x.id!==r.id)})}>×</button>
            </div>)}
            <button onClick={()=>setTab('refs')}>编辑借鉴点与锁定 →</button>
          </div>}
        </section>
      </fieldset>
      {!empty&&<div className="bs-row bs-save">
        <button disabled={freeze||!!inputIssue} onClick={()=>save()}>保存会话</button>
        <button disabled={!!finding} onClick={()=>inspect(true)}>预览与导出</button>
      </div>}
      <References key={version} inputVersion={inputVersion} tab={tab} setTab={setTab} draft={draft} finding={finding} setFinding={v=>{say('');setFinding(v)}}
        session={s} files={files} inputIssue={inputIssue} change={refs=>edit({refs})} busy={freeze}/>
    </main>:<main className="bs-main">
      <BrainstormGallery session={s} selected={selected} select={select} busy={busy} error={error} favorite={favorite}
        retry={(round,piece)=>ask({kind:'retry',round,piece})} adopt={(piece,round)=>ask({kind:'adopt',piece,round})} edit={openSetup}/>
    </main>}
    <footer className={setup?'bs-bottom bs-setup-bottom':'bs-bottom'}>
      {(error||pollError)&&<p className="bs-warning" role="alert">{error||pollError}</p>}
      {success&&<small role="status">{success}</small>}
      <div className="bs-line">
        {finding?<><small role="status"><i className="dot dot-live"/>AI 正在找图，已发出的请求可能产生费用。</small>
          <button className="bs-outline" onClick={()=>{finding.abort();setFinding(undefined);say('已中止找图')}}>中止找图</button></>:
        active?<><div role="status"><i className="dot dot-live"/>第 {active.number} 轮　已生成 {completed} / 10
          <progress max={10} value={completed}/></div>
          <button disabled={busy} className="bs-outline" onClick={()=>action({action:'stop'})}>停止生成</button></>:
        setup?<><div className="bs-feedback" aria-live="polite">
            <strong>{busy?'正在处理…':inputIssue?'请检查附件':missing||summary}</strong>
            <small>{settings&&'首次请先设置「模型与 API」。'}调用模型可能产生费用。</small>
          </div>
          <button className="bs-primary" disabled={freeze||empty||!!missing||!!inputIssue} onClick={()=>ask({kind:'start'})}>
            {rounds.length>0&&modes[mode]+' · '}生成 10 张{draft.target==='kv'?'主视觉':'包装效果图'} <Icon name="arrow"/></button></>:
        <><div className="bs-row"><span>勾选 {selected.length} / {maxParents}</span>
          {!!selected.length&&<><button onClick={()=>select([])}>清空</button>
            <button disabled={busy} onClick={()=>favorite(selected,true)}>收藏勾选作品</button></>}</div>
          <div className="bs-row"><small>心形只收藏，勾选参与下一轮</small>
            <button disabled={busy} className="bs-primary" onClick={openSetup}>准备下一轮 <Icon name="arrow"/></button></div></>}
      </div>
    </footer>
    {enlarged&&<BrainstormDialog title={enlarged.name} kind="bs-wide" close={()=>viewUpload(undefined)}>
      <img className="bs-upload-preview" src={enlarged.url} alt={enlarged.name}/>
    </BrainstormDialog>}
    {preview&&<BrainstormDialog title="脑暴起点" close={()=>inspect(false)}>
      <div className="bs-pad">
        <div style={{whiteSpace:'pre-wrap'}}>{note(draft)}</div>
        {files.length>0&&<p className="bs-muted">尚未解析的附件　{files.map(f=>f.name).join('、')}</p>}
        {s?.uploads.map(f=><p key={f.id}>{f.name}</p>)}
        <p>{modes[mode]}　{ids.map(id=>parents.find(p=>p.id===id)?.n).join('、')}</p>
        <div className="bs-actions"><DownloadText text={[note(draft),modes[mode],...ids.map(id=>parents.find(p=>p.id===id)?.title),
          ...files.map(f=>f.name),...(s?.uploads.map(f=>f.name)||[])].join('\n')} name="脑暴起点" label="导出起点"/></div>
      </div></BrainstormDialog>}
    {history&&<BrainstormDialog title="会话历史" close={()=>list(undefined)}>
      <div className="bs-pad">{!history.length&&<p>还没有保存的会话。</p>}
        {history.map(h=><button className="bs-history" key={h.id} disabled={busy} onClick={()=>{
          list(undefined);leave(()=>void task(async()=>load((await api<Reply>(where(h.id))).session)))
        }}><span>{h.title}</span><small>{new Date(h.updatedAt).toLocaleString('zh-CN')}</small></button>)}
      </div></BrainstormDialog>}
    {confirm&&<BrainstormDialog title={{leave:'还有未保存的修改',start:'开始本轮脑暴',retry:'重试出图',adopt:'转入新提案'}[confirm.kind]} close={()=>ask(undefined)}>
      <div className="bs-pad">
        {confirm.kind==='leave'?'离开会丢失本次未保存的修改。可以先返回保存会话。':
          confirm.kind==='adopt'?'将原始简报、所选方向的创意说明和这张图带入新提案。你可以在提交前继续修改。':<>
          <p>{confirm.kind==='retry'?(confirm.piece?'仅重试这张作品。':'只重试本轮未完成项。'):
            targets[draft.target]+' · '+modes[mode]+' · 10 张。本轮使用'+materials+'。'}</p>
          {confirm.kind==='start'&&mode==='free'&&!!selected.length&&<p>已勾选作品会存入候选，本轮不会使用这些图。</p>}
          <p className="bs-muted">简报及相关图片将交给已配置的模型处理，可能产生费用。中途停止时，已发出的请求仍可能计费。</p>
        </>}
        <div className="bs-actions"><button onClick={()=>ask(undefined)}>取消</button>
          <button className="bs-primary" onClick={go}>{{leave:'放弃修改',start:'确认生成',retry:'确认重试',adopt:'转入新提案'}[confirm.kind]}</button></div>
      </div></BrainstormDialog>}
  </div></div>;
}
