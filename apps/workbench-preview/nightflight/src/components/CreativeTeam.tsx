import {SelectedBook} from './SelectedBook';
import { PlansGallery, ReviewGroups, titleOnly } from './ProposalDesk';
import { useEffect, useRef, useState } from 'react';
import { STAGES, STAGE_BY_ID } from '../data/project';
import { canLock, phase, safeURL, type Artifact, type CreativeTeam, type Project, type TeamRoute } from '../live';
import type { StageId, BotStatus } from '../types';
import { BotCard } from './Bot';
import type { Act } from './ChatPanel';
import { Icon } from './Icon';
import { deriveProjectHeading } from './stageText';
import { TextStageOutput } from './TextStageOutput';
import { TeamProposal, locateChapter } from './TeamProposal';
import './CreativeTeam.css';

type Open = (id: StageId, name?: string) => void;
type Context = { p: Project; team: CreativeTeam };
const source = (p: Project, name?: string) =>
  name ? p.artifacts.find(f => f.name === name && f.kind === 'image') : undefined;
const sourceUrl = (p: Project, name?: string) => {
  const f = source(p, name);
  return f && safeURL(f.url);
};
const routeRole = { A: '主推', B: '备选一', C: '备选二' };
const pending = (p: Project) => p.error || p.creativeTeam?.progress || '当前阶段尚未产生内容。';
const teamStages: Record<StageId,string> = {
  brief: '简报与任务', research: '简报依据', strategy: '策略', copy: '文案与主题',
  visual: '视觉开发', layout: '版式', final: '终审与交付',
};
const details: Record<StageId,string> = {
  brief: '原始需求与交付范围', research: '按简报梳理人群与场景', strategy: '提案主张', copy: '构思与表达',
  visual: '选稿与创意融合', layout: '一套主推，两套备选', final: '复核意见与交付状态',
};
const isPaused = (p: Project) => p.status === 'failed' && p.error?.startsWith('已暂停');
export function teamStatus(p: Project): BotStatus {
  if (p.fullProposal && p.delivery?.cleared) return {state:'done',label:'已验收',detail:'一主两备'};
  if (p.fullProposal && ['stale','blocked'].includes(p.delivery?.state||'')) return {state:'blocked',label:'待处理',detail:'请查看终审意见'};
  if (isPaused(p)) return { state: 'idle', label:'已暂停', detail:'可继续当前阶段' };
  if (p.status === 'failed') return { state:'blocked', label:'执行中断', detail:p.fullProposal ? STAGE_BY_ID[p.stage].name : teamStages[p.stage] };
  if (p.status === 'running') return { state:'working', label:p.fullProposal ? STAGE_BY_ID[p.stage].name : teamStages[p.stage], detail:'创意团队执行中' };
  return { state:'waiting', label:'等你审看', detail:p.fullProposal ? STAGE_BY_ID[p.stage].name : teamStages[p.stage] };
}

export function TeamWorkspace({p,team,open,log,act,busy,library}: Context & {
  open: Open; log: () => void; act: Act; busy: boolean; library: () => void;
}) {
  const {decision, routes = [], candidates = []} = team;
  const main = routes.find(r => r.key === 'A');
  const heading = deriveProjectHeading(p);
  const cover = sourceUrl(p, main?.slides?.[0]?.preview);
  const status = teamStatus(p);
  const docs = STAGES.slice(0, 4).filter(s => s.id === 'brief' || p.artifacts.some(
    a => a.stage === s.id && a.kind === 'text' && !a.name.endsWith('.json')));
  const count = routes.filter(r => r.pptx && p.artifacts.some(f => f.kind === 'pptx' && f.name === r.pptx)).length;
  const tasks = [
    {title: decision ? '为什么选 ' + decision.main + '？' : '两组独立选稿', detail: candidates.length
      ? candidates.length + ' 张原稿 · 品牌与消费者视角' : '从十个视觉构思中独立提名', tab: 'selection', label:'选稿'},
    {title: decision ? decision.main + ' × ' + decision.borrow + ' 怎么合？' : '如何融合创意？',
      detail: '原稿与融合稿并排看', tab: 'fusion', label:'融合'},
    {title:'一主两备怎么讲？', detail: main ? '主推「' + main.theme + '」' : '比较三个提案角度', tab:'routes', label:'方向'},
    {title:'提案与下载', detail:count ? count + ' 套已生成 · 同页切换' : '整本预览与演讲备注', tab:'deck', label:'排版'},
  ];
  return <div className="ws-grid nf-team-workspace">
    <section className="col">
      <h2 className="col-title">主理人</h2>
      <BotCard bot={status}/>
      <p className="mode-line"><span>全自动 · 创意团队</span><span className="mute">KV 提案</span></p>
      <div className={'now-box ' + (p.status === 'failed' ? 'is-blocked' : '')}>
        <p role="status">{p.status === 'failed' ? p.error || status.label : (p.status==='running' && p.events.at(-1)?.text) || (p.fullProposal && routes.length===3 && '一套主推，两套备选。每套 '+main?.slides?.length+' 页。') || team.progress || status.label}</p>
        {p.status === 'running' && <span className="block-cursor" aria-hidden="true" />}
      </div>
      <div className="btn-row">
        <button type="button" className="btn" onClick={log}><Icon name="log"/>执行记录</button>
        {p.status === 'running' ? <button type="button" disabled={busy} className="btn" onClick={() => act('pause', '')}>暂停</button>
        : p.status === 'failed' ? <button type="button" disabled={busy} className="btn btn-dark" onClick={() => act('retry', '')}>
          {isPaused(p) ? '继续生成' : '重试当前阶段'}</button>
        : <button className="btn btn-dark" onClick={() => open('visual')}><Icon name="eye"/>查看选稿</button>}
      </div>
      <h2 className="col-title col-title-gap">接下来</h2>
      <p className="next-text">{p.status === 'running' ? '可随时看已生成的内容，打开预览不会中断流程。' :
        p.status === 'failed' ? '继续时会调用模型，已保存的内容仍可查阅。' :
        p.fullProposal && p.delivery?.state==='review' ? '在版式里同页比较三案，确认后到终审验收。' :
        p.fullProposal && p.delivery?.cleared ? '可下载三套提案，或在资料库恢复历史版本。' :
        p.delivery?.reason || '先看选稿和融合，再到提案页比较三套方案。'}</p>
      <h2 className="col-title col-title-gap">项目</h2>
      {heading.cardTitle && <p className="project-name">{heading.cardTitle}</p>}
      <p className="project-brief">{heading.cardBrief}</p>
    </section>
    <section className="col">
      <h2 className="col-title">任务</h2>
      {tasks.map(t => <button className="task" key={t.tab} onClick={() => open(t.tab === 'deck' ? 'layout' : 'visual', t.tab)}>
        <span className="task-title">{t.title}</span>
        <span className="task-detail">{t.detail}</span>
        <span className="task-foot"><span className="chip">{t.label}</span><span className="task-state">查看 ↗</span></span>
      </button>)}
    </section>
    <section className="col">
      <h2 className="col-title">提案阶段</h2>
      <ol className="stages">{STAGES.map(s => {
        const ph = phase(p, s.id);
        return <li key={s.id} className={'stage is-' + ph}>
          <button className="stage-head" onClick={() => open(s.id)}>
            <span className="stage-no">{s.index}</span><span className="stage-name">{p.fullProposal ? s.name : teamStages[s.id]}</span>
            <span className="stage-status">{ph === 'active' && p.status === 'running' && <span className="dot dot-live" />}
              {p.stage === s.id ? p.status === 'running' ? '进行中' : status.label : ph === 'done' ? '已完成' : '未开始'}</span>
          </button>
          <button className="stage-item" onClick={() => open(s.id)}><span>{p.fullProposal && s.index < 5 ? s.summary : details[s.id]}</span></button>
        </li>;
      })}</ol>
    </section>
    <section className="col">
      <h2 className="col-title">文档</h2>
      <ul className="docs">{docs.map(s => <li key={s.id}>
        <button onClick={() => open(s.id)}><Icon name="doc" className="doc-ico"/><span className="doc-text">
          <span className="doc-title">{p.fullProposal ? s.name : teamStages[s.id]}</span>
        </span></button>
      </li>)}</ul>
      <h2 className="col-title col-title-gap">提案视觉</h2>
      <div className="thumbs">{routes.length ? routes.map(r =>
        <button className="thumb" key={r.key} onClick={() => open('visual', 'routes/' + r.key)}>
          <img src={sourceUrl(p,r.kv)} alt={r.theme}/><span>{r.key} · {routeRole[r.key]}</span>
        </button>) : candidates.slice(0,3).map(c =>
          <button className="thumb" key={c.id} onClick={() => open('visual', 'selection/' + c.id)}>
            <img src={sourceUrl(p,c.file)} alt={c.title}/><span>原稿 {c.id}</span>
          </button>)}</div>
      {!routes.length && !candidates.length && <p className="empty">原稿生成后可在这里查看。</p>}
      <h2 className="col-title col-title-gap">提案预览</h2>
      {cover ? <button className="deck-thumb" onClick={() => open('layout')}>
        <img src={cover} alt={main?.theme}/><span className="deck-thumb-foot"><span>{count} 套提案{p.fullProposal ? ' · 每套 ' + main?.slides?.length + ' 页' : ''}</span><span>看整本 ↗</span></span>
      </button> : <p className="empty">排版后可预览、下载整套 PPT。</p>}
      <button type="button" className="btn lib-entry" onClick={library}><Icon name="library" />比稿资料库</button>
    </section>
  </div>;
}

const tabs = [
  ['brief','简报与策略'],['selection','选稿'],['fusion','创意融合'],
  ['routes','一主两备'],['deck','提案与下载'],['final','复核'],
] as const;
type Tab = typeof tabs[number][0];
// Replay existing views, including the same application page across all three presentations.
// Keep the cadence independent of the project's background status polling.
const shortTour: { tab: Tab; stage?: StageId; ms: number; original?: boolean; key?: TeamRoute['key']; page?: number }[] = [
  {tab:'selection',ms:4800},
  {tab:'fusion',ms:3000,original:true}, {tab:'fusion',ms:4200},
  {tab:'routes',ms:4000},
  {tab:'deck',page:1,ms:3000}, {tab:'deck',page:2,ms:2400}, {tab:'deck',page:3,ms:2400},
  {tab:'deck',page:4,ms:3000}, {tab:'deck',page:5,ms:2400},
  {tab:'deck',page:6,ms:3100}, {tab:'deck',key:'B',page:6,ms:2800}, {tab:'deck',key:'C',page:6,ms:2800},
  {tab:'deck',page:7,ms:2600}, {tab:'final',ms:4500},
];

const tourIntro: typeof shortTour = [
  {tab:'brief',stage:'brief',ms:3600}, {tab:'brief',stage:'research',ms:4200},
  {tab:'brief',stage:'strategy',ms:3800}, {tab:'brief',stage:'copy',ms:4000},
  ...shortTour.slice(0,4),
];
function proposalTour(routes: TeamRoute[]): typeof shortTour {
  if(routes.length===3 && routes.every(r=>r.plan?.origin?.cue && r.slides?.length)) {
    const deck=routes.flatMap(r=>r.slides!.filter(s=>r.key==='A'||[1,12,16,20,r.plan!.peak].includes(s.slot!))
      .map(s=>({tab:'deck' as const,key:r.key,page:s.slot,ms:s.slot===r.plan!.peak?4300:3000})));
    return [...tourIntro,...deck,{tab:'final',ms:4300}];
  }
  const legacy: typeof shortTour=[
  ...tourIntro,
  ...[1,3,5,7,9,11,12,13,14,15,16].map(page=>({tab:'deck' as const,page,ms:3000})),
  {tab:'deck',key:'B',page:16,ms:3300},{tab:'deck',key:'C',page:16,ms:3300},
  {tab:'deck',page:19,ms:3000},{tab:'deck',page:20,ms:3000},{tab:'final',ms:4300},
  ];
  return legacy.filter(frame=>!frame.page || !routes[0]?.direction?.design ||
    routes.find(r=>r.key===(frame.key||'A'))?.slides?.some(s=>s.slot===frame.page));
}
function canPlay(p: Project, team: CreativeTeam) {
  const { routes = [], candidates = [], decision, fusion, reviews } = team;
  return p.delivery?.state !== 'stale' && p.status !== 'running' && p.status !== 'failed' &&
    Boolean(decision && reviews?.length && sourceUrl(p,fusion)) &&
    candidates.length === 10 && candidates.every(c => sourceUrl(p,c.file)) &&
    routes.length === 3 && routes.every((r,i) => r.key === 'ABC'[i] &&
      p.artifacts.some(a => a.name === r.pptx && a.kind === 'pptx' && safeURL(a.url)) &&
      sourceUrl(p,r.kv) && r.slides && (p.fullProposal&&r.direction?.design
        ? r.slides.length>=(r.plan?13:15) && r.slides.length<=20 && r.slides.some(s=>[4,5,6].includes(s.slot??0)) && [1,3,7,8,10,12,15,16,17,18,19,20].every(n=>r.slides!.some(s=>s.slot===n))
        : r.slides.length === (p.fullProposal ? 20 : 7)) && r.slides.every(s => sourceUrl(p,s.preview)));
}
function fileLink(file?: Artifact) {
  const url = file && safeURL(file.url);
  return url && <a className="link-btn" href={url} download={file.name}>下载原件 ↓</a>;
}

export function TeamSheet({p,team,id,name,nav,close,act,busy}: Context & {
  act: Act; busy: boolean;
  id: StageId; name?: string; nav: Open; close: () => void;
}) {
  const {candidates = [], decision, routes:originalRoutes = [], reviews = [], brand, shopper} = team;
  const selected=p.focus?.result?.book;
  const routes=selected?originalRoutes.map(r=>r.key===selected.key?selected:r):originalRoutes;
  const [tab, requested, requestedPage] = name?.split('/') ?? [];
  const section: Tab = tabs.find(([key]) => key === tab)?.[0] ??
    (id === 'layout' ? 'deck' : id === 'visual' ? 'selection' : id === 'final' ? 'final' : 'brief');
  const [chosen, setChosen] = useState<string>(p.focus?.key??'A');
  const [original, setOriginal] = useState(false);
  const [zoom, setZoom] = useState('');
  const [pick, setPick] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const [step,setStep] = useState(-1);
  const [paused,setPaused] = useState(false);
  const ready = canPlay(p,team);
  const tour = p.fullProposal ? proposalTour(routes) : shortTour;
  const controls = useRef<HTMLDivElement>(null);
  const poster = (file: string, caption: string, candidate = '') =>
    <button type="button" className="ct-poster" aria-label={'查看' + caption}
      onClick={() => { if (candidate) setPick(candidate); else setZoom(file); }}>
      <img src={sourceUrl(p,file)} alt={caption}/>
    </button>;
  const byId = (i?: string) => candidates.find(c => c.id === i);
  const base = byId(decision?.main);
  const donor = byId(decision?.borrow);
  const active = routes.find(r => r.key === chosen) ?? routes[0];
  const featured = [...new Set([base, donor, ...(decision?.backups || []).map(byId), ...routes.map(r => candidates.find(c => c.file === r.kv)),
    ...candidates])].filter(c => c != null).slice(0, 3);
  const go = (t: Tab) => nav(t === 'deck' ? 'layout' : t === 'final' ? 'final' : t === 'brief' ? 'brief' : 'visual', t);
  const visualTabs = p.fullProposal && id==='visual' && <nav className="ct-subnav" aria-label="视觉开发">
    {tabs.slice(1,4).map(([key,label])=><button key={key} type="button" aria-current={key===section?'page':undefined}
      onClick={()=>go(key)}>{label}</button>)}
  </nav>;
  const next = (t: Tab, label: string) => <button type="button" className="btn btn-dark" onClick={() => go(t)}>{label} →</button>;
  const candidate = byId(pick);
  const currentFile = source(p,zoom || candidate?.file);
  const target = original ? base?.file : team.fusion;
  const judgement = (label: string, text?: string) => text && <div className="ct-note"><b>{label}</b><p>{text}</p></div>;
  const intro = (role: string, title: string) => <><p className="mono-label">{p.fullProposal?role.replace(/^0\d\s+/u,''):role}</p><h1>{title}</h1></>;
  const progress = <p className="pending" role="status">{pending(p)}</p>;
  useEffect(() => {
    const doc = scroll.current?.querySelector<HTMLElement>('[data-team-stage="' + id + '"]');
    if (doc) doc.scrollIntoView({block:'start'});
    else scroll.current?.scrollTo(0,0);
    setOriginal(section === 'fusion' && requested === 'original');
    if ((section === 'routes' || section === 'deck') && requested && ['A','B','C'].includes(requested)) setChosen(requested);
    if(section==='deck' && requestedPage && /^\d+$/.test(requestedPage))setPage(Math.max(0,Number(requestedPage)-1));
    if (section === 'selection' && requested) setPick(requested);
  }, [id, name, requested, requestedPage, section]);
  useEffect(() => {
    if (currentFile && !dialog.current?.open) dialog.current?.showModal();
  }, [currentFile]);
  function play(i: number) {
    const frame = tour[i];
    setPaused(false);
    setStep(frame ? i : -1);
    setChosen(frame?.key || 'A');
    setPage(locateChapter(routes.find(r=>r.key===(frame?.key||'A')),frame?.page||1));
    scroll.current?.scrollTo(0,0);
    if (frame?.stage) nav(frame.stage,'brief');
    else if (frame?.original) nav('visual','fusion/original');
    else go(frame?.tab || 'deck');
  }
  useEffect(() => {
    if (step < 0) return;
    if (!ready || currentFile) { setStep(-1); return; }
    const timeout = paused ? undefined : window.setTimeout(() => play(step + 1), tour[step].ms);
    const interrupt = (event: Event) => {
      if (event.target instanceof Node && controls.current?.contains(event.target)) return;
      window.clearTimeout(timeout);
      setStep(-1);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (['Enter',' ','Tab'].includes(e.key) && e.target instanceof Node && controls.current?.contains(e.target)) return;
      if (e.key === 'Escape') e.stopPropagation();
      window.clearTimeout(timeout);
      setStep(-1);
    };
    const onScroll = () => {
      if (scroll.current?.scrollTop) setPaused(true);
    };
    const panel = scroll.current;
    panel?.addEventListener('scroll',onScroll);
    document.addEventListener('click',interrupt,true);
    document.addEventListener('wheel',interrupt,true);
    document.addEventListener('touchmove',interrupt,true);
    document.addEventListener('keydown',handleKey,true);
    return () => {
      window.clearTimeout(timeout);
      panel?.removeEventListener('scroll',onScroll);
      document.removeEventListener('click',interrupt,true);
      document.removeEventListener('wheel',interrupt,true);
      document.removeEventListener('touchmove',interrupt,true);
      document.removeEventListener('keydown',handleKey,true);
    };
  }, [step,paused,ready,currentFile]);
  function routeArt(r: TeamRoute) {
    return <article key={r.key}>
      <div className="ct-cap"><b>{r.key}　{routeRole[r.key]}</b><span>{r.kv === team.fusion ? '融合稿' :
        '原稿 ' + (candidates.find(c => c.file === r.kv)?.id ?? '')}</span></div>
      {poster(r.kv,r.theme)}
      <h2>{r.theme}</h2><p>{r.why}</p>
      <button type="button" className={'btn' + (active?.key === r.key ? ' btn-dark' : '')}
        onClick={() => {setChosen(r.key);go('deck');}}>看 {r.key} 版提案 →</button>
    </article>;
  }
  return <div className="sheet ct-sheet">
    <div className="sheet-bar">
      <button type="button" className="back-link" onClick={close}>← 回到工作区</button>
      {p.fullProposal ? <nav className="sheet-tabs" aria-label="提案阶段">
        {STAGES.map(s=><button key={s.id} type="button"
          className={(s.id===id?'is-on ':'')+'st-'+phase(p,s.id)}
          aria-current={s.id===id} onClick={()=>nav(s.id)}>
          <span>{s.index}</span>{s.name}
        </button>)}
      </nav> : <nav className="sheet-tabs" aria-label="创意团队">
        {tabs.map(([key,label], i) => <button key={key} type="button" className={key === section ? 'is-on' : ''}
          aria-current={key === section ? 'page' : undefined} onClick={() => go(key)}>
          {i > 0 && <span>0{i}</span>}{p.fullProposal && key==='final' ? '终审' : label}
        </button>)}
      </nav>}
      {ready && <div className="ct-tour" ref={controls}>
        {step < 0 ? <button className="btn btn-sm" type="button" onClick={() => play(0)}>▷ 播放流程</button> : <>
          <span className="mono-label" aria-live="polite">{step + 1} / {tour.length}</span>
          <button className="btn btn-sm" type="button" onClick={() => setPaused(!paused)}>{paused ? '继续' : '暂停'}</button>
          <button className="link-btn" type="button" onClick={() => setStep(-1)}>退出</button>
        </>}
      </div>}
    </div>
    <div className="sheet-scroll" ref={scroll}>
      <div className={'ct-content'+(p.fullProposal?' ct-integrated':'')}>
        {(section!=='routes' || !active) && visualTabs}
        {section==='brief' && p.fullProposal && (id==='brief'||id==='research'||id==='strategy'||id==='copy') &&
          <article className="sheet-doc">
            <header className="sheet-head"><p className="mono-label">阶段 {STAGE_BY_ID[id].index} / 7</p>
              <h1>{STAGE_BY_ID[id].name}</h1></header>
            <TextStageOutput p={p} id={id} busy={busy} onChoose={v=>act('choice',v)}/>
          </article>}
        {section === 'brief' && !p.fullProposal && <article className="ct-brief">
          {intro(p.fullProposal?'提案主理人 · 任务、研究、策略和文案':'提案主理人 · 按简报已有信息梳理','简报与策略')}
          <p className="quote">{p.brief}</p>
          {STAGES.slice(1,4).map(s => {
            const docs = p.artifacts.filter(f => f.kind === 'text' && f.stage === s.id && !f.name.endsWith('.json'));
            return !!docs.length && <section key={s.id} className="block" data-team-stage={s.id}>
              <h2>{p.fullProposal ? s.name : teamStages[s.id]}</h2>
              {docs.map(f => <div key={f.url}><p>{f.text}</p>{fileLink(f)}</div>)}
            </section>;
          })}
          {!candidates.length && progress}
          {next('selection','看选稿')}
        </article>}
        {section === 'selection' && (p.fullProposal && candidates.length ? <div className="pd-vote">
          <div className="pd-section-title"><h2>原稿选评</h2>
            {team.fusion && next('fusion','查看融合')}</div>
          <div className="ct-contact pd-contact">
            {candidates.map(c=><button type="button" key={c.id} onClick={()=>setPick(c.id)}>
              <img alt={c.title} src={sourceUrl(p,c.file)}/>
              <span>{c.id}　{titleOnly(c)}</span>
              {c===base && <b>主推原稿</b>}{decision?.backups?.includes(c.id) && <b>备选</b>}{c===donor && <b>借用</b>}
            </button>)}
          </div>
          {decision ? <details className="pd-detail"><summary>为什么选 {decision.main}</summary>
            {judgement('创意总监',decision.why)}
            {brand && judgement('品牌 · ' + brand.main,brand.why)}
            {shopper && judgement('消费者 · ' + shopper.main,shopper.why)}
          </details> : progress}
        </div> : featured.length ? <div className="ct-split">
          <aside>
            {intro('01　创意总监 · 选稿',base ? '选中 ' + base.id + '「' + base.title + '」' : '已收到 ' + candidates.length + ' 张原稿')}
            <p className="ct-body">{decision?.why || pending(p)}</p>
            {decision && next('fusion','看 ' + decision.main + ' 和 ' + decision.borrow + ' 怎么合')}
            {brand && judgement('品牌 · ' + brand.main,brand.why)}
            {shopper && judgement('消费者 · ' + shopper.main,shopper.why)}
            {decision?.backups && judgement('两张备选',decision.backups.join('、'))}
            <button type="button" className="link-btn" onClick={() => setPick(candidates[0].id)}>全部 {candidates.length} 张原稿和意见 ↗</button>
          </aside>
          <div>
            <div className="ct-trio">{featured.map(c => <article key={c.id}>
              <div className="ct-cap"><b>{c.id}</b><span>{c === base ? '主构思' : c === donor ? '借用细节' :
                decision?.backups?.includes(c.id) ? '独立备选' : '原稿'}</span></div>
              {poster(c.file,c.title,c.id)}
              <h2>{c.title}</h2><p>{c.idea || (c === donor ? shopper : brand)?.notes?.[c.id]}</p>
            </article>)}</div>
            <div className="ct-contact">{candidates.map(c => <button type="button" key={c.id} onClick={() => setPick(c.id)}>
              <img alt={c.title} src={sourceUrl(p,c.file)}/>{c.id}</button>)}</div>
          </div>
        </div> : progress)}
        {section === 'fusion' && (decision && base && donor && target ? <div className="ct-split">
          <aside>
            {intro('02　美术指导 · 创意融合',base.id + ' × ' + donor.id)}
            {!p.fullProposal && <p className="ct-body">{base.title}　＋　{donor.title}</p>}
            {active ? next('routes','看三套提案方向') : <p className="ct-caption">{pending(p)}</p>}
            {routes[0] && judgement('主推画面',routes[0].kv === team.fusion ? '采用融合稿' : '保留原稿 ' + base.id)}
            <details className="pd-detail" open={!p.fullProposal}><summary>融合取舍</summary>
              {judgement('保留',decision.keep)}{judgement('借用',decision.take)}
              {judgement('去掉',decision.remove)}
            </details>
            {judgement('风险',decision.risk)}
          </aside>
          <div className="ct-evidence">
            <div className="ct-pair">{[base,donor].map(c => <section key={c.id}>
              {poster(c.file,c.title,c.id)}<h3>{c.id}　{titleOnly(c)}</h3>
            </section>)}</div>
            <section className="ct-focus">
              <div className="ct-cap"><b>画面对照</b>
                <div className="nf-team-switch">
                  <button type="button" aria-pressed={original} onClick={() => setOriginal(true)}>原稿 {base.id}</button>
                  <button type="button" aria-pressed={!original} onClick={() => setOriginal(false)}>融合后</button>
                </div>
              </div>
              {poster(target,original ? '原稿' : '融合稿')}
              {fileLink(source(p,target))}
            </section>
          </div>
        </div> : progress)}
        {section === 'routes' && (active ? p.fullProposal ?
          <PlansGallery p={p} act={act} busy={busy} nav={visualTabs} routes={routes} select={r=>{setChosen(r.key);go('deck')}}/> : <div className="ct-split">
          <aside>
            {intro('03　提案主理人 · 一主两备',active.theme)}<p className="ct-body">{active.why}</p>
            {next('deck','打开 ' + active.key + ' 版提案')}
            {routes.map(r => <button type="button" className="ct-choice" aria-pressed={r.key === active.key} key={r.key}
              onClick={() => setChosen(r.key)}>{r.key}　{r.theme}<small>{routeRole[r.key]}</small></button>)}
          </aside>
          <div className="ct-trio">{routes.map(routeArt)}</div>
        </div> : progress)}
        {section === 'deck' && (active?.slides?.length ? <TeamProposal p={p} routes={routes} active={active} lock={canLock(p)?()=>act('lock_route','',[],{route:active.key}):undefined} busy={busy}
          choose={key=>{
            const pos=Math.min(page,(active.slides?.length||1)-1);
            const slot=active.slides?.[pos]?.slot??pos+1;
            setChosen(key);
            setPage(locateChapter(routes.find(r=>r.key===key),slot));
          }} page={page} turn={setPage} review={() => go('final')} /> : progress)}
        {section==='final' && p.focus && <SelectedBook key={p.focus.origin} p={p} act={act} busy={busy}
          inspect={n=>{setChosen(p.focus!.key);setPage(n-1);go('deck')}}/>}
        {section === 'final' && !p.focus && <div className="ct-review">
          <aside>
            {intro(p.fullProposal ? '07' : '05　创意复核 · AI 独立意见',p.fullProposal || !reviews.length ? '终审与交付' : '复核与交付')}
            <p className="ct-body">{p.fullProposal && p.status==='running' ? '正在逐本审读，结果完成后会在此更新。' : p.delivery?.reason || pending(p)}</p>
            {active && next('deck','看提案与下载')}
            {p.fullProposal && p.status==='waiting' && p.delivery?.state==='review' &&
              <button type="button" className="btn" disabled={busy} onClick={()=>act('accept_final','验收当前三套提案')}>验收当前三套提案</button>}
            {p.fullProposal && p.artifacts.filter(a=>a.name==='精修前后.md').map(a=><a className="btn" key={a.name} href={safeURL(a.url)} download={a.name}>查看精修前后 ↓</a>)}
            {judgement('风险',decision?.risk)}
            <p className="ct-caption">消费者视角由 AI 模拟，未开展真实消费者测试。</p>
          </aside>
          {p.fullProposal ? <div>
            <ReviewGroups team={team} routes={routes} record={p.artifacts.find(x=>x.name==='终审记录.json')?.text} inspect={(r,n)=>{
              setChosen(r.key);setPage(n-1);go('deck');
            }}/>
            {!!team.audit?.corrections?.length && <details className="pd-detail">
              <summary>争议复核 · 撤回 {team.audit.corrections.filter(c=>c.withdrawn).length} 项</summary>
              {team.audit.corrections.map((c,i)=><section key={c.key+'-'+c.round+'-'+c.slot+'-'+i} className="pd-role">
                <h3>{c.key} 案 · 第 {c.round} 轮第 {c.page} 页 · {c.withdrawn?'撤回':'维持'}</h3>
                <p>原意见　{c.problem}</p><p>独立阅读　{c.reading}</p><p>核对　{c.counter}</p>
                <button type="button" className="link-btn" onClick={()=>{
                  setChosen(c.key);setPage(locateChapter(routes.find(r=>r.key===c.key),c.slot));go('deck');
                }}>查看当前版本 ↗</button>
              </section>)}
            </details>}
            {!!reviews.length && <details className="pd-detail"><summary>融合复核</summary>
              {reviews.map((r,i)=><div key={i} className="pd-role">
                <h3>{r.role}　{r.pick === 'fusion' ? '选融合稿' : '选原稿'}</h3>
                <p>{r.finding}</p>{judgement('风险',r.risk)}
              </div>)}
            </details>}
          </div> : <div className="ct-votes">{team.audit?.reports.map((r,i) => <section key={'review'+i}>
            <div className="ct-cap"><b>{r.role}</b><span>{r.key}</span></div>
            <p>{r.summary}</p>{!!r.issues.length && <details><summary>查看意见</summary>{r.issues.map((issue,j)=><p key={j}>{issue}</p>)}</details>}
          </section>)}{reviews.map((r,i) => <section key={i}>
            <div className="ct-cap"><b>{r.role}</b><span>{r.pick === 'fusion' ? '选融合稿' : '选原稿'}</span></div>
            <p>{r.finding}</p>{judgement('风险',r.risk)}
          </section>)}</div>}
        </div>}
      </div>
    </div>
    <dialog ref={dialog} className="ct-modal" aria-label="原稿与评审意见"
      onClose={() => { setPick('');setZoom(''); }}
      onKeyDown={e=>{
        if (!candidate || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
        e.preventDefault();
        const i = candidates.findIndex(c => c.id === candidate.id);
        setPick(candidates[(i + (e.key === 'ArrowLeft' ? -1 : 1) + candidates.length) % candidates.length].id);
      }}>
      <div className="ct-cap"><b>{candidate ? candidate.id + '　' + candidate.title : '查看原图'}</b>
        {fileLink(currentFile)}<button type="button" className="btn btn-sm" onClick={() => dialog.current?.close()}>关闭 ×</button>
      </div>
      {currentFile && <div className={candidate ? 'ct-catalog' : ''}>
        <img className="ct-large" alt={candidate?.title || currentFile.name} src={safeURL(currentFile.url)}/>
        {candidate && <div>
          <div className="ct-contact">{candidates.map(c => <button type="button" key={c.id} aria-pressed={pick === c.id}
            onClick={() => setPick(c.id)}><img alt={c.title} src={sourceUrl(p,c.file)}/>{c.id}</button>)}</div>
          {judgement('构思',candidate.idea)}
          {judgement('品牌',brand?.notes?.[candidate.id])}{judgement('消费者',shopper?.notes?.[candidate.id])}
          <p className="ct-caption">← →　切换原稿</p>
        </div>}
      </div>}
    </dialog>
  </div>;
}
