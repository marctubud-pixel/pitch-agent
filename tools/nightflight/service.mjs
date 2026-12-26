import {proposalDownloadName} from '../../shared/nightflight-download.mjs';
import {proposalDrafts} from './proposal-drafts.mjs';
import {directions as artDirections} from './direction-studies.mjs';
import {reviewTasks} from './review-tasks.mjs';
import {revisitRoutes} from './finish-edits.mjs';
import {lockIdentity,focusDelivery,parts} from './focus-contract.mjs';
import {decisionOpinionKey,readDecision} from './decision-insight.mjs';
import {fullIntact,completeReview} from './full-contract.mjs';
import {evidence,fusionName,originalName} from './creative-team-publication.mjs';
import {runTeamProject} from './creative-team.mjs';
import {macroResearchGaps,pickAutoVisualAdoption} from './auto-pipeline.mjs';
import {automaticResearchGaps,hasCategoryImage} from './research-sources.mjs';
import {validBriefScope} from './brief-intake.mjs';
import {createBrainstorm} from './brainstorm.mjs';
import {libraryRequest} from './library.mjs';
import {validateResearchDigest, validateStrategyAdvice} from './research-digest.mjs';
import {isManuscriptSupport, manuscriptArtifact} from './manuscript.mjs';
import {finalProtocol} from './final-review.mjs';
import {DECK_STYLES, DECK_STYLE_LABELS} from './html-deck.mjs';
import {POSTER_EVIDENCE_POLICY} from './visual-batch.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import {
  constants,
  createReadStream,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  openSync,
  closeSync,
  fstatSync,
  readFileSync,
  copyFileSync,
  writeFileSync,
} from 'node:fs';
import { resolve, join, basename, extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { normalizeOutlineOptions } from './proposal-outline.mjs';
import { engineCopyHandoffReady, isEngineCopyProtocol, headlineMarkdown, headlineProtocol, validSingleReview } from './copy-review.mjs';

const stages = ['brief', 'research', 'strategy', 'copy', 'visual', 'layout', 'final'];
const labels = ['简报与任务', '研究', '策略', '文案与主题', '视觉开发', '版式', '终审与交付'];
const nonCandidateVisualRoles = new Set(['comparison','reference','slogan-original','poster-original','extension','mockup']);
const safeId = /^[a-zA-Z0-9_-]{1,100}$/;
const now = () => new Date().toISOString();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function filename(value) {
  check(
    typeof value === 'string' &&
      value.trim() &&
      value === basename(value) &&
      !value.startsWith('.') &&
      !/[\\/:\x00-\x1f]/u.test(value) &&
      Buffer.byteLength(value) <= 220,
    '文件名称无效',
  );
  return value;
}
function note(p, text) {
  p.events.push({ stage: p.stage, at: now(), text });
}
// Identity, the audit log, optimistic revision and command receipts stay on the
// live project. A restored branch may only borrow research/images from its past.
const projectKeys = new Set(['id','inputHash','revision','updatedAt','commands','events','versions',
  'claim','owner','pendingDeckStyle','brief','title','mode']);
const workflow = p => Object.fromEntries(Object.entries(p).filter(([key])=>!projectKeys.has(key)));
const historyOf = p => p.versionPath ? p.versionPath.map(i=>p.versions[i]) : p.versions;
const versionFiles = state => [...state.artifacts,...state.attachments,...(state.visualAdoption?.materials ?? [])];
function versionDigest(p, data, manifest) {
  // The SQLite text store rehydrates text fields in a different property order.
  return hash(JSON.stringify([p.id,p.inputHash,data,manifest],(_,v)=>
    v && typeof v==='object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v));
}
function archiveVersion(p) {
  const version = {
    at: now(),
    stage: p.stage,
    artifacts: [...p.artifacts],
    ...(p.briefScope ? {briefScope:p.briefScope} : {}),
    research: p.research ?? null,
    directions: p.directions,
    copyReview: p.copyReview ?? null,
    ...(p.copyHandoff ? {copyHandoff:p.copyHandoff} : {}),
    ...(p.finalReview ? {finalReview:p.finalReview} : {}),
    ...(p.deckStyle ? {deckStyle:p.deckStyle} : {}),
    choice: p.choice,
    visualAdoption: p.visualAdoption ?? null,
  };
  if (p.versionPath) p.versionPath = [...p.versionPath,p.versions.length];
  p.versions.push(version);
  return version;
}

// This gate is used only when accepting a new run. Historical tickets keep their original shape.
function copyHandoffReady(review, names, text) {
  if (isEngineCopyProtocol(review?.protocol)) return engineCopyHandoffReady(review,names,text);
  if(review?.protocol==='director-headline-v1') {
    const draft=review.draft?.directions;
    const reads=review.sloganWorkbook?.second;
    return review.status==='ready' && review.bodyHash===hash(text || '') &&
      draft?.length===3 && headlineMarkdown(review.draft)===text && reads?.length===2 &&
      new Set(draft.map(d=>d.duty)).size===3 && new Set(draft.map(d=>d.main)).size===3 &&
      names.every((name,i)=>name===draft[i].name && reads.every(r=>r.output.items.some(v=>v.text===draft[i].main && v.usable===true))) &&
      draft.some(d=>d.id===review.recommendation?.directionId) && Boolean(review.recommendation?.reason?.trim());
  }
  if (review?.protocol !== headlineProtocol || review.version !== 3 || review.status !== 'ready' ||
      !text || hash(text) !== review.bodyHash) return false;
  const draft = review.draft?.directions;
  if (draft?.length !== 3 || !names.every((name, i) => draft[i]?.name === name) ||
      !draft.every(d => typeof d.main === 'string' && d.main.trim() && !/[\r\n]/.test(d.main) &&
        !Object.hasOwn(d, 'secondary') && !Object.hasOwn(d, 'touchpoints')) ||
      headlineMarkdown(review.draft) !== text) return false;
  const roles = ['copy', 'brand', 'user', 'comms'];
  const reports = [review.anonymousReads, review.firstVotes, review.criticReads, review.challenges, review.finalVotes];
  if (!reports.every(group => Array.isArray(group) && group.length === roles.length &&
      roles.every(role => group.some(report => report.role === role)))) return false;
  const verdict = review.adjudication;
  return verdict?.ready === true && verdict.set?.ready === true && verdict.single?.length === 3 &&
    ['A', 'B', 'C'].every(id => verdict.single.some(item => item.directionId === id && item.ready === true &&
      validSingleReview(item,draft.find(d=>d.id===id)))) &&
    verdict.pairs?.length === 3 && ['AB', 'AC', 'BC'].every(pair =>
      verdict.pairs.some(item => item.pair === pair && item.distinct === true)) &&
    draft.some(item => item.id === review.recommendation?.directionId) &&
    ['reason','tradeoff','memory','retell','scene'].every(key=>typeof review.recommendation?.[key]==='string' && review.recommendation[key].trim());
}

function researchHandoff(report, project) {
  const text = (value) => typeof value === 'string' && value.trim().length > 0;
  const findings = Array.isArray(report?.findings)
    ? report.findings.filter((f) => f && [f.conclusion, f.evidence, f.source, f.implication].every(text))
    : [];
  const gaps = Array.isArray(report?.gaps) ? report.gaps.filter(g=>text(g) || (g && text(g.message) && text(g.kind))) : [];
  const missing = project.mode==='auto' ? macroResearchGaps(report,project) : [];
  for (const gap of missing) if (!gaps.some(g=>g.message===gap.message)) gaps.push(gap);
  const ready = !missing.length && report?.ready === true && findings.length > 0 && findings.length === report.findings.length;
  if (!ready && !gaps.length) gaps.push('当前材料尚未提供可供策略使用的研究判断。');
  return {
    ready,
    ...(report?.carriers ? {carriers:report.carriers} : {}),
    ...(report?.searchScope ? {searchScope:report.searchScope} : {}),
    ...(text(report?.methodVersion) ? { methodVersion: report.methodVersion } : {}),
    findings,
    ...(Array.isArray(report?.sections) ? {sections:report.sections} : {}),
    ...(Array.isArray(report?.anchorQuestions) ? {anchorQuestions:report.anchorQuestions} : {}),
    ...(ready && report.digestPending===true ? {digestPending:true} : {}),
    ...(ready && report.digest !== undefined ? {digest:validateResearchDigest(report.digest,findings)} : {}),
    question:
      !ready &&
      findings.length &&
      project.mode === 'collab' &&
      !project.researchQuestionAnswered &&
      text(report?.question)
        ? report.question.trim()
        : '',
    gaps,
    next: text(report?.next) ? report.next : ready ? '' : '补查与本案决策相关的公开资料和实际案例。',
  };
}

// A round can schedule one evidence follow-up. Persist the flag before dispatch so a restart or retry
// cannot run another automatic round or repeat a question the customer has already answered.
function continueResearch(p, archived = false) {
  if (p.research.question || p.researchFollowup) {
    if(p.fullProposal && p.mode==='auto' && !p.researchOnly && macroResearchGaps(p.research,p).length) {
      p.status='waiting';
      note(p,'补查后仍缺外部依据，请补充可核对的资料。'+p.research.next);
      return;
    }
    if (p.mode==='auto' && !p.researchOnly && p.research?.findings?.length) {
      p.research.conditional = true;
      p.stage = 'strategy';
      p.status = 'running';
      note(p, '定向补查后自动降级进入策略，未补齐项已记为限制条件：' + p.research.next);
      return;
    }
    p.status = 'waiting';
    note(p, p.research.question || '定向补查后仍缺关键依据：' + p.research.next);
    return;
  }
  if (!archived) archiveVersion(p);
  p.artifacts = p.artifacts.filter((a) => a.stage === 'brief');
  p.researchFollowup = true;
  p.status = 'running';
  note(p, '按研究缺口开始定向补查：' + p.research.next);
}

function hasStrategyEvidence(r) {
  if (!Array.isArray(r?.findings)) return false;
  const cited = r.sections ? r.sections.flatMap(row=>row.evidenceIndices.map(i=>r.findings[i])) : r.findings;
  return cited.some(f => f && !f.visualOnly && /^https?:\/\//i.test(f.url) &&
    [f.passage, f.source, f.evidence, f.conclusion, f.implication].every(v => typeof v === 'string' && v.trim()));
}

function canRequestStrategy(p) {
  const r = p.research;
  return p.mode==='collab' && p.stage === 'research' && p.status === 'waiting' && !p.claim && r && !r.ready &&
    !r.digestPending &&
    hasStrategyEvidence(r);
}

function publicView(p) {
  const { owner, claim, attemptKey, inputHash, commands, pendingDeckStyle, versionPath, ...visible } = p;
  const unstore = ({ storageKey, storedHash, ...record }) => record;
  const adoption = value => value?.materials ? {...value,materials:value.materials.map(unstore)} : value;
  return {
    ...visible,
    ...(pendingDeckStyle && {directionActivity:pendingDeckStyle.studyOnly?'sampling':'rendering'}),
    canRequestStrategy: Boolean(canRequestStrategy(p)),
    canRenderManuscript: p.stage==='layout' && p.status==='waiting' && p.layoutDraftOnly && !p.layoutMaterialsOnly &&
      Boolean(manuscriptArtifact(p.artifacts)),
    canSwitchDeckStyle: !p.fullProposal && !p.creativeTeam && !p.claim && ['waiting','done'].includes(p.status) && !p.layoutMaterialsOnly &&
      ['layout','final'].includes(p.stage) && Boolean(manuscriptArtifact(p.artifacts)),
    artifacts: p.artifacts.map(unstore),
    attachments: p.attachments.map(unstore),
    visualAdoption: adoption(p.visualAdoption),
    versions: p.versions.map(({snapshot,...v},i) => {
      const deck=v.artifacts.some(a=>a.kind==='pptx');
      const ready=snapshot?.format===1 && snapshot.id && snapshot.digest && snapshot.extra;
      const label=!ready ? '旧稿' : snapshot.extra.status==='failed' ? '中断前进度' :
        snapshot.extra.focus ? snapshot.extra.focus.key+' 案 · '+({locked:'已选定',pending:'修改中',review:'待你确认',blocked:'待处理',accepted:'已定稿'}[snapshot.extra.focus.state]||'待复核') :
        snapshot.legacyDeck ? '旧版排版 · 待核验' :
        snapshot.cleared ? (v.finalReview?.acceptedAt ? '已验收' : '已生成') :
        v.finalReview?.outcome==='blocked' ? '必改项待处理' :
        snapshot.extra.awaitingLayoutReview ? '排版稿' :
        v.finalReview?.outcome==='ready' && v.finalReview.auditComplete && snapshot.extra.status==='waiting' ? '待你验收' :
        deck ? '待复核' : labels[stages.indexOf(v.stage)];
      return {...v,artifacts:v.artifacts.map(unstore),visualAdoption:adoption(v.visualAdoption),
        ...((deck || ready) && {restoreLabel:'第 '+(i+1)+' 版 · '+label}),
        ...(ready ? {restoreId:snapshot.id} : deck && {restoreUnavailable:'缺少完整的版本记录，仅可下载留存文件。'})};
    }),
  };
}
async function body(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', '需要 JSON 请求', 415);
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    check(length <= 40 * 1024 * 1024, '每次提交的附件合计请控制在 28 MB 以内', 413);
    chunks.push(chunk);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch {}
  check(false, '请求格式错误');
}
const mime = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function createNightflight({ root, visualLibrary, prepareFullStage, runCreativeTeam = runTeamProject, runStage, runLayout, runManuscript, brainstormEngine, brainstormCatalog }) {
  root = resolve(root);
  const view = p => ({...publicView(p), opinionDraft:readDraft(p), delivery:deliveryFor(p), canWriteManuscript:typeof runManuscript === 'function'});
  mkdirSync(root, { recursive: true, mode: 0o700 });
  // SQLite releases this exclusive writer reservation when the process dies.
  const lease = new DatabaseSync(join(root,'nightflight-owner.sqlite'));
  try { lease.exec('BEGIN IMMEDIATE'); }
  catch (error) { lease.close(); throw Error('该资料目录已有运行中的夜航服务',{cause:error}); }
  const instanceId = randomUUID();
  const db = new DatabaseSync(join(root, 'nightflight.sqlite'));
  db.exec(
    'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL)',
  );
  db.exec(`CREATE TABLE IF NOT EXISTS project_events(project_id TEXT NOT NULL,entry TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS events_by_project ON project_events(project_id);
    CREATE TABLE IF NOT EXISTS artifact_texts(hash TEXT PRIMARY KEY,text TEXT NOT NULL)`);
  const brainstorm = createBrainstorm({root, db, check, body, parseAttachments,
    engine:brainstormEngine, catalog:brainstormCatalog});
  const eventOffset = Symbol('loaded events');
  function hydrate(raw) {
    const project=JSON.parse(raw);
    const events=db.prepare('SELECT entry FROM project_events WHERE project_id=? ORDER BY rowid').all(project.id);
    project.events=[...(project.events || []),...events.map(row=>JSON.parse(row.entry))];
    project[eventOffset]=events.length;
    for (const group of [project,...project.versions]) for (const file of group.artifacts) {
      if (!file.textHash) continue;
      const row=db.prepare('SELECT text FROM artifact_texts WHERE hash=?').get(file.textHash);
      check(row,'已保存的正文缺失',500);
      file.text=row.text;
      delete file.textHash;
    }
    return project;
  }
  function persist(project, write) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const append = db.prepare('INSERT INTO project_events VALUES(?,?)');
      for (const event of project.events.slice(project[eventOffset] || 0)) append.run(project.id,JSON.stringify(event));
      const insert=db.prepare('INSERT OR IGNORE INTO artifact_texts VALUES(?,?)');
      function externalize(group) {
        return {...group,artifacts:group.artifacts.map(file=>{
          if (typeof file.text!=='string') return file;
          const {text,...fields}=file;
          const textHash=hash(text);
          insert.run(textHash,text);
          return {...fields,textHash};
        })};
      }
      write(JSON.stringify({...externalize(project),events:[],versions:project.versions.map(externalize)}));
      db.exec('COMMIT');
      project[eventOffset]=project.events.length;
    } catch(error) { db.exec('ROLLBACK'); throw error; }
  }
  // Migrate old inline payloads before accepting progress events, so their ordering stays intact.
  for (const {id,state} of db.prepare("SELECT id,state FROM projects WHERE json_array_length(state,'$.events')>0 OR EXISTS (SELECT 1 FROM json_each(state,'$.artifacts') WHERE json_type(value,'$.text')='text')").all()) {
    persist(hydrate(state),raw=>db.prepare('UPDATE projects SET state=? WHERE id=?').run(raw,id));
  }
  const get = (id) => {
    const row = db.prepare('SELECT state FROM projects WHERE id=?').get(id);
    return row && hydrate(row.state);
  };
  const list = () =>
    db
      .prepare(
        "SELECT id,json_extract(state,'$.title') AS title,json_extract(state,'$.status') AS status,json_extract(state,'$.stage') AS stage,json_extract(state,'$.updatedAt') AS updatedAt FROM projects ORDER BY updatedAt DESC",
      )
      .all();
  const jobs = new Map();
  let closing = false;
  // Outside project snapshots and model inputs. The original file pin survives re-locking.
  db.exec('CREATE TABLE IF NOT EXISTS opinion_drafts(token TEXT PRIMARY KEY, version INTEGER NOT NULL, text TEXT NOT NULL)');
  function readDraft(p) {
    const f=p.focus;
    if (!p.fullProposal || p.stage!=='final' || p.status!=='waiting' || p.claim ||
        !f?.pin || !['locked','review','blocked'].includes(f.state)) return;
    const token=hash(JSON.stringify([p.id,f.key,f.pin,f.round,f.result?.sha256]));
    const saved=db.prepare('SELECT version,text FROM opinion_drafts WHERE token=?').get(token);
    return {token,...(saved ?? {version:0,text:''})};
  }
  function writeDraft(p,input) {
    const draft=readDraft(p);
    check(draft && input.token===draft.token && input.expectedRevision===p.revision,
      '方案已切换，请先复制意见再刷新',409);
    check(input.version===draft.version,'另一窗口已修改草稿，请先复制意见再刷新',409);
    check(typeof input.text==='string' && input.text.length<=5000,'意见最多 5000 字');
    // The service owns the only writer lease. Even an erased draft keeps a version fence.
    db.prepare('INSERT OR REPLACE INTO opinion_drafts VALUES(?,?,?)').run(draft.token,draft.version+1,input.text);
    return {version:draft.version+1};
  }
  function save(p, consumedDraft) {
    const old = p.revision;
    p.revision++;
    p.updatedAt = now();
    persist(p,raw=>{
      if (consumedDraft) db.prepare("UPDATE opinion_drafts SET text='',version=version+1 WHERE token=?").run(consumedDraft);
      check(
      db
        .prepare('UPDATE projects SET revision=?,state=? WHERE id=? AND revision=?')
        .run(p.revision, raw, p.id, old).changes === 1,
      '项目已更新，请刷新后再试',
      409,
      );
    });
  }
  function disk(p, key) {
    return join(root, p.id, 'files', key);
  }
  // Derive clearance from the active files. Restoring history never grants
  // clearance to a different deck, even if the old workflow ended at "done".
  function fullDelivery(p,decks) {
    const team=p.creativeTeam,audit=team?.audit;
    const stale={state:'stale',cleared:false,reason:'提案、采用原件或审读记录已变化，请核对原件。'};
    const files=new Map(p.artifacts.map(f=>[f.name,f]));
    const checked=new Map();
    function digest(name) {
      if(!checked.has(name)){
        const file=files.get(name);
        const value=file && fileDigest(p,file);
        checked.set(name, value && file.storedHash===value ? value : null);
      }
      return checked.get(name);
    }
    if(decks.length!==3 || !fullIntact(team?.routes,digest)) return stale;
    if(p.focus)return focusDelivery(p,digest);
    if(!audit) return {state:'draft',cleared:false,reason:p.error||'三套提案已排版，等待终审。'};
    if(!audit.outputs?.length || !audit.outputs.every(o=>o.sha256 && o.sha256===digest(o.name))) return stale;
    if(audit.blocked) return {state:'blocked',cleared:false,reason:team.progress};
    if(!audit.refined || !['waiting','done'].includes(p.status)) return {state:'draft',cleared:false,reason:team.progress};
    const name='终审记录.json',report=files.get(name);
    const sha256=digest(name);
    if(!sha256 || !report.text || hash(report.text)!==sha256 || !p.artifacts.every(f=>digest(f.name)))return stale;
    try {
      const proof=JSON.parse(report.text);
      if((audit.protocol!==undefined && proof.protocol!==audit.protocol) || !completeReview(team.routes,proof,digest) ||
        !proof.outputs?.length || !proof.outputs.every(o=>o.sha256 && o.sha256===digest(o.name)))return stale;
    } catch { return stale; }
    if(p.status==='done')return audit.acceptedAt && audit.acceptedReport===sha256
      ? {state:'accepted',cleared:true,reason:'提案人已验收当前三套提案。'} : stale;
    return {state:'review',cleared:false,reason:'三套提案已复验，等你确认。'};
  }
  function deliveryFor(p) {
    const decks=p.artifacts.filter(a=>a.stage==='layout' && a.kind==='pptx');
    if (!decks.length && p.stage!=='final') return undefined;
    if (p.fullProposal && p.stage==='final') return fullDelivery(p,decks);
    if (p.creativeTeam && p.stage==='final') {
      const team=p.creativeTeam;
      const refs=team.routes?.flatMap(route=>[route.kv,route.pptx,...route.slides.map(s=>s.preview)]) ?? [];
      const intact=team.routes?.length===3 && decks.length===3 && refs.length===27 &&
        refs.every(name=>{const a=p.artifacts.find(a=>a.name===name);return a?.storedHash && a.storedHash===fileDigest(p,a)});
      return intact ? {state:'unverified',cleared:false,reason:'三套提案已生成，文件与预览已核对。创意复核不能代替三岗终审，供内部审看。'} :
        {state:'stale',cleared:false,reason:'提案文件缺失或已变化，请核对原件。'};
    }
    const r=p.finalReview;
    const hold=(state,reason)=>({state,reason,cleared:false});
    if (p.stage!=='final' || p.status==='running' || p.status==='failed')
      return hold('draft',p.error || '尚未完成终审，当前仅供预览。');
    const stale=()=>hold('stale','当前文件与终审记录不一致，请恢复已确认版本或重新终审。');
    if (r?.sha256 && (decks.length!==1 || decks[0].name!==r.pptx || fileDigest(p,decks[0])!==r.sha256)) return stale();
    if (r?.outcome==='blocked' || r?.blockingPages?.length) return hold('blocked',r.reason);
    if (r?.protocol!==finalProtocol || !r.sha256 || !r.auditComplete || r.outcome!=='ready' || !r.pages?.length)
      return hold('unverified','本版没有完整的逐页终审凭据，原文件保留。请在修改意见中选择终审，重新核验。');
    const renders=p.artifacts.filter(a=>a.stage==='layout' && Number.isInteger(a.renderPage));
    if (renders.length!==r.pages.length || renders.some(a=>!r.pages.includes(a.renderPage) || !a.storedHash || fileDigest(p,a)!==a.storedHash) ||
      ![r.report,r.contact].every(name=>{
        const a=p.artifacts.find(f=>f.stage==='final' && f.name===name);
        return a?.storedHash && fileDigest(p,a)===a.storedHash;
      })) return stale();
    if (p.status!=='done' || (p.mode!=='auto' && !r.acceptedAt)) return hold('review','终审通过，等待你验收本版。');
    return {state:r.acceptedAt?'accepted':'ready',reason:r.acceptedAt?'本版已验收，文件与终审记录一致。':r.reason,cleared:true};
  }
  function historicalImage(project,ref) {
    for (const group of [project,...historyOf(project).toReversed()]) {
      for (const file of group.artifacts) {
        if (file.stage!=='research' || file.kind!=='image' || file.name!==ref.name) continue;
        const bytes=readFileSync(disk(project,file.storageKey));
        if (hash(bytes)===ref.sha256) return {file,bytes};
      }
    }
  }
  function storeFile(p, name, source, kind) {
    const storageKey = randomUUID() + extname(name);
    const path = disk(p, storageKey);
    let bytes = source;
    if (!Buffer.isBuffer(source)) {
      const fd = openSync(source, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const stat = fstatSync(fd);
        check(stat.isFile() && stat.size > 0 && stat.size <= 128 * 1024 * 1024, '产物为空或过大');
        bytes = readFileSync(fd);
      } finally {
        closeSync(fd);
      }
    }
    writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
    return { name, kind, storageKey, storedHash:hash(bytes), url: '/api/projects/' + p.id + '/files/' + storageKey };
  }
  function fileDigest(p,file) {
    try {
      const fd=openSync(disk(p,filename(file.storageKey)),constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const stat=fstatSync(fd);
        if (stat.isFile() && stat.size>0 && stat.size<=128*1024*1024) return hash(readFileSync(fd));
      } finally { closeSync(fd); }
    } catch { /* A missing or unreadable original must not promote a partial version. */ }
    return null;
  }
  // Earlier desktop editions could keep a previous review after switching
  // decks. Pin the actual current bytes as a draft, never as reviewed files.
  function legacyDeck(p) {
    const r=p.finalReview;
    const decks=p.artifacts.filter(a=>a.stage==='layout' && a.kind==='pptx');
    return Boolean(r?.sha256 && !r.auditComplete && decks.length===1 && !decks[0].storedHash && decks[0].name!==r.pptx);
  }
  function protectVersion(p, overrides={}) {
    const state = workflow(p);
    const version = archiveVersion(p);
    for (const key of Object.keys(version)) delete state[key];
    const extra = structuredClone({...state,...overrides});
    if (!['waiting','failed','done'].includes(extra.status)) return;
    if (extra.status!=='failed') delete extra.attemptKey;
    // Legacy fingerprints protect this restore only. They must never replace
    // missing proof that an earlier review inspected these specific files.
    const legacyHashes=Object.create(null);
    for (const file of versionFiles({...version,...extra})) {
      if (!file.storedHash) {
        const digest=fileDigest(p,file);
        if (!digest) return;
        legacyHashes[file.storageKey]=digest;
      }
    }
    const cleared=extra.status==='done' && deliveryFor({...p,...overrides})?.cleared===true;
    const manifest={format:1,id:randomUUID(),extra,legacyHashes,cleared,legacyDeck:legacyDeck(p)};
    version.snapshot={...manifest,digest:versionDigest(p,version,manifest)};
    return manifest.id;
  }
  function restoreVersion(p,id) {
    check(!p.claim && !jobs.has(p.id) && p.status!=='running','项目运行中，请等待本轮完成后再恢复',409);
    const index=p.versions.findIndex(v=>v.snapshot?.id===id);
    check(index>=0,'找不到可恢复的完整版本，请刷新后再试',409);
    const {snapshot,...data}=p.versions[index];
    const {digest,...manifest}=snapshot;
    check(snapshot.format===1 && digest===versionDigest(p,data,manifest),
      '版本记录已变化，不能恢复。当前稿未改动。',409);
    const {at,...base}=data;
    const restored=structuredClone({...base,...snapshot.extra});
    const intact='原件或版本记录不完整，无法恢复。当前稿未改动。';
    check(stages.includes(restored.stage) && ['waiting','failed','done'].includes(restored.status) &&
      !Object.keys(restored).some(key=>projectKeys.has(key)),intact,409);
    for (const file of versionFiles(restored)) {
      const expected=file.storedHash || snapshot.legacyHashes[file.storageKey];
      check(expected && fileDigest(p,file)===expected &&
        (!file.strategyHash || file.strategyHash===expected) &&
        (!file.visual?.sha256 || file.visual.sha256===expected),intact,409);
    }
    const review=restored.finalReview;
    if (snapshot.legacyDeck) {
      check(legacyDeck(restored) && !snapshot.cleared,intact,409);
    } else if (review?.sha256) check(restored.artifacts.some(a=>a.kind==='pptx' && a.name===review.pptx &&
      (a.storedHash || snapshot.legacyHashes[a.storageKey])===review.sha256),intact,409);
    check((restored.visualAdoption?.artifacts ?? []).every(key=>restored.artifacts.some(a=>a.storageKey===key && a.kind==='image')),intact,409);
    // Append the outgoing state and replace the active pointer in the same
    // optimistic SQLite write. Never restart a job or carry later feedback back.
    restored.versionPath ??= Array.from({length:index},(_,i)=>i);
    const canUndo=versionFiles(p).every(file=>{
      const actual=fileDigest(p,file);
      return actual && (!file.storedHash || file.storedHash===actual) &&
        (file.name!==p.finalReview?.pptx || !p.finalReview.sha256 || actual===p.finalReview.sha256);
    });
    protectVersion(p);
    if (!canUndo) delete p.versions.at(-1).snapshot;
    for (const key of Object.keys(workflow(p))) delete p[key];
    Object.assign(p,restored);
    note(p,'已恢复第 '+(index+1)+' 版。'+(canUndo?'恢复前的进度已保存在历史版本。':'恢复前有原件缺失或变化，仅留存剩余文件。'));
  }
  function schedule(id) {
    if (closing || jobs.has(id)) return;
    const abort = new AbortController();
    jobs.set(id, abort);
    setImmediate(async () => {
      let claim, dir;
      const unpublished=new Set();
      function prune(keep) {
        for (const entry of readdirSync(join(root,id),{withFileTypes:true})) {
          const path=join(root,id,entry.name);
          if (!entry.isDirectory() || !/^attempt-[a-zA-Z0-9]{6}$/.test(entry.name) || path===keep) continue;
          const receipts=join(root,id,'receipts',entry.name);
          for (const file of readdirSync(path,{withFileTypes:true})) {
            if (!['.codex-runs','.image-api-runs','.research-evidence','.visual-search-evidence'].includes(file.name) && !/^(copy-review-attempt-|reference-admission-|visual-review-).*\.json$|\.receipt\.json$/.test(file.name)) continue;
            mkdirSync(receipts,{recursive:true,mode:0o700});
            renameSync(join(path,file.name),join(receipts,file.name));
          }
          rmSync(path,{recursive:true,force:true});
        }
      }
      try {
        while (!closing) {
          const p = get(id);
          if (!p || p.status !== 'running' || p.claim) break;
          claim = randomUUID();
          p.claim = claim;
          p.owner = instanceId;
          if (!/^[0-9a-f-]{36}$/.test(p.attemptKey ?? '')) p.attemptKey=randomUUID();
          note(p, '开始' + labels[stages.indexOf(p.stage)]);
          save(p);
          dir = mkdtempSync(join(root, id, 'attempt-'));
          if (p.creativeTeam && !p.fullProposal) {
            const active = () => {
              abort.signal.throwIfAborted();
              const current=get(id);
              check(!closing && current?.claim===claim && current.status==='running','任务已暂停或已变更',409);
              return current;
            };
            const onEvent = ({stageId,text}) => {
              const current=active();
              check(stages.includes(stageId) && typeof text==='string','创意团队进度无效');
              current.stage=stageId;
              current.creativeTeam.progress=text.slice(0,1200);
              note(current,current.creativeTeam.progress);
              save(current);
            };
            const storeTeamItem = (project,item) => {
              const name=filename(item.name);
              const digest=item.sha256 ?? hash(item.bytes);
              const existing=project.artifacts.find(a=>a.name===name);
              if(existing) {
                check(existing.storedHash===digest && fileDigest(project,existing)===digest,'已保存的团队产物发生变化，请保留原项目重新建案');
                return;
              }
              const file=storeFile(project,name,item.bytes??item.path,item.kind);
              unpublished.add(disk(project,file.storageKey));
              check(file.storedHash===digest,'复制期间提案内容发生变化');
              project.artifacts.push({...file,stage:item.stage,...(item.kind==='text'?{text:item.bytes.toString('utf8')}:{})});
            };
            const onPartial=({summary,candidate,votes,decision,fusion,reviews})=>{
              const current=active(), team=current.creativeTeam;
              if(summary) {
                for(const item of evidence(current.brief,summary)) storeTeamItem(current,item);
                team.identity={brand:summary.brand,product:summary.product};
                team.strategy=summary.strategy;
                team.insight=summary.insight;
              }
              if(candidate) {
                const {id,title,idea}=candidate;
                const file=originalName(id);
                storeTeamItem(current,{...candidate,name:file,stage:'visual',kind:'image'});
                team.candidates??=[];
                if(!team.candidates.some(c=>c.id===id)) team.candidates.push({id,title,idea,file});
                team.candidates.sort((a,b)=>a.id.localeCompare(b.id));
              }
              if(votes) [team.brand,team.shopper]=votes;
              if(decision) team.decision=decision;
              if(fusion) {
                storeTeamItem(current,{...fusion,name:fusionName,stage:'visual',kind:'image'});
                team.fusion=fusionName;
              }
              if(reviews) team.reviews=reviews;
              save(current);
              unpublished.clear();
            };
            const completedKey=p.attemptKey;
            const result=await runCreativeTeam({brief:p.brief,dir,signal:abort.signal,onEvent,onPartial,
              checkpointDir:join(root,id,'.call-checkpoints',completedKey)});
            const live=active();
            const names=new Set();
            for (const item of result.files) {
              check(!names.has(item.name) && stages.includes(item.stage),'重复或无效的团队文件');
              names.add(item.name);
              storeTeamItem(live,item);
            }
            live.creativeTeam=result.team;
            live.stage='final';
            live.status='waiting';
            live.error=null;
            live.owner=null;
            live.claim=null;
            delete live.attemptKey;
            note(live,live.creativeTeam.progress);
            save(live);
            unpublished.clear();
            prune();
            rmSync(join(root,id,'.call-checkpoints',completedKey),{recursive:true,force:true});
            claim=null;
            break;
          }
          const input = publicView(p);
          // Bind the same upstream revision without sharing feedback across stage boundaries.
          input.decisionOpinionKey=decisionOpinionKey(p);
          input.feedback=p.feedback.filter(f=>f.stage===p.stage && f.version===(p.stageVersions?.[p.stage] || 0));
          if (p.stage==='layout' || p.pendingDeckStyle) input.previousLayoutChanges=p.layoutChanges || [];
          if (p.pendingDeckStyle) {
            // Re-use the edits that actually produced the previous layout, exactly once.
            const prior=manuscriptArtifact(p.artifacts);
            input.previousLayoutChanges=prior?.talkPlan ? (prior.originalChanges || []) : (p.layoutChanges || []);
            input.feedback=[];
          }
          if (p.stage === 'research' && !p.researchDigestOnly) {
            const previous = historyOf(p).findLast(
              (v) => v.research || v.artifacts.some((a) => a.stage === 'research'),
            );
            if (previous)
              input.previousResearch = previous.research ?? {
                legacyText: previous.artifacts
                  .filter((a) => a.stage === 'research' && a.kind === 'text')
                  .map((a) => a.text)
                  .join('\n'),
              };
            if (previous?.research) {
              const refs = previous.research.findings?.flatMap(f=>f.images ?? []) ?? [];
              const copied = new Set();
              if (p.research?.strategyReturned && input.previousResearch) {
                input.previousResearch = {...input.previousResearch, next:p.research.next};
              }
              input.previousResearchImages = refs.map(ref=>{
                const original=historicalImage(p,ref);
                check(original,'历史竞品研究原图与哈希无法核对',422);
                const {file,bytes}=original;
                const path = join(dir,'previous-'+ref.sha256+'-'+filename(file.name));
                if (!copied.has(path)) {
                  writeFileSync(path,bytes,{flag:'wx',mode:0o600});
                  copied.add(path);
                }
                return {...ref,path,imageId:'ref_'+ref.sha256,byteLength:bytes.length,mediaType:mime[extname(file.name).toLowerCase()]};
              });
            }
          }
          if (p.stage === 'visual') {
            const retained = new Set();
            input.researchReferences = [];
            for (const finding of p.research?.findings ?? []) {
              if (finding.visualOnly) continue;
              for (const ref of finding.images ?? []) {
                if (!['packaging','kv'].includes(ref.carrier) || !hasCategoryImage([ref],ref.carrier) || retained.has(ref.sha256)) continue;
                const original=historicalImage(p,ref);
                if (!original) continue;
                const {file,bytes}=original;
                const path=join(dir,'research-visual-'+ref.sha256+extname(file.name));
                writeFileSync(path,bytes,{flag:'wx',mode:0o600});
                retained.add(ref.sha256);
                input.researchReferences.push({path,name:file.name,sha256:ref.sha256,byteLength:bytes.length,
                  mediaType:mime[extname(file.name).toLowerCase()],carrier:ref.carrier,title:ref.title,
                  sourceUrl:ref.sourceUrl,pageUrl:ref.pageUrl,query:'同版研究原图'});
              }
            }
            const last = historyOf(p).at(-1);
            const previous = last?.artifacts.some(a=>a.visual?.candidate) ? last : undefined;
            input.previousReferences = (previous?.artifacts ?? []).filter(a => a.visual?.role === 'reference').map(a => {
              const path = join(dir, 'previous-'+filename(a.name));
              copyFileSync(disk(p,a.storageKey), path, constants.COPYFILE_EXCL);
              const bytes = readFileSync(path);
              check(hash(bytes) === a.visual.sha256, '上版公开参考图与原件身份不一致', 422);
              return {...a.visual, name:a.name, path, byteLength:bytes.length, mediaType:mime[extname(a.name).toLowerCase()]};
            });
            input.previousVisual = previous?.artifacts.filter(a=>a.visual?.candidate).map(a => {
              const path = join(dir, 'previous-'+filename(a.name));
              copyFileSync(disk(p,a.storageKey),path,constants.COPYFILE_EXCL);
              const bytes = readFileSync(path);
              return {adopted:previous.visualAdoption?.artifacts?.includes(a.storageKey)===true,visual:a.visual,image:{path,imageId:'previous',sha256:hash(bytes),byteLength:bytes.length,mediaType:'image/png'}};
            });
          }
          const isLayoutStage = p.stage === 'layout' || Boolean(p.pendingDeckStyle);
          if (isLayoutStage) {
            const adopted = new Set(p.visualAdoption?.artifacts ?? []);
            const directions = new Set(p.artifacts.filter(a => adopted.has(a.storageKey)).map(a => a.visual?.direction));
            const compared = p.artifacts.filter(a => a.stage === 'visual' && a.visual?.role === 'comparison' &&
              directions.has(a.visual.direction)).flatMap(a => a.visual.references ?? []);
            const originals = p.artifacts.filter(a => a.visual?.role === 'reference' && directions.has(a.visual.direction));
            input.layoutCompetitorReferences = [...p.attachments, ...originals].filter(a => compared.includes(a.name)).map(a => a.name);
          }
          for (const type of ['artifacts', 'attachments']) {
            const source = type === 'attachments' && isLayoutStage
              ? [...p.attachments, ...(p.visualAdoption?.materials ?? []), ...p.artifacts.filter(a =>
                a.visual?.role === 'reference' && input.layoutCompetitorReferences.includes(a.name))] : p[type];
            const records = p.researchDigestOnly ? [] : source.filter(a=>{
              const role=a.visual?.role;
              if (type==='artifacts' && p.pendingDeckStyle && (a.talkPlan || a.stage==='final' ||
                (a.stage==='layout' && !isManuscriptSupport(a.name)))) return false;
              if (type==='artifacts' && ['reference','poster-original','slogan-original'].includes(role)) return false;
              return !isLayoutStage || role==='extension' || role==='mockup' || !(a.visual?.candidate || role==='comparison') || p.visualAdoption?.artifacts.includes(a.storageKey);
            });
            input[type] = records.map((record) => {
              const path = join(dir, filename(record.name));
              if(p.fullProposal && record.storedHash) check(fileDigest(p,record)===record.storedHash,'上游文件已变化，请先核对 '+record.name,422);
              copyFileSync(disk(p, record.storageKey), path, constants.COPYFILE_EXCL);
              return { name: record.name, kind: record.kind, stage: record.stage, text: record.text, visual:record.visual, ...(p.visualAdoption?.artifacts?.includes(record.storageKey) ? {adoptedForLayout:true} : {}), visualOnly:record.visualOnly, renderPage:record.renderPage, ...(record.strategyHash ? {strategyHash:record.strategyHash} : {}), path };
            });
          }
          if (p.stage==='copy') {
            const sources=input.artifacts.filter(file=>file.stage==='strategy' && file.kind==='text');
            check(sources.length,'未找到本项目当前策略稿，无法交给文案',422);
            input.strategyHandoff=sources.map(file=>{
              const bytes=readFileSync(file.path);
              const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
              const sha256=hash(bytes);
              check(text.trim() && (!file.strategyHash || file.strategyHash===sha256) &&
                (file.text===undefined || text===file.text || text===file.text+'\n'),
                '策略副本与本项目存档不一致或正文为空，请先核对策略稿',422);
              return {name:file.name,sha256};
            });
          }
          const onEvent = (text) => {
            if (typeof text==='string' && text.trim()) {
              const event=JSON.stringify({stage:p.stage,at:now(),text:text.slice(0,500)});
              db.prepare("INSERT INTO project_events(project_id,entry) SELECT id,? FROM projects WHERE id=? AND json_extract(state,'$.claim')=?").run(event,id,claim);
            }
          };
          if (p.pendingDeckStyle) {
            const { style: nextStyle, returnStatus, studyOnly, studySource, edition } = p.pendingDeckStyle;
            check(typeof runLayout === 'function', '当前工作台缺少排版执行器', 409);
            onEvent(studyOnly ? '开始制作三套视觉方向样张' : '切换提案版式风格为「' + (DECK_STYLE_LABELS[nextStyle] || nextStyle) + '」');
            const styled = await runLayout({
              project: input,
              dir,
              onEvent,
              signal: abort.signal,
              style: nextStyle, studyOnly, studySource, edition, scriptFolder:join(root,'editorial'),
            });
            if (studyOnly) {
              const live=get(id);
              check(live?.claim===claim,'此轮样张已结束',409);
              const sample=styled.artifacts[0];
              check(styled.artifacts.length===1 && /^视觉方向样张-[a-f0-9-]{36}\.json$/u.test(sample?.name) &&
                /^[\da-f]{64}$/u.test(styled.source) && styled.total>0,'方向样张不完整',422);
              const stored=storeFile(live,filename(sample.name),join(dir,sample.name),'text');
              unpublished.add(disk(live,stored.storageKey));
              live.artifacts=live.artifacts.filter(a=>a.name!==live.directionStudy?.name);
              live.artifacts.push({...stored,stage:'layout'});
              live.directionStudy={name:stored.name,source:styled.source,total:styled.total,edition};
              live.status=returnStatus;
              live.owner=null;live.claim=null;live.error=null;
              delete live.attemptKey;
              delete live.pendingDeckStyle;
              note(live,'三套样张已就绪，选定方向后再生成整本 PPTX');
              save(live);unpublished.clear();prune();claim=null;
              continue;
            }
            const newPptx = styled.artifacts.find((a) => a.kind === 'pptx');
            const newBatch = newPptx?.name.match(/^提案-([a-f0-9-]{36})\.pptx$/u)?.[1];
            const pageFiles = styled.artifacts
              .filter((a) => Number.isInteger(a.renderPage))
              .sort((a, b) => a.renderPage - b.renderPage);
            const live=get(id);
            check(live?.claim===claim,'该次运行已结束',409);
            check(newPptx && newBatch && styled.pages>0 && pageFiles.length===styled.pages &&
              pageFiles.every((a,i)=>a.renderPage===i+1) && (!studySource || styled.pages===live.directionStudy?.total),
              '整本导出页面不完整，已保留原稿',422);
            if (live.artifacts.some(a=>a.kind==='pptx' || a.stage==='final')) protectVersion(live,{status:returnStatus});
            live.artifacts=live.artifacts.filter(a=>a.stage!=='final' &&
              (a.stage!=='layout' || (!a.talkPlan && isManuscriptSupport(a.name)) || a.name===live.directionStudy?.name));
            const storedOutputs = styled.artifacts.map((a) => {
              const name = filename(a.name);
              const stored = storeFile(live, name, join(dir, name), a.kind);
              unpublished.add(disk(live, stored.storageKey));
              return {
                ...stored,
                stage: 'layout',
                ...(a.talkPlan && {talkPlan:true,originalChanges:input.previousLayoutChanges}),
                ...(Number.isInteger(a.renderPage) ? { renderPage: a.renderPage } : {}),
              };
            });
            live.artifacts.push(...storedOutputs);
            live.deckStyle=nextStyle;
            live.deckEdition=edition || 'full';
            live.layoutFromManuscript=true;
            live.layoutChanges=styled.layoutChanges || [];
            live.stage='layout';
            live.status='waiting';
            live.awaitingLayoutReview=true;
            delete live.layoutDraftOnly;
            delete live.layoutMaterialsOnly;
            delete live.finalReview;
            delete live.finalReturn;
            delete live.pendingDeckStyle;
            live.error = null;
            live.claim = null;
            live.owner = null;
            note(live, '已切换为「' + (DECK_STYLE_LABELS[nextStyle] || nextStyle) + '」风格（' + styled.pages + ' 页）');
            delete live.attemptKey;
            save(live);
            unpublished.clear();
            prune();
            claim = null;
            continue;
          }
          onEvent('比稿负责人执行「'+labels[stages.indexOf(p.stage)]+'」');
          const runner = p.stage === 'layout' ? (p.layoutDraftOnly ? runManuscript : runLayout) : runStage;
          check(typeof runner === 'function', '当前工作台缺少这个阶段的执行器', 409);
          const job={
            stage: p.stage,
            project: input,
            dir,
            onEvent,
            checkpointDir: join(root,id,'.call-checkpoints',p.attemptKey),
            signal: abort.signal,
          };
          if (p.fullProposal && p.focus && p.stage==='final') {
            check(p.focus.state==='pending','当前选定稿没有待执行意见',409);
            const {reviseFocused}=await import('./focused-revision.mjs');
            await prepareFullStage?.(job);
            const result=await reviseFocused(job);
            abort.signal.throwIfAborted();
            const current=get(id);
            check(current?.claim===claim && current.status==='running' && current.focus?.pin===p.focus.pin &&
              current.focus.round===p.focus.round && deliveryFor(current).state!=='stale','选定稿或原件已变更',409);
            for (const item of result.files) {
              const name=filename(item.name);
              check(!current.artifacts.some(a=>a.name===name),'文件名重复 '+name,422);
              const file=storeFile(current,name,item.bytes??item.path,item.kind);
              unpublished.add(disk(current,file.storageKey));
              check(file.storedHash===item.sha256,'验收结果与交付文件不符',422);
              current.artifacts.push({...file,stage:'final',focusRound:current.focus.round,
                ...(item.kind==='text'?{text:item.bytes.toString('utf8')}:{})});
            }
            current.focus=result.focus;
            current.status='waiting';current.claim=null;current.owner=null;current.error=null;
            delete current.attemptKey;
            check(deliveryFor(current).state===result.focus.state,'本次验收凭据与选定稿不符',422);
            note(current,result.focus.result.reason);
            save(current);unpublished.clear();prune();
            rmSync(job.checkpointDir,{recursive:true,force:true});
            claim=null;
            continue;
          }
          if (p.fullProposal && ['visual','layout','final'].includes(p.stage)) {
            const {runFullStage}=await import('./full-proposal.mjs');
            await prepareFullStage?.(job);
            const result=await runFullStage(job,p.stage==='visual' && !p.kvSprint ? await visualLibrary?.(job) : undefined);
            abort.signal.throwIfAborted();
            const current=get(id);
            check(current?.claim===claim && current.status==='running','项目已变更',409);
            check(result.stage===p.stage && result.files?.length,'阶段没有可登记的交付物',422);
            if (p.stage==='final') {
              if(result.refined){
                protectVersion(current,{status:'failed',error:'已恢复终审中间版。可重试当前阶段继续返修和复验。',attemptKey:undefined});
                current.artifacts=current.artifacts.filter(a=>!['layout','final'].includes(a.stage));
              } else protectVersion(current,{status:'failed',error:'已恢复排版稿，重试可再次终审。'});
            }
            for (const item of result.files) {
              const name=filename(item.name);
              check(!current.artifacts.some(a=>a.name===name),'重复的提案文件名 '+name,422);
              const file=storeFile(current,name,item.bytes??item.path,item.kind);
              unpublished.add(disk(current,file.storageKey));
              check(file.storedHash===item.sha256,'提案原件身份不匹配',422);
              current.artifacts.push({...file,stage:result.refined && item.stage==='layout'?'layout':p.stage,...(item.kind==='text'?{text:item.bytes.toString('utf8')}:{})});
            }
            if (!current.kvSprint) current.creativeTeam=result.team;
            if (current.kvSprint) current.status='done';
            else if (p.stage==='final') {
              current.status=(result.hold || (result.refined && !result.next))?'waiting':'running';
            } else current.stage=stages[stages.indexOf(p.stage)+1];
            current.error=null;
            current.claim=null;
            current.owner=null;
            delete current.attemptKey;
            note(current,result.team.progress);
            save(current);
            unpublished.clear();
            prune();
            rmSync(job.checkpointDir,{recursive:true,force:true});
            claim=null;
            continue;
          }
          let draftArtifacts=[];
          if (p.stage==='layout' && p.layoutFromManuscript && !p.layoutDraftOnly && !manuscriptArtifact(input.artifacts)) {
            check(typeof runManuscript==='function','请配置夜航文字及读图 API 后编稿',409);
            const drafted=await runManuscript(job);
            draftArtifacts=drafted.artifacts.map(file=>({...file,stage:'layout'}));
            check(manuscriptArtifact(draftArtifacts),'排版前未取得同版逐页稿',422);
            input.artifacts.push(...draftArtifacts);
          }
          const result = await runner(job);
          if (draftArtifacts.length) result.artifacts=[...draftArtifacts,...result.artifacts];
          const live = get(id);
          check(live?.claim === claim, '该次运行已结束', 409);
          if (p.stage === 'layout' && p.layoutDraftOnly) {
            check(result.artifacts?.length && result.artifacts.every(a=>a.kind==='text'),
              '仅写逐页稿时只接收文字产物', 422);
          }
          if (p.researchDigestOnly) {
            const digest = validateResearchDigest(result.researchDigest,live.research.findings);
            const strategyAdvice = validateStrategyAdvice(result.strategyAdvice,digest);
            readDecision(result.decisionStudy,live);
            archiveVersion(live);
            live.research = {...live.research,digest,strategyAdvice};
            if(result.decisionStudy)live.research.decisionStudy=result.decisionStudy;
            else delete live.research.decisionStudy;
            delete live.researchDigestOnly;
            delete live.research.digestPending;
            if (live.mode==='auto' && macroResearchGaps(live.research,live).length) {
              live.research=researchHandoff(live.research,live);
              continueResearch(live,true);
            } else if (p.researchOnly) live.status = 'waiting';
            else live.stage = 'strategy';
            live.error = null;
            live.claim = null;
            live.owner = null;
            note(live,'已从本版核实发现编辑研究摘要');
            delete live.attemptKey;
            save(live);
            prune();
            claim = null;
            continue;
          }
          if (p.stage==='brief') {
            check(validBriefScope(result.briefScope),'简报缺少有效的提案范围判断',422);
            const {status,types,reason}=result.briefScope;
            live.briefScope={status,types,reason:reason.trim()};
          }
          const needsBriefInput=p.stage==='brief' && live.briefScope.status!=='accepted';
          check(Array.isArray(result.artifacts) && (needsBriefInput ? result.artifacts.length===0 : result.artifacts.length>0), '这一阶段没有交回文件', 422);
          if(p.stage==='strategy' && result.decisionStudy) {
            readDecision(result.decisionStudy,live);
            live.research={...live.research,decisionStudy:result.decisionStudy};
          }
          if(p.fullProposal && p.stage==='strategy' && result.strategicRoutes) {
            const {validateHandoff}=await import('./route-strategy.mjs');
            live.strategicRoutes=validateHandoff(result,live.research.findings,live.research.decisionStudy?.study?.opportunity);
            live.strategyChecks=result.strategyChecks;
            note(live,'三条策略已完成交叉检查，分别交给文案与视觉。');
          }
          if (p.stage === 'copy') {
            const names = result.directions;
            const review = result.copyReview;
            const text = result.artifacts.find((a) => a.kind === 'text' && typeof a.text === 'string')?.text;
            check(Array.isArray(names) && names.length === 3 && names.every((d) => typeof d === 'string' && d.trim())
              && new Set(names).size === 3, '文案未交回三个不同方向', 422);
            check(copyHandoffReady(review, names, text), '本版文案或对应的选句记录不完整，不能交接', 422);
            live.directions = names;
            live.copyReview = review;
            live.copyHandoff={projectId:live.id,strategy:input.strategyHandoff};
          }
          if (p.stage === 'visual') {
            const expected = p.mode==='collab' ? [p.choice] : p.directions;
            for (const ref of result.artifacts.filter(a => a.visual?.role === 'reference')) {
              const v = ref.visual;
              check(ref.kind === 'image' && /\.(?:png|jpe?g)$/i.test(ref.name) && expected.includes(v.direction) &&
                /^[a-f0-9]{64}$/.test(v.sha256) && [v.pageUrl,v.sourceUrl].every(url => URL.canParse(url) && new URL(url).protocol === 'https:') &&
                typeof v.query === 'string' && v.query.trim() && !v.candidate && !v.recommended, '公开参考图来源或方向记录无效', 422);
            }
            const images = result.artifacts.filter(a=>a.kind==='image' && !nonCandidateVisualRoles.has(a.visual?.role));
            for (const original of result.artifacts.filter(a=>a.visual?.role==='slogan-original')) {
              const v=original.visual;
              check(original.kind==='image' && /^[a-f0-9]{64}$/.test(v.sha256) && !v.candidate && !v.recommended &&
                images.some(a=>a.visual?.direction===v.direction && a.visual.sloganRepair?.sourceName===original.name &&
                  a.visual.sloganRepair.sourceSha256===v.sha256), '标题修订缺少同方向初稿或对应回执', 422);
            }
            const posterOriginals=result.artifacts.filter(a=>a.visual?.role==='poster-original');
            const posterRevisions=images.filter(a=>a.visual?.artworkRevision);
            check(posterRevisions.length===posterOriginals.length && posterRevisions.every(revised=>{
              const proof=revised.visual.artworkRevision;
              const originals=posterOriginals.filter(original=>original.name===proof.sourceName &&
                original.visual.direction===revised.visual.direction && original.visual.sha256===proof.sourceSha256);
              return originals.length===1;
            }), '海报修订缺少同方向初稿或对应回执',422);
            for (const original of posterOriginals) {
              const v=original.visual;
              check(original.kind==='image' && /^[a-f0-9]{64}$/.test(v.sha256) && expected.includes(v.direction) &&
                !v.candidate && !v.recommended && posterRevisions.filter(a=>a.visual.artworkRevision.sourceName===original.name).length===1 &&
                hash(readFileSync(join(dir,filename(original.name))))===v.sha256, '海报修订初稿原图或哈希不符',422);
            }
            const isFastAutoVisual = p.mode==='auto' && images.length>0 && images.every(a=>a.visual?.fastAuto===true);
            if (isFastAutoVisual) {
              const perDirection = expected.length ? images.length / expected.length : 0;
              check((perDirection === 3 || perDirection === 2) && expected.every(direction=>{
                const batch = images.filter(a=>a.visual?.direction===direction).map(a=>a.visual);
                return Array.from({length: perDirection}, (_, k) => k + 1).every(i=>batch.some(a=>a.candidate===i)) &&
                  batch.every(a=>a.role==='main' && Array.isArray(a.hardIssues) && (!a.recommended || (!a.blocked && !a.hardIssues.length)) && typeof a.reason==='string' && a.reason.trim()) &&
                  batch.filter(a=>a.recommended).length<=1;
              }), '自动模式视觉阶段需要每方向两至三张同版主视觉及快速选优记录', 422);
            } else check(images.length===expected.length*3 && expected.every(direction=>{
              const batch = images.filter(a=>a.visual?.direction===direction).map(a=>a.visual);
              if (![1,2,3].every(i=>batch.some(a=>a.candidate===i)) || !batch.every(a=>a.role==='main' &&
                ['first','action','words','alternative'].every(k=>typeof a.blind?.[k]==='string' && a.blind[k].trim()) &&
                typeof a.edit==='string' && a.edit.trim() && typeof a.research==='string' && a.research.trim() &&
                ['视觉','品牌','用户','传播'].every(role=>a.scores?.some(v=>v.role===role && Number.isInteger(v.score) && v.score>=1 && v.score<=5)) &&
                a.scores.length===4 && a.mean===a.scores.reduce((sum,v)=>sum+v.score,0)/4 && typeof a.blocked==='boolean' && a.reason?.trim())) return false;
              const winners = batch.filter(a=>a.recommended);
              if (batch.some(a=>a.selectionPolicy===POSTER_EVIDENCE_POLICY)) {
                if (!batch.every(a=>a.selectionPolicy===POSTER_EVIDENCE_POLICY && a.output!=='packaging' &&
                  a.transferAudit?.criteria && Array.isArray(a.hardIssues) &&
                  a.hardIssues.every(issue=>typeof issue==='string' && issue.trim()) && a.blocked===Boolean(a.hardIssues.length) &&
                  (a.selectionHold===undefined || !a.blocked && typeof a.selectionHold==='string' && a.selectionHold.trim())) ||
                  ![1,2,3].every(priority=>batch.some(a=>a.priority===priority))) return false;
                const held = batch.some(a=>a.selectionHold);
                if (held && !batch.some(a=>a.hardIssues.some(issue=>issue.startsWith('三方向并排')))) return false;
                const eligible = batch.filter(a=>!a.blocked && !a.selectionHold);
                return eligible.length ? winners.length===1 && eligible.includes(winners[0]) &&
                  winners[0].priority===Math.min(...eligible.map(a=>a.priority)) : !winners.length;
              }
              const eligible = batch.filter(a=>!a.blocked && a.mean>=4);
              return eligible.length ? winners.length===1 && eligible.includes(winners[0]) && winners[0].mean===Math.max(...eligible.map(a=>a.mean)) : !winners.length;
            }), '视觉阶段需要每方向三张同版主视觉及完整复核推荐', 422);
          }
          const final=p.stage==='final' ? result.finalReview : null;
          const activeDraft=manuscriptArtifact(live.artifacts);
          const refined=final?.protocol===finalProtocol && ['ready','blocked'].includes(final.outcome);
          if (refined) {
            check(final.auditComplete===true && Array.isArray(final.pages) &&
              (final.outcome==='blocked'
                ? Array.isArray(final.blockingPages) && final.blockingPages.length &&
                  final.blockingPages.every(n=>final.pages.includes(n)) && stages.includes(final.returnStage) && final.returnStage!=='final'
                : !final.blockingPages?.length),'逐页审读凭据或必改项记录不完整，请重新终审',422);
            const original=live.artifacts.findLast(a=>a.stage==='layout' && a.kind==='pptx');
            const files=result.artifacts.filter(a=>a.finalLayout);
            const newPptx=files.filter(a=>a.kind==='pptx');
            const batch=final.pptx?.match(/^提案-([a-f0-9-]{36})\.pptx$/u)?.[1];
            check(batch && original?.name===final.originalPptx && original.name!==final.pptx &&
              newPptx.length===1 && newPptx[0].name===final.pptx &&
              hash(readFileSync(join(dir,filename(final.pptx))))===final.sha256 &&
              files.filter(a=>a.name==='提案预览-'+batch+'.deck.json').length===1 &&
              files.filter(a=>a.name==='终审逐页稿-'+batch+'.plan.json').length===1 &&
              result.artifacts.some(a=>a.name===final.contact && a.kind==='image' && !a.finalLayout) &&
              result.artifacts.some(a=>a.name===final.report && a.kind==='text' && !a.finalLayout) &&
              [1,2,3].includes(final.rounds),'精修版与原版、全览或终审回执无法核对',422);
            protectVersion(live,{stage:'layout',status:'waiting',awaitingLayoutReview:true});
            live.artifacts=live.artifacts.filter(a=>a.stage!=='layout' || isManuscriptSupport(a.name));
            live.layoutChanges=[];
          }
          const occupied = new Set(
            [...live.attachments, ...live.artifacts].map((a) => a.name.normalize('NFC').toLowerCase()),
          );
          const outputs = result.artifacts.map((a) => {
            const name = filename(a.name),
              key = name.normalize('NFC').toLowerCase();
            check(!occupied.has(key), '产物文件名重复：' + name, 422);
            occupied.add(key);
            check(['image', 'pptx', 'text'].includes(a.kind), '产物类型无效', 422);
            const stage=refined && a.finalLayout ? 'layout' : p.stage;
            const stored=storeFile(live,name,join(dir,name),a.kind);
            unpublished.add(disk(live,stored.storageKey));
            const strategyHash=p.stage==='strategy' && a.kind==='text' ? hash(readFileSync(disk(live,stored.storageKey))) : null;
            return {
              ...stored, ...(strategyHash ? {strategyHash} : {}),
              stage,
              ...(activeDraft?.talkPlan && refined && a.finalLayout && name.startsWith('终审逐页稿-') &&
                {talkPlan:true,originalChanges:activeDraft.originalChanges || []}),
              ...(stage==='layout' && Number.isInteger(a.renderPage) ? {renderPage:a.renderPage} : {}),
              ...(p.stage === 'visual' && a.visual ? {visual:a.visual} : {}),
              ...(typeof a.text === 'string' ? { text: a.text } : {}),
            };
          });
          for (const ref of outputs.filter(file => file.visual?.role === 'reference')) {
            check(hash(readFileSync(disk(live, ref.storageKey))) === ref.visual.sha256, '公开参考原件与来源记录不一致', 422);
          }
          if (p.stage === 'research') {
            for (const ref of result.research?.findings?.flatMap(f=>f.images ?? []) ?? []) {
              let file = outputs.find(a=>a.kind==='image' && a.name===ref.name);
              if (!file) {
                file=historicalImage(live,ref)?.file;
                if (file && !live.artifacts.some(a=>a.storageKey===file.storageKey)) outputs.push(file);
              }
              check(file && [ref.sourceUrl,ref.pageUrl].every(url=>URL.canParse(url) && new URL(url).protocol==='https:') &&
                ref.observation?.trim() && ref.title?.trim() && hash(readFileSync(disk(live,file.storageKey)))===ref.sha256,
                '竞品观察需要本轮原图、来源和匹配的图片哈希',422);
            }
          }
          live.artifacts.push(...outputs);
          if (p.stage==='layout' && Array.isArray(result.layoutChanges)) live.layoutChanges=result.layoutChanges;
          live.claim = null;
          live.owner = null;
          if (outputs.length) note(live, '已保存' + outputs.length + '份' + labels[stages.indexOf(p.stage)] + '产物');
          if (p.stage === 'research') {
            live.research = researchHandoff(result.research, live);
            if (live.research.ready) {
              if (live.research.digestPending) {
                live.researchDigestOnly = true;
                note(live,'已保存完整研究底稿，继续编辑客户摘要');
              } else if (live.researchOnly) {
                live.status = 'waiting';
                note(live, '本轮研究已完成，可查看证据后进入策略');
              } else {
                note(live, '研究已形成有依据的判断，交给策略');
                live.stage = 'strategy';
              }
            } else {
              continueResearch(live);
            }
          } else if (needsBriefInput) {
            live.status='waiting';
            note(live,live.briefScope.reason);
          } else if (p.stage === 'brief' && p.mode==='collab') {
            live.status='waiting';
            note(live,'请确认任务卡后开始研究');
          } else if (p.stage === 'copy' && p.mode === 'collab') {
            live.status = 'waiting';
            note(live, '等待你选择创意方向');
          } else if (p.stage === 'visual') {
            const autoAdopted = live.mode==='auto' && outputs.some(a=>a.visual?.fastAuto===true) ? pickAutoVisualAdoption(live) : null;
            if (autoAdopted) {
              live.visualAdoption = { at: now(), ...autoAdopted, materials: [] };
              if (typeof runManuscript === 'function') live.layoutFromManuscript = true;
              delete live.layoutDraftOnly;
              delete live.layoutMaterialsOnly;
              live.stage = 'layout';
              note(live, autoAdopted.autoFallbackNotes?.length
                ? '自动模式已为三方向采用最优图稿（含兜底说明），进入排版：' + autoAdopted.autoFallbackNotes.join('；')
                : '自动模式已为三方向采用推荐主视觉，自动进入排版');
            } else {
              live.status = 'waiting';
              const noWinner=outputs.some(a=>a.visual?.candidate &&
                !outputs.some(w=>w.visual?.direction===a.visual.direction && w.visual.recommended));
              const evidenceSelection=outputs.some(a=>a.visual?.selectionPolicy===POSTER_EVIDENCE_POLICY);
              note(live,noWinner ? (evidenceSelection ? '有方向尚无可推荐的主视觉，请查看原因' :
                '有方向尚无达标主视觉，请查看原因并修改') :
                evidenceSelection ? '各方向已按评审意见推荐图稿，等待采用' : '每方向已推荐同批达标最高稿，等待采用');
            }
          } else if (p.stage === 'layout' && p.layoutDraftOnly) {
            live.status = 'waiting';
            note(live, p.layoutMaterialsOnly ? '本版编稿材料和读图回执已保存，可以在版式下载' :
              '本版逐页稿、编稿材料和读图回执已保存，可以在版式查看');
          } else if (p.stage === 'final') {
            const review=result.finalReview;
            check(review && (refined || ['pass','return'].includes(review.outcome)) && typeof review.reason==='string' && review.reason.trim() && Array.isArray(review.pages),'终审未交回有效裁定',422);
            live.finalReview=review;
            const pages=live.artifacts.filter(a=>a.stage==='layout' && Number.isInteger(a.renderPage)).map(a=>a.renderPage).sort((a,b)=>a-b);
            check(new Set(review.pages).size===review.pages.length && review.pages.every(n=>pages.includes(n)),'终审页码与排版实图不符',422);
            if (review.outcome==='pass' || refined) check(pages.length && pages.every((n,i)=>n===i+1 && review.pages.includes(n)),'终审通过前须覆盖每一页排版实图',422);
            if (review.outcome==='return') {
              check(stages.includes(review.returnStage) && review.returnStage!=='final','终审退回阶段无效',422);
              revise(live,review.returnStage,review.reason,review.protocol===finalProtocol?'final_gate':'final');
              live.finalReturn=review;
              live.status='waiting';
              note(live,'终审退回'+labels[stages.indexOf(review.returnStage)]+'：'+review.reason);
            } else if (refined && (live.mode!=='auto' || review.outcome==='blocked')) {
              live.status='waiting';
              note(live,review.reason);
            } else {
              live.status = 'done';
              note(live, refined ? review.reason : '终审演练完成，可查看核对记录与 PPTX');
            }
          } else live.stage = stages[stages.indexOf(p.stage) + 1];
          const completedKey=p.attemptKey;
          delete live.attemptKey;
          save(live);
          unpublished.clear();
          prune();
          rmSync(join(root,id,'.call-checkpoints',completedKey),{recursive:true,force:true});
          claim = null;
        }
      } catch (error) {
        for (const path of unpublished) rmSync(path,{force:true});
        const p = get(id);
        if (p && p.claim === claim) {
          const transient=/ETIMEDOUT|EAI_AGAIN|ECONNRESET|socket hang up|TIMEOUT|NETWORK_ERROR|SERVER_ERROR|temporarily unavailable/i.test(String(error.message));
          if(p.fullProposal && transient && !closing && !abort.signal.aborted && p.retriedStep!==p.attemptKey){
            p.retriedStep=p.attemptKey;
            p.claim=null;p.owner=null;
            note(p,'连接中断，将从当前步骤的已保存记录自动重试一次。');
            save(p);
            if(dir)prune(dir);
            return;
          }
          if (p.researchDigestOnly && !p.research?.digest) p.research.digestPending = true;
          const retryDigest=p.fullProposal && p.researchDigestOnly;
          p.status = p.pendingDeckStyle ? (p.pendingDeckStyle.returnStatus || 'waiting')
            : p.researchDigestOnly && !retryDigest ? 'waiting' : 'failed';
          delete p.pendingDeckStyle;
          if(!retryDigest)delete p.researchDigestOnly;
          p.claim = null;
          p.owner = null;
          p.error = String(error.message).slice(0, 1800);
          note(p, p.error);
          save(p);
          if (dir) prune(dir);
        }
      } finally {
        jobs.delete(id);
        if (closing) {
          if (!jobs.size) { db.close(); lease.close(); }
        } else {
          const p = get(id);
          if (p?.status === 'running' && !p.claim) schedule(id);
        }
      }
    });
  }
  // A restarted server must expose interrupted work for an explicit retry, never replay it on launch.
  for (const { id, status } of list())
    if (status === 'running') {
      const p = get(id);
      {
        p.claim = null;
        p.owner = null;
        if (p.researchDigestOnly && !p.research?.digest) p.research.digestPending = true;
        const retryDigest=p.fullProposal && p.researchDigestOnly;
        p.status = p.pendingDeckStyle ? (p.pendingDeckStyle.returnStatus || 'waiting')
          : p.researchDigestOnly && !retryDigest ? 'waiting' : 'failed';
        delete p.pendingDeckStyle;
        if(!retryDigest)delete p.researchDigestOnly;
        p.error = '本地服务已重启，请核对已保存的结果后重试当前阶段。';
        note(p, p.error);
        save(p);
      }
    }
  function parseAttachments(attachments, existing = [], scope = 'project') {
    check(Array.isArray(attachments) && attachments.length <= 32, '单次最多 32 个附件');
    const isImage = (a) => /\.(png|jpe?g)$/i.test(a.name) || (scope === 'brainstorm' && /\.webp$/i.test(a.name));
    check(
      scope !== 'project' || [...existing.filter((a) => a.kind === 'attachment' && !a.visualOnly), ...attachments].filter(isImage).length <= 4,
      '一个项目最多上传四张参考图',
    );
    const names = new Set(existing.map((a) => a.name.normalize('NFC').toLowerCase()));
    let total = 0;
    return attachments.map((a) => {
      const name = filename(a.name),
        key = name.normalize('NFC').toLowerCase();
      check(!names.has(key), '附件文件名重复：' + name);
      names.add(key);
      check(typeof a.data === 'string' && a.data.length && a.data.length % 4 === 0, '附件内容为空或损坏');
      check(/\.(md|txt|pdf|docx|pptx)$/i.test(name) || isImage(a), '不支持的附件格式');
      const bytes = Buffer.from(a.data, 'base64');
      check(bytes.toString('base64') === a.data, '附件编码错误');
      total += bytes.length;
      if (isImage(a)) check(bytes.length <= 8 * 1024 * 1024, '每张参考图最多 8 MB');
      if (/\.pdf$/i.test(name)) check(bytes.length <= 12 * 1024 * 1024, '每份 PDF 最多 12 MB');
      check(total <= 28 * 1024 * 1024, '附件合计不能超过 28 MB');
      return { name, bytes };
    });
  }
  const drafts=proposalDrafts(db,{check,parseAttachments,now,safeId});
  function create(input) {
    const id = input.id,
      brief = input.brief?.trim(),
      attachments = input.attachments ?? [];
    check(typeof id === 'string' && safeId.test(id), '项目编号无效');
    check(
      typeof brief === 'string' && (brief.length || attachments.length) && brief.length <= 64000,
      '请填写需求或上传 Brief',
    );
    check(['auto', 'collab'].includes(input.mode), '工作模式无效');
    check(Array.isArray(attachments) && attachments.length <= 32, '单次最多 32 个附件');
    const kind = input.proposalKind;
    check(kind === undefined || ['packaging', 'kv'].includes(kind), '提案类型无效');
    const options = normalizeOutlineOptions(kind, input.outlineOptions);
    check(input.creativeTeam===undefined || typeof input.creativeTeam==='boolean','创意团队选项无效');
    if (input.creativeTeam) {
      check(input.mode==='auto' && brief && !attachments.length && !input.researchOnly && kind!=='packaging' &&
        !options.include.length && !options.singleTouchpoint,'创意团队仅支持全自动文字简报的 KV 提案，附件、包装和自定义大纲请使用常规模式');
    }
    check(input.fullProposal===undefined || typeof input.fullProposal==='boolean','完整提案选项无效');
    check(input.kvSprint===undefined || (typeof input.kvSprint==='boolean' && (!input.kvSprint || input.fullProposal===true)),'十稿试选只适用于全自动文字 KV');
    if (input.fullProposal) check(input.mode==='auto' && !input.creativeTeam && !input.researchOnly &&
      kind==='kv' && brief && !attachments.length && !options.include.length && !options.singleTouchpoint,'完整创意提案需要全自动文字 KV');
    const config = {
      ...(input.fullProposal ? {fullProposal:true} : {}),
      ...(input.kvSprint ? {kvSprint:true} : {}),
      ...(input.creativeTeam ? {creativeTeam:{version:1,progress:'已接收创意团队任务'}} : {}),
      ...(input.researchOnly===true ? {researchOnly:true} : {}),
      ...(kind ? { proposalKind: kind } : {}),
      ...(options.include.length || options.singleTouchpoint ? { outlineOptions: options } : {}),
    };
    const identity = [brief, input.mode, attachments.map((a) => [a.name, a.data])];
    if (Object.keys(config).length) identity.push(config);
    const inputHash = hash(JSON.stringify(identity));
    const existing = get(id);
    if (existing) {
      check(existing.inputHash === inputHash, '此项目编号已用于不同任务', 409);
      return existing;
    }
    drafts.checkCreate(id,input.draftVersion);
    const files = parseAttachments(attachments);
    const p = {
      id,
      inputHash,
      ...config,
      brief,
      mode: input.mode,
      title: (brief.split('\n')[0] || files[0]?.name || '新提案').slice(0, 64),
      stage: 'brief',
      status: 'running',
      revision: 1,
      updatedAt: now(),
      commands: {},
      claim: null,
      owner: null,
      attachments: [],
      artifacts: [],
      versions: [],
      feedback: [],
      events: [],
      directions: [],
      choice: null,
    };
    mkdirSync(join(root, id, 'files'), { recursive: true, mode: 0o700 });
    p.attachments = files.map((f) => storeFile(p, f.name, f.bytes, 'attachment'));
    note(p, '已收到需求，开始简报阶段');
    persist(p,raw=>{
      db.prepare('INSERT INTO projects VALUES(?,?,?)').run(id,p.revision,raw);
      drafts.remove(id);
    });
    schedule(id);
    return p;
  }
  function bumpVersion(p,stage) {
    p.stageVersions ||= {};
    p.stageVersions[stage]=(p.stageVersions[stage] || 0)+1;
    delete p.attemptKey;
  }
  function revise(p,target,text,source='user') {
    protectVersion(p);
    const start=stages.indexOf(target);
    if (start<=stages.indexOf('layout')) {
      delete p.awaitingLayoutReview;
      delete p.directionStudy;
      if(start<stages.indexOf('layout')) {delete p.deckStyle;delete p.deckEdition;}
    }
    for (const stage of stages.slice(start)) bumpVersion(p,stage);
    const keepDraft=target==='layout' && p.layoutFromManuscript && !p.layoutDraftOnly;
    p.artifacts=p.artifacts.filter(a=>stages.indexOf(a.stage)<start || keepDraft && a.stage==='layout' && isManuscriptSupport(a.name));
    if (target==='brief') delete p.briefScope;
    if (start<=1) { p.research=null; p.researchOnly=false; p.researchFollowup=false; p.researchQuestionAnswered=false; delete p.researchDigestOnly; }
    if (start<=2) {
      delete p.strategicRoutes; delete p.strategyChecks;
      if(p.research?.decisionStudy){
        const {decisionStudy,...research}=p.research;
        p.research=research;
      }
    }
    if (start<=3) { delete p.copyHandoff; p.copyReview=null; p.directions=[]; p.choice=null; }
    if (start<=4) {p.visualAdoption=null; p.layoutChanges=[]; delete p.layoutDraftOnly; delete p.layoutMaterialsOnly;delete p.layoutFromManuscript;}
    if (p.fullProposal && p.creativeTeam) {
      if(start<=4) delete p.creativeTeam;
      else {
        if (start===5) delete p.creativeTeam.routes;
        delete p.creativeTeam.audit;
      }
    }
    if (start<4) p.visualRevisions=0;
    p.stage=target; p.error=null;
    delete p.finalReturn;
    delete p.finalReview;
    p.feedback.push({stage:target,version:p.stageVersions[target],at:now(),text,source});
  }
  function action(p, input) {
    const { kind, opId } = input;
    check(input.text===undefined || typeof input.text==='string','消息必须是文字');
    const text=(input.text || '').trim();
    check(typeof text === 'string' && text.length <= 64000, '消息过长');
    const attachments = input.attachments ?? [];
    const commandHash = hash(JSON.stringify([kind, text, attachments, input.expectedRevision, ...(input.researchOnly === true ? [true] : []), ...['targetStage','candidateIds','overrideReason','draftOnly','materialsOnly','route','receipt'].filter(k=>input[k]!==undefined).map(k=>[k,input[k]])]));
    if (opId) {
      check(safeId.test(opId) && !Object.hasOwn(Object.prototype, opId), '动作编号无效');
      if (Object.hasOwn(p.commands, opId)) {
        check(p.commands[opId] === commandHash, '动作编号冲突', 409);
        return p;
      }
    }
    const submitted=['revise_route','accept_route'].includes(kind) ? readDraft(p) : undefined;
    if (submitted?.text.trim()) check(kind==='revise_route' && text===submitted.text.trim(),
      '草稿已变更，请先复制意见再刷新',409);
    const scoped=['lock_route','unlock_route','revise_route','accept_route'].includes(kind);
    if (scoped || (p.focus && kind!=='pause') || kind==='restore_version' || (['message','retry'].includes(kind) && input.expectedRevision!==undefined) || kind==='confirm_brief' || kind === 'research_digest' || kind === 'choice' || kind === 'adopt' || kind === 'render_manuscript' || kind === 'research_again' || kind === 'research_continue' || kind==='accept_final' || (kind==='deck_style' && input.expectedRevision!==undefined))
      check(input.expectedRevision === p.revision, '项目版本已更新，请查看最新结果再决定', 409);
    if (p.stage==='brief' && p.briefScope && p.briefScope.status!=='accepted' && ['confirm_brief','retry'].includes(kind))
      check(false,'请先补充或重新描述提案需求',409);
    if (p.kvSprint && p.status==='done') check(['restore_version','pick_kv'].includes(kind),'十稿试选已完成，请在选图页查看原件',409);
    if (p.creativeTeam && !p.fullProposal) check(['pause','retry','restore_version'].includes(kind),'创意团队项目请使用专属选稿与提案面板',409);
    if(p.focus)check(['pause','restore_version','unlock_route','revise_route','accept_route'].includes(kind)||
      (kind==='retry'&&p.focus.state==='pending'),'本次只修改选定稿，请在选定稿提交意见或先回到三案。',409);
    if(kind==='pick_kv'){
      check(p.kvSprint && p.status==='done' && p.stage==='visual' && !p.claim &&
        opId && input.expectedRevision===p.revision,'请在本次十稿完成后刷新再选',409);
      const ids=input.candidateIds;
      check(Array.isArray(ids) && ids.length<=10 && new Set(ids).size===ids.length &&
        ids.every(id=>typeof id==='string' && /^(0[1-9]|10)$/.test(id) &&
          p.artifacts.some(a=>a.stage==='visual' && a.kind==='image' && a.name==='KV-'+id+'.png')) &&
        (!text || ids.includes(text)) && Array.isArray(attachments) && attachments.length===0,'请从本版原件中选择，深化稿必须在讨论稿内');
      p.kvSelection={ids,lead:text};
    }else if(scoped){
      check(opId && p.fullProposal && p.stage==='final' && !p.claim && ['waiting','done','failed'].includes(p.status) &&
        Array.isArray(attachments)&&!attachments.length&&!input.targetStage,'请等待出稿完成，选定稿仅接收文字意见。',409);
      const route=p.creativeTeam?.routes?.find(r=>r.key===input.route);
      check(route && (kind==='lock_route'?!p.focus:p.focus?.key===input.route),'请核对已选方案',409);
      if(kind==='unlock_route'){
        restoreVersion(p,p.focus.origin);
        note(p,'已回到三案原稿。选定稿仍在历史版本中。');
      }else{
        const status=deliveryFor(p);
        check(status && status.state!=='stale','原件或审读记录发生变化',409);
        if(kind==='lock_route'){
          check(route.plan && route.direction?.design && p.creativeTeam.audit?.refined &&
             p.artifacts.some(a=>a.name==='终审记录.json') && p.artifacts.every(a=>a.storedHash && fileDigest(p,a)===a.storedHash),
             '需要本版完整终审记录和三案原件',409);
          const pin=lockIdentity(p,n=>p.artifacts.find(f=>f.name===n).storedHash);
          const origin=protectVersion(p);
          check(origin,'原件未能保存，请先核对文件',409);
          p.focus={key:route.key,pin,origin,state:'locked',round:0};
          p.status='waiting';p.error=null;delete p.attemptKey;
          note(p,'已锁定 '+route.key+' 案「'+route.theme+'」。三案原稿已保存。');
        }else if(kind==='revise_route'){
          check(p.status==='waiting' && ['locked','review','blocked'].includes(p.focus.state),'当前稿不能接收新意见',409);
          check(text && text.length<=5000 && parts(text).length<=24,'请一次写入 1 至 24 条意见，合计不超过 5000 字。');
          check(protectVersion(p),'未能保存修改前的版本',409);
          let request=text;
          if(p.focus.state==='review'&&status.state==='review'){
            const record=JSON.parse(p.artifacts.find(a=>a.name===p.focus.result.receipt).text);
            const tasks=reviewTasks(text,p.focus.result.book,record.log);
            if(tasks&&tasks.length<=5000&&parts(tasks).length<=24)request=tasks;
          }
          p.focus={...p.focus,round:p.focus.round+1,request,state:'pending'};
          p.feedback.push({stage:'final',version:p.stageVersions?.final||0,at:now(),source:'user',text});
          p.status='running';p.error=null;delete p.attemptKey;
          note(p,'仅修改 '+route.key+' 案，完成后逐条验收。');
        }else{
          check(p.focus.state==='review' && status.state==='review' && input.receipt===p.focus.result.sha256,
            '需要意见逐条通过、选定稿复验通过，并确认当前验收记录。',409);
          check(protectVersion(p),'未能保护验收前版本',409);
          p.focus.state='accepted';p.focus.accepted=input.receipt;p.focus.acceptedAt=now();
          p.status='done';note(p,'已确认 '+route.key+' 案定稿，其他两案保留原稿。');
        }
      }
    } else if (kind==='pause') {
      if (input.expectedRevision!==undefined) check(Number.isInteger(input.expectedRevision) && input.expectedRevision<=p.revision && input.expectedRevision>=(p.creativeTeam?.startedAtRevision ?? 1),'已切换任务，请刷新后再暂停',409);
      check((p.fullProposal || p.creativeTeam) && p.status==='running','仅能暂停运行中的创意团队',409);
      p.status='failed';
      p.error='已暂停。重试将复用已保存的结果，正在生成的请求可能已计入用量。';
      p.claim=null;
      p.owner=null;
      note(p,p.error);
    } else if (kind==='restore_version') {
      check(typeof opId==='string' && opId && text && Array.isArray(attachments) && !attachments.length,'请指定版本和恢复操作编号');
      restoreVersion(p,text);
    } else if (kind==='confirm_brief') {
      check(p.mode==='collab' && p.stage==='brief' && p.status==='waiting' && !p.finalReturn,'当前没有待确认任务卡',409);
      p.researchOnly = input.researchOnly === true;
      p.stage='research'; p.status='running'; note(p,'用户已确认任务卡');
    } else if (kind === 'choice') {
      check(
        p.status === 'waiting' && !p.finalReturn && p.stage === 'copy' && p.directions.includes(text),
        '当前方向不可选',
        409,
      );
      p.choice = text;
      note(p, '已选择：' + text);
      p.stage = 'visual';
      p.status = 'running';
    } else if (kind === 'adopt') {
      check(p.status === 'waiting' && !p.finalReturn && p.stage === 'visual', '当前没有待采用的图稿', 409);
      check(input.draftOnly === undefined || typeof input.draftOnly === 'boolean', '逐页编稿选项无效');
      check(input.materialsOnly === undefined || (input.draftOnly === true && input.materialsOnly === true), '材料包选项无效');
      check(!input.draftOnly || typeof runManuscript === 'function', '请在夜航配置文字与读图 API 后编写逐页稿', 409);
      const candidates = p.artifacts.filter(a=>a.visual?.candidate && !nonCandidateVisualRoles.has(a.visual.role));
      const directions=p.mode==='collab' ? [p.choice] : p.directions;
      const selections=input.candidateIds;
      const reason=input.overrideReason;
      check(reason===undefined || (typeof reason==='string' && reason.length<=4000),'采用说明无效');
      let selected;
      if (selections!==undefined) {
        check(Array.isArray(selections) && selections.length===directions.length && selections.every(id=>typeof id==='string'),'每个方向各选一张主视觉');
        selected=selections.map(id=>candidates.find(a=>a.storageKey===id));
        check(selected.every(Boolean) && directions.every(d=>selected.filter(a=>a.visual.direction===d).length===1),'只能选择当前各方向的候选稿',409);
        check(selected.every(a=>a.visual.recommended) || reason?.trim(),'采用非推荐稿时请写明理由');
      } else {
        selected=p.artifacts.filter(a=>a.stage==='visual' && a.kind==='image' && !nonCandidateVisualRoles.has(a.visual?.role) && (!candidates.length || a.visual?.recommended));
        check(!candidates.length || directions.every(d=>selected.some(a=>a.visual.direction===d)),'请为每个方向选择图稿并说明采用理由',409);
      }
      check(!selected.some(a=>a.visual?.fastAuto && (a.visual.blocked || a.visual.hardIssues?.length)),
        '有必改项的主视觉需先修改，再进入排版',409);
      const chosen=selected.map(a=>a.storageKey);
      check(chosen.length, '没有图稿可采用', 409);
      const files = parseAttachments(attachments, [...p.attachments, ...p.artifacts], 'layout');
      p.visualAdoption = { at: now(), artifacts: chosen, ...(reason?.trim() ? {overrideReason:reason.trim()} : {}),
        materials: files.map(f => storeFile(p, f.name, f.bytes, 'attachment')) };
      if (input.draftOnly) p.layoutDraftOnly = true;
      else delete p.layoutDraftOnly;
      if (input.materialsOnly) p.layoutMaterialsOnly = true;
      else delete p.layoutMaterialsOnly;
      if (typeof runManuscript==='function' && !input.draftOnly) p.layoutFromManuscript=true;
      else delete p.layoutFromManuscript;
      note(p, p.layoutMaterialsOnly ? '用户采用本版视觉稿，整理同版编稿材料' :
        p.layoutDraftOnly ? '用户采用本版视觉稿，整理同版材料并编写逐页稿' :
        p.layoutFromManuscript ? '用户采用本版视觉稿，编写逐页稿后直接排版' : '用户采用本版视觉稿，继续本地排版');
      p.stage = 'layout';
      p.status = 'running';
    } else if (kind === 'render_manuscript') {
      check(p.stage==='layout' && p.status==='waiting' && p.layoutDraftOnly && !p.layoutMaterialsOnly &&
        manuscriptArtifact(p.artifacts),'当前没有可排版的本版逐页稿',409);
      delete p.layoutDraftOnly;
      p.layoutFromManuscript=true;
      p.status='running';
      note(p,'用户确认本版逐页稿，开始排版');
    } else if (kind === 'research_digest') {
      check(!p.claim && p.stage === 'research' && p.status === 'waiting' && p.research?.ready && (!p.research.sections || p.research.digestPending),'没有等待交接的已核研究结果',409);
      p.researchDigestOnly = true;
      p.status = 'running';
      note(p,'开始从当前已核研究发现重新编辑摘要');
    } else if (kind === 'research_continue') {
      check(p.mode!=='auto' || !macroResearchGaps(p.research,p).length,'研究依据未齐，须先补查',409);
      const conditional = canRequestStrategy(p);
      check(!p.claim && (conditional || (p.stage === 'research' && p.status === 'waiting' && p.research?.ready && !p.research.digestPending && p.researchOnly)),
        '没有等待交接的研究成果', 409);
      if (conditional && p.research.strategyReturned) {
        const previous=historyOf(p).findLast(v=>v.stage==='strategy' && v.research)?.research;
        protectVersion(p);
        p.research={...p.research,strategyReturned:false,next:previous?.next || ''};
      }
      if (conditional) p.research.conditional = true;
      p.researchOnly = false;
      p.stage = 'strategy';
      p.status = 'running';
      note(p, conditional ? '带已核发现和未决问题进入策略，开始撰写策略' : '已确认查看研究结果，继续策略');
    } else if (kind === 'research_again') {
      check(
        !p.claim &&
          p.status !== 'running' &&
          p.stage !== 'brief' &&
          p.artifacts.some((a) => a.stage === 'brief'),
        '当前无法从研究重新开始，请在本次运行结束后查看',
        409,
      );
      const continuing = p.stage === 'research' && !p.research?.ready && (p.status === 'waiting' || p.researchFollowup === true);
      const question = p.research?.question;
      if (continuing && question) check(text, '请回答研究问题，或选择按现有条件继续', 400);
      protectVersion(p);
      p.researchQuestionAnswered = Boolean(continuing && (question || p.researchQuestionAnswered));
      p.researchFollowup = continuing;
      p.researchOnly = input.researchOnly === true;
      p.artifacts = p.artifacts.filter((a) => a.stage === 'brief');
      p.stage = 'research';
      p.status = 'running';
      p.error = null;
      p.research = null;
      p.copyReview = null; delete p.copyHandoff;
      if(p.fullProposal) delete p.creativeTeam;
      p.layoutChanges=[]; p.visualRevisions=0; delete p.finalReturn; delete p.finalReview;
      delete p.awaitingLayoutReview; delete p.directionStudy; delete p.deckStyle; delete p.deckEdition;
      p.directions = [];
      p.choice = null;
      p.visualAdoption = null;
      delete p.layoutDraftOnly;
      delete p.layoutMaterialsOnly;
      delete p.layoutFromManuscript;
      for (const stage of stages.slice(1)) bumpVersion(p,stage);
      if (text)
        p.feedback.push({
          version:p.stageVersions.research,
          at: now(),
          stage: 'research',
          text,
          ...(continuing && question ? { question } : {}),
        });
      note(p, '已保存前版，沿用原简报重新研究' + (text ? '：' + text.slice(0, 180) : ''));
    } else if (kind==='study_directions' || kind==='choose_direction') {
      check(!p.fullProposal && !p.creativeTeam && input.expectedRevision===p.revision && !p.claim && ['waiting','done'].includes(p.status) &&
        ['layout','final'].includes(p.stage) && !p.layoutMaterialsOnly && manuscriptArtifact(p.artifacts) &&
        typeof runLayout==='function','当前逐页稿不可用或版本已更新，请刷新后再试',409);
      const studyOnly=kind==='study_directions';
      check(!studyOnly || ['','full','talk','director'].includes(text),'不支持的提案用途');
      const [style,source,extra]=text.split('/');
      if (!studyOnly) {
        check(artDirections.some(d=>d.id===style) && extra===undefined && source && source===p.directionStudy?.source &&
          p.artifacts.some(a=>a.name===p.directionStudy.name && a.stage==='layout'),'样张已失效，请重新生成',409);
      }
      const edition=studyOnly ? (['director','talk'].includes(text)?text:'full') : (p.directionStudy?.edition || 'full');
      p.pendingDeckStyle={returnStatus:p.status,studyOnly,edition,
        ...(!studyOnly && {style,studySource:source})};
      p.status='running';
      p.error=null;
      note(p,studyOnly?'制作三套视觉方向样张':'已选「'+DECK_STYLE_LABELS[style]+'」，正在排版整本提案');
    } else if (kind==='review_direction') {
      check(input.expectedRevision===p.revision && !p.claim && p.stage==='layout' && p.status==='waiting' &&
        p.awaitingLayoutReview && p.artifacts.some(a=>a.kind==='pptx' && a.stage==='layout'),
        '请先完成本版排版，刷新后再送交终审',409);
      delete p.awaitingLayoutReview;
      p.stage='final'; p.status='running';
      note(p,'已确认本版排版，送交终审');
    } else if (kind === 'deck_style') {
      check(!p.fullProposal && !p.creativeTeam && DECK_STYLES.includes(text) && !artDirections.some(d=>d.id===text), '不支持的提案风格');
      check(!p.claim && ['waiting','done'].includes(p.status) && ['layout', 'final'].includes(p.stage), '当前状态暂不支持切换版式风格', 409);
      check(typeof runLayout === 'function', '当前工作台缺少排版执行器', 409);
      check(
        manuscriptArtifact(p.artifacts) ||
          p.artifacts.some((a) => a.stage === 'layout' && /^终审逐页稿-[a-f0-9-]{36}\.plan\.json$/u.test(a.name)),
        '当前项目缺少逐页稿，暂不支持切换风格',
        409,
      );
      p.pendingDeckStyle = { style: text, returnStatus: p.status };
      p.status = 'running';
      p.error = null;
      note(p, '切换提案版式风格为「' + DECK_STYLE_LABELS[text] + '」，正在本地重排');
    } else if (kind==='refine_full') {
      check(p.fullProposal && p.stage==='final' && p.status==='waiting' && !p.claim && input.expectedRevision===p.revision &&
        p.creativeTeam?.audit && !p.creativeTeam.audit.hold && !p.focus && deliveryFor(p).state!=='stale','没有可精修的三套提案',409);
      if(p.creativeTeam.audit.refined){
        const report=p.artifacts.find(a=>a.name==='终审记录.json');
        check(opId&&input.receipt===report?.storedHash&&deliveryFor(p).state==='review'&&!text&&!attachments.length,'复验记录已更新或含额外意见',409);
        const remaining=revisitRoutes(JSON.parse(report.text),p.creativeTeam.routes,p.research?.findings);
        check(remaining.length&&protectVersion(p),'没有可继续精修的同版任务',409);
        p.creativeTeam.audit.revisit=report.storedHash;
      }
      p.status='running';
      note(p,p.creativeTeam.audit.revisit?'保留复验原件，按剩余建议定向精修。':'保留三岗首审，按权限精修后复核');
    } else if (kind==='accept_final' && p.fullProposal) {
      check(p.stage==='final' && p.status==='waiting' && !p.claim && text==='验收当前三套提案' &&
        deliveryFor(p)?.state==='review','本次需要核对三套完整提案及其复验记录',409);
      protectVersion(p);
      const team=p.creativeTeam;
      team.audit.acceptedAt=now();
      team.audit.acceptedReport=p.artifacts.find(f=>f.name==='终审记录.json').storedHash;
      p.status='done';
      team.progress='提案人已验收当前三套提案。';
      note(p,team.progress);
    } else if (kind === 'accept_final') {
      const review=p.finalReview;
      const current=p.artifacts.findLast(a=>a.stage==='layout' && a.kind==='pptx');
      check(p.stage==='final' && p.status==='waiting' && !p.claim && review?.protocol===finalProtocol &&
        review.outcome==='ready' && deliveryFor(p)?.state==='review' && current?.name===review.pptx &&
        hash(readFileSync(disk(p,current.storageKey)))===review.sha256,'当前精修版未满足验收条件',409);
      review.acceptedAt=now();
      p.status='done';
      note(p,'提案人已验收本版精修 PPTX');
    } else if (kind === 'retry') {
      check(p.status === 'failed' || (p.status==='waiting' && p.finalReturn), '当前阶段无需重试', 409);
      if (p.artifacts.some(a=>a.kind==='pptx')) protectVersion(p);
      if (p.finalReturn && p.stage==='visual') {
        check((p.visualRevisions || 0)<3,'视觉修改已达三次',409);
        p.visualRevisions=(p.visualRevisions || 0)+1;
      }
      delete p.finalReturn;
      p.status = 'running';
      p.error = null;
      if(p.creativeTeam&&!p.focus) p.creativeTeam.startedAtRevision=p.revision+1;
      note(p, '用户重试当前阶段');
    } else if (kind === 'message') {
      check(p.status!=='running','当前阶段运行中，请在完成后发送修改意见',409);
      const reviseStrategy=input.targetStage==='strategy' && stages.indexOf(p.stage)>stages.indexOf('strategy') && p.artifacts.some(a=>a.stage==='strategy');
      const caseB=p.stage==='final' && p.status==='waiting' && p.finalReview?.protocol===finalProtocol;
      const fullFinal=p.fullProposal && p.stage==='final' && p.status==='waiting';
      const target=p.status==='done' || reviseStrategy || fullFinal || caseB ? input.targetStage ?? (caseB && p.finalReview.outcome==='blocked' ? p.finalReview.returnStage : 'layout') : p.stage;
      check(stages.includes(target) && (!input.targetStage || input.targetStage===target),'返工阶段无效');
      const visual=target==='visual';
      check(!visual || (p.visualRevisions || 0)<3,'视觉修改已达三次，请先确认现有稿件',409);
      check(!visual || p.attachments.length + attachments.length <= 32,'视觉资料累计最多 32 个附件');
      if (p.fullProposal && stages.indexOf(target)>=4 && attachments.length) {
        check(visual && attachments.every(a=>/\.(png|jpe?g|webp)$/i.test(a.name)), '视觉修改可附参考图。其他补充材料请从简报或研究重新提交。');
      }
      const files=parseAttachments(attachments,[...p.artifacts,...p.attachments],visual ? 'visual' : 'project');
      check(text || files.length,'请输入意见或添加文件');
      revise(p,target,text);
      p.attachments.push(...files.map(f=>({...storeFile(p,f.name,f.bytes,'attachment'),
        ...(visual && /\.(png|jpe?g)$/i.test(f.name) ? {visualOnly:true} : {})})));
      if (visual) p.visualRevisions=(p.visualRevisions || 0)+1;
      p.status='running';
      note(p,'已保存前版，按意见修改'+labels[stages.indexOf(target)]);
    } else check(false, '未知操作');
    if (opId) p.commands[opId] = commandHash;
    save(p,submitted?.token);
    if (kind==='pause') jobs.get(p.id)?.abort();
    if (p.status === 'running') schedule(p.id);
    return p;
  }
  async function handle(req, res) {
    const send = (status, value) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(value));
    };
    try {
      const host = req.headers.host ?? '';
      check(
        /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) &&
          ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress),
        '仅限本机使用',
        403,
      );
      if (req.method === 'POST')
        check(req.headers.origin === 'http://' + host, '请求必须来自当前工作台', 403);
      const parts = new URL(req.url, 'http://' + host).pathname.split('/').filter(Boolean);
      if(parts[0]==='api' && parts[1]==='proposal-drafts'){
        if(req.method==='GET' && parts.length<=3)return send(200,drafts.read(parts[2]));
        if(req.method==='POST' && parts.length===3)return send(200,drafts.write(parts[2],await body(req)));
        check(false,'接口不存在',404);
      }
      if (parts[0] === 'api' && parts[1] === 'brainstorm') {
        await brainstorm.handle({req,res,parts,send});
        return;
      }
      if (parts[0] === 'api' && parts[1] === 'library') {
        await libraryRequest({db,req,res,parts,send,body,filename,check,randomUUID});
        return;
      }
      check(parts[0] === 'api' && parts[1] === 'projects', '接口不存在', 404);
      if (parts.length === 2 && req.method === 'GET') {
        send(200, { projects: list() });
        return;
      }
      if (parts.length === 2 && req.method === 'POST') {
        send(201, { project: view(create(await body(req))) });
        return;
      }
      const input = req.method === 'POST' ? await body(req) : null;
      const p = get(parts[2]);
      check(p, '项目不存在', 404);
      if (parts.length === 3 && req.method === 'GET') {
        send(200, { project: view(p) });
        return;
      }
      if (parts.length===4 && parts[3]==='opinion-draft' && req.method==='POST') {
        send(200,writeDraft(p,input));
        return;
      }
      if (parts.length === 4 && parts[3] === 'action' && req.method === 'POST') {
        send(200, { project: view(action(p, input)) });
        return;
      }
      if (parts.length === 5 && parts[3] === 'files' && req.method === 'GET') {
        const a = [...versionFiles(p), ...p.versions.flatMap(v=>versionFiles({...v,attachments:v.snapshot?.extra?.attachments ?? []}))].find(
          (x) => x.storageKey === parts[4],
        );
        check(a, '文件不存在', 404);
        if(p.creativeTeam)check(a.storedHash && fileDigest(p,a)===a.storedHash,'文件已变化，请核对原件',409);
        // Content-Disposition wins over the anchor's suggested filename in desktop downloads.
        const history=new URL(req.url,'http://'+host).searchParams.get('history')==='1';
        const downloadName=a.kind==='pptx' ? proposalDownloadName(view(p),a,history || !p.artifacts.includes(a)) : a.name;
        const type = mime[extname(a.name).toLowerCase()] ?? 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Disposition':
            (a.kind === 'image' ? 'inline' : 'attachment') +
            "; filename*=UTF-8''" +
            encodeURIComponent(downloadName),
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Cache-Control': 'no-store',
        });
        await pipeline(createReadStream(disk(p, a.storageKey)), res);
        return;
      }
      check(false, '接口不存在', 404);
    } catch (error) {
      if (!res.headersSent)
        send(error.status ?? 500, {
          error: error.status ? error.message : '本地服务未能处理请求，请检查服务日志',
        });
      if (!error.status) console.error(error);
    }
  }
  return {
    handle,
    close() {
      closing = true;
      brainstorm.close();
      for (const abort of jobs.values()) abort.abort();
      if (!jobs.size) { db.close(); lease.close(); }
    },
  };
}
