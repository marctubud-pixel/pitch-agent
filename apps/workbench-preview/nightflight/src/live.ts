import type { BlindReading } from '../../src/proposal/qingyu-visual/VisualReview';
import type { Mode, StageId } from './types';
import { STAGES } from './data/project';
export interface Summary {
  id: string;
  title: string;
  stage: StageId;
  status: 'running' | 'waiting' | 'failed' | 'done';
  updatedAt?: string;
}
export interface Asset {
  name: string;
  url: string;
}
export interface Artifact extends Asset {
  stage: StageId;
  kind: 'text' | 'image' | 'pptx';
  text?: string;
  visual?: {
    direction: string;
    candidate?: number; mean?: number; recommended?: boolean; blocked?: boolean; reason?: string;
    fastAuto?: boolean;
    selectionPolicy?: 'poster-evidence'; hardIssues?: string[]; selectionHold?: string;
    scores?: {role:string; score:number; reason:string}[];
    blind?: BlindReading; edit?: string; research?: string; references?: string[];
    sha256?: string; sourceSha256?: string; pageUrl?: string; sourceUrl?: string; title?: string;
    referenceHandoff?: { admission?: { passed: boolean; ruling: {reason: string}; votes: {role: string; items: {dimension: string; score: number | null; evidence: string}[]}[] }; references: { why?: string; avoid?: string; role: 'main' | 'auxiliary' | 'sharedBrand'; name: string; sha256: string; borrow: string; apply: string }[] };
    role: 'reference' | 'comparison' | 'sketch' | 'main' | 'extension' | 'mockup';
    output?: 'packaging' | 'kv' | 'event';
    format?: 'portrait' | 'landscape';
    label?: string;
    subject?: string;
  };
}
export type CopyRole = 'copy' | 'brand' | 'user' | 'comms';
export type CopyDuty = 'continuity' | 'feature' | 'emotion';
export type DirectionId = 'A' | 'B' | 'C';
export interface ReviewedDirection {
  id: DirectionId;
  duty: CopyDuty;
  name: string;
  claim: string;
  mechanism: string;
  strategyLink: string;
  basis: string;
  main: string;
  secondary?: string;
  touchpoints?: { label: string; text: string }[];
  risk: string;
}
export interface CopyVote {
  reused?: boolean;
  role: CopyRole;
  draftHash: string;
  runId: string;
  items: {
    directionId: DirectionId;
    decision: 'pass' | 'revise' | 'hold' | 'reject';
    reason: string;
    hardRejects: string[];
    blockers: string[];
    scores: { dimension: string; score: number | null; evidence: string; reason: string; scope?: string }[];
  }[];
}
interface CopyFirstRead {
  role: CopyRole;
  runId: string;
  items: { directionId: DirectionId; reading: string; uncertainty: string }[];
}
export interface HeadlineCheck {
  criterion: string;
  passed: boolean;
  evidence: string;
  reason: string;
}
export const commonHeadlineCriteria = ['事实准确，归属清楚', '单句读得懂，念得顺', '能接上本案策略'];
export const headlineTaskByDuty: Record<CopyDuty, string> = {
  continuity: '稳健延续',
  feature: '品牌或产品特征放大',
  emotion: '用户氛围或情绪放大',
};
export function headlineReviewProtocol(review?: CopyReview) {
  if (review?.version === 3 && review.protocol === 'dual-panel-headline-v4') return 'v4';
  if (review?.version === 2 && review.protocol === 'dual-panel-headline-v3') return 'v3';
}
export interface CopyReview {
  sloganWorkbook?: {
    second?: {output:{items:{text:string;usable:boolean;observation:string}[]}}[];
    plan: { directions: { id: string; candidates: { text: string; method: string }[] }[] };
    polish: { directions: { id: string; original: string; killed: { text: string; reason: string }[]; versions: { text: string; use: string; tradeoff: string }[]; edits: string }[] };
  };
  sloganRevisions?: { changes: string[]; before: {id: string; main: string}[]; after: {id: string; main: string}[] }[];
  protocol?: 'director-headline-v1' | 'dual-panel-v2' | 'dual-panel-headline-v3' | 'dual-panel-headline-v4';
  anonymousReads?: CopyFirstRead[];
  finalAnonymousReads?: CopyFirstRead[];
  sameDraftRechecks?: CopyVote[];
  issues?: { id: string; role: CopyRole; directionId: DirectionId; origin: 'score' | 'challenge'; dimension?: string; reason?: string }[];
  criticReads?: {
    role: CopyRole;
    items: { readId?: string; directionId: DirectionId; risk: string; evidence: string }[];
  }[];
  decisionPlan?: {
    rulings: {
      challengeId: string;
      verdict: 'accepted_now' | 'accepted_later' | 'rejected' | 'pending';
      action: 'revise' | 'recheck' | 'none';
      reason: string;
    }[];
  };
  version: 1 | 2 | 3;
  status: 'ready';
  bodyHash: string;
  draft: { directions: ReviewedDirection[] };
  initialDraft: { directions: ReviewedDirection[] };
  firstVotes: CopyVote[];
  finalVotes: CopyVote[];
  challenges: {
    coverage?: {
      readId?: string; directionId: DirectionId; dimension: string; reason: string; originalClaim: string; originalObserved?: boolean; originalEvidence: string | null;
    }[];
    role: CopyRole;
    runId: string;
    draftHash: string;
    items: { id: string; directionId: DirectionId; dimension: string; objection: string; evidence: string; action: string }[];
  }[];
  changes: string[];
  recommendation: { directionId: DirectionId; reason: string; tradeoff: string; memory?: string; retell?: string; scene?: string };
  adjudication: {
    ready: boolean;
    reason: string;
    single?: { directionId: DirectionId; ready: boolean; reason: string; checks?: HeadlineCheck[] }[];
    pairs?: { pair: 'AB' | 'AC' | 'BC'; distinct?: boolean; reason: string }[];
    set?: { ready: boolean; reason: string };
    rulings: { challengeId: string; verdict: 'resolved' | 'rejected' | 'pending'; reason: string }[];
  };
}
interface EngineCopyDirection {
  id: DirectionId;
  name: string;
  main: string;
  secondary: string;
  claim: string;
  mechanism: string;
}

export interface EngineCopyReview {
  protocol: 'director-engine-selection-v1' | 'director-engine-selection-v2';
  version: 1;
  status: 'ready';
  bodyHash: string;
  draft: { directions: EngineCopyDirection[] };
  workbook: { directions: {
    id: DirectionId;
    candidates: { text: string; use: string }[];
  }[] };
  recommendation: { directionId: DirectionId; reason: string };
}

export interface ResearchImage {
  name: string;
  sha256: string;
  title: string;
  pageUrl: string;
  sourceUrl: string;
  observation: string;
  firstRead?: {front: string; raw: string};
  creatorRationale?: string;
  rationaleSourceUrl?: string;
  rationaleQuote?: string;
  rationaleAttachment?: string;
  takeaway?: string;
}
type EvidenceChoice = { line: string; refs: number[] };
type MemoryJudgment = '甲' | '乙' | '相当' | '都不足';
export type BrandMemory = {
  status: 'test' | 'keep' | 'unstable' | 'hold';
  plan: {
    retain: string; anchor: string; moment: string; line: string; cue: string; why: string;
    first: string; again: string; later: string; bridge: string; service: string;
    risk: string; recall: string; control: string; metric: string; stop: string;
  };
  rows: {brand: MemoryJudgment; action: MemoryJudgment; usable: '甲' | '乙' | '两者' | '都不足'; reason: string; risk: string}[];
};
export type DecisionStudy = {
  version: 1 | 2 | 3 | 4 | 5;
  memory?: BrandMemory;
  design?: {
    category: {enough:string; effort:string; switch:string; undo:string; proof:string; front:string};
    idea: {tension:string; anchor:string; creative:string; experience:string; service:string; resources:string};
    edit: {risk:string; role:string; scene:string; ritual:string; benefit:string; servicePlan:string};
    role:string;
    offer: {front:string; invite:string; scene:string; action:string; limit:string; control:string; metric:string; stop:string};
    review: {audit:string; practice:string; gain:string; verdict:'advance'|'keep'|'open'; delta:string; copy:string; control:string; metric:string; stop:string; serviceTest:string};
  };
  brand?: {
    challenge: {ref:number; objection:string; parity:string; lost:string; equal:string};
    decision: {
      level:'tradeoff'|'trial'|'memory'|'open'; proof:string; reason:string; purchase:string; productTest:string; equalBet:string; withdraw:string;
      creative:string; gap:string; experiment:string; metric:string; stop:string;
    };
  };
  study: {
    opportunity?: {
      goal:string; inference:string; change:string; proposition:string; signature:string; swap:string; measure:string;
      marketDecision:string; competitionDecision:string; audienceDecision:string;
    };
    choice: string; alternative: string; rival: string;
    market: EvidenceChoice; competition: EvidenceChoice; audience: EvidenceChoice;
    proof: string; tradeoff: string; limit: string; probe: string; move: string; test: string;
  };
};

export interface ResearchGap {kind:string;chapter:string;message:string;findingRef:string}
type RefinedReview = {
  protocol: 'case-b-1.2.0';
  reason: string;
  rounds: 1 | 2 | 3;
  auditComplete?: boolean;
  blockingPages?: number[];
  changed: number;
  pptx: string;
  originalPptx: string;
  contact: string;
  report: string;
} & ({outcome: 'ready'; acceptedAt?: string} | {outcome: 'blocked'; returnStage: StageId});

export type DeckStyle = 'bento' | 'editorial' | 'consulting' | 'moon' | 'press' | 'film';
export interface TeamJudge {
  main: string;
  alts?: string[];
  why: string;
  notes: Record<string, string>;
}
export interface VisualIdea {
  detail: string;
  discovery: string;
  effect: string;
  feeling: string;
  brand: string;
}
export interface Commerce {
  visualIdea?: VisualIdea;
  id: DirectionId;
  name: string;
  objective: string;
  goal: string;
  occasion: string;
  tension: string;
  choice: string;
  proof: string;
  tradeoff: string;
  scene: string;
  arc: string;
  action: string;
  metric: string;
  commonMeasure?: string;
  test: string;
}
export interface TeamRoute {
  plan?: {frames?:Record<number,string>;origin?:{camera?:{frames:Record<number,{show:string;hide:string}>};key:string;kv:string;strategyId:string;cue?:{reveal:number;lead:string;peak:number}};story?:{question:string;clue:string;hidden:string;answer:string};slots:number[];peak:number;opening:string;turn:string;payoff:string;finish:string;reason:string};
  commerce?: Commerce;
  key: DirectionId;
  theme: string;
  why: string;
  kv: string;
  pptx?: string;
  slides?: { title: string; body?:string; preview: string; notes: string; slot?: number }[];
  direction?: {label:string; basis?:string;design?:Record<string,unknown>};
  history?: {round:number;from:number;to:number;cuts:{slot:number;into:number;why:string}[];retakes:{slot:number;why:string}[];thesis:string}[];
}
export interface CreativeTeam {
  storyboard?:{books:{key:string;attempts:{result:Record<string,{seen:string;repair:string}>}[]}[]};
  identity?: {brand:string; product:string};
  commerce?: Commerce[];
  version?: number;
  reused?: boolean;
  audit?: {blocked:boolean; refined?:boolean;
    byRoute?:Record<string,{state:'hold'|'revise'|'ready'|'limit'|'failed';round:number;reason?:string}>;
    corrections?:{key:string;round:number;page:number;slot:number;withdrawn:boolean;problem:string;reading:string;counter:string}[];
    reports:{role:string; key:string; summary:string; issues:string[]}[]};
  progress?: string;
  candidates?: { id: string; title: string; idea?: string; file: string }[];
  brand?: TeamJudge;
  shopper?: TeamJudge;
  decision?: {
    main: string; borrow: string; backups?: string[]; why: string; keep: string; take: string; remove: string; risk: string;
  };
  fusion?: string;
  routes?: TeamRoute[];
  reviews?: { role: string; pick: 'fusion' | 'original'; finding: string; risk: string }[];
}
export interface LockedProposal {
  key: DirectionId; state:'locked'|'pending'|'blocked'|'review'|'accepted'; round:number; origin:string; request?:string;
  result?:{book:TeamRoute;sha256:string;receipt:string;reason:string;changed:number[];
    items:{index:number;text:string;verdict:'pass'|'fail';evidence:string;targets:{page:number;field:string}[]}[]};
}
export function canLock(p:Project){
  return !!(p.fullProposal && !p.focus && p.stage==='final' && p.status!=='running' && p.delivery && p.delivery.state!=='stale' &&
    p.creativeTeam?.audit?.refined && p.creativeTeam.routes?.every(r=>r.direction?.design&&r.plan&&r.pptx));
}
export interface Project extends Summary {
  focus?:LockedProposal;
  opinionDraft?:{token:string;version:number;text:string};
  strategicRoutes?: Commerce[];
  fullProposal?: boolean;
  kvSprint?: boolean;
  kvSelection?: {ids:string[]; lead:string};
  fullReview?: { status:string; pages:number; summary:string };
  creativeTeam?: CreativeTeam;
  proposalKind?: 'kv' | 'packaging';
  briefScope?: {status: 'accepted' | 'unclear' | 'unsupported'; types: string[]; reason: string};
  finalReturn?:{returnStage:StageId;reason:string};
  delivery?: {state:'draft'|'blocked'|'review'|'ready'|'accepted'|'stale'|'unverified'; reason:string; cleared:boolean};
  finalReview?: RefinedReview | {outcome: 'pass' | 'return'; reason: string};
  deckStyle?: DeckStyle;
  canSwitchDeckStyle?: boolean;
  deckEdition?: 'full'|'talk'|'director';
  directionStudy?: {name:string;source:string;total:number;edition?:'full'|'talk'|'director'};
  directionActivity?: 'sampling' | 'rendering';
  awaitingLayoutReview?: boolean;
  revision: number;
  mode: Mode;
  brief: string;
  events: { stage: StageId; text: string; at: string }[];
  artifacts: Artifact[];
  versions?: { at: string; restoreLabel?: string; restoreId?: string; restoreUnavailable?: string; stage: StageId; artifacts: Artifact[]; research?: Project['research'] }[];
  canRequestStrategy?: boolean;
  canWriteManuscript?: boolean;
  canRenderManuscript?: boolean;
  layoutDraftOnly?: boolean;
  layoutMaterialsOnly?: boolean;
  researchFollowup?: boolean;
  research?: {
    decisionStudy?: DecisionStudy;
    searchScope?: {replacements?:{from:string;to:string}[];attempts?:{query:string;source:string;count:number}[];unreadable?:{url:string;reason:string}[];queries:string[];urls:string[];readable:number;pages:{title:string;url:string;reason?:string}[]};
    ready: boolean;
    question?: string;
    conditional?: boolean;
    digestPending?: boolean;
    sections?: {chapter:string;conclusion:string;explanation:string;sourceDetail?:string;evidenceIndices:number[]}[];
    strategyAdvice?: { recommendation: string; findingIndices: number[] }[];
    digest?: {
      chapter: '行业与市场' | '竞争与同类传播' | '人群与接触情境';
      title: string;
      detail: string;
      findingIndex: number;
    }[];
    findings: { chapter?:string; conclusion: string; evidence: string; source: string; url: string; implication: string; images?: ResearchImage[] }[];
    gaps: (string | ResearchGap)[];
    next: string;
  };
  copyReview?: CopyReview | EngineCopyReview | null;
  directions: string[];
  choice?: string;
  error?: string;
  attachments?: (Asset & {visualOnly?: boolean})[];
  feedback?: { text: string; at: string }[];
}
export type Action = 'pick_kv' | 'lock_route' | 'unlock_route' | 'revise_route' | 'accept_route' | 'restore_version' | 'confirm_brief' | 'message' | 'choice' | 'retry' | 'pause' | 'adopt' | 'render_manuscript' | 'research_again' | 'research_continue' | 'research_digest' | 'accept_final' | 'deck_style' | 'review_direction' | 'study_directions' | 'choose_direction';
const statusName = { running: '进行中', waiting: '等你决定', failed: '已中断', done: '已完成' };
type ResearchStatus = Summary & Partial<Pick<Project, 'delivery' | 'mode' | 'briefScope' | 'research' | 'researchFollowup' | 'canRequestStrategy' | 'layoutDraftOnly' | 'layoutMaterialsOnly'>>;
export const researchQuestion = (p: ResearchStatus) =>
  p.stage === 'research' &&
  p.status === 'waiting' &&
  p.mode === 'collab' &&
  p.research &&
  !p.research.ready &&
  p.research.findings.length
    ? p.research.question?.trim() || ''
    : '';
export function briefNeedsClarification(p: ResearchStatus) {
  return p.stage === 'brief' && p.status === 'waiting' &&
    (p.briefScope?.status === 'unclear' || p.briefScope?.status === 'unsupported');
}
export const deliveryLabel = (p: ResearchStatus) => p.delivery ? ({
  ready:'终审通过', accepted:'已验收', blocked:'必改项待处理', review:'待你验收',
  stale:'文件待核对', unverified:'待重新核验', draft:'未完成终审',
})[p.delivery.state] : '';
export const projectStatus = (p: ResearchStatus) => {
  if (p.stage==='final' && ['done','waiting'].includes(p.status)) return deliveryLabel(p) || (p.status==='done'?'已生成':statusName[p.status]);
  if (p.stage === 'layout' && p.layoutDraftOnly && p.status === 'waiting') return p.layoutMaterialsOnly ? '材料包已就绪' : '逐页稿已就绪';
  if (briefNeedsClarification(p)) return p.briefScope?.status === 'unsupported' ? '委托超出范围' : '委托内容待明确';
  if (researchQuestion(p)) return '等待你的判断';
  if (p.stage === 'research' && p.status === 'running' && p.researchFollowup) return '定向补查中';
  if (p.stage === 'research' && p.status === 'waiting') {
    if (!p.research) return '查看研究';
    if (p.research.digestPending) return '摘要待编辑';
    return p.research.ready ? '可进入策略' : p.canRequestStrategy ? '可进入策略' : '待补查';
  }
  return statusName[p.status];
};
export function phase(p: Project, s: StageId) {
  const n = STAGES.findIndex((x) => x.id === s),
    current = STAGES.findIndex((x) => x.id === p.stage);
  return p.status === 'done' || n < current
    ? 'done'
    : n > current
      ? 'pending'
      : p.status === 'waiting'
        ? 'waiting'
        : 'active';
}
export const stageLabel = (p: Project, s: StageId) =>
  s === p.stage ? projectStatus(p) : phase(p, s) === 'done' ? '已完成' : '未开始';
export const endpoint = (id: string) => '/api/projects/' + encodeURIComponent(id);
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal, keepalive=false): Promise<T> {
  const r = await fetch(
    path,
    body === undefined
      ? { cache: 'no-store', signal }
      : { signal, keepalive, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
  const data = await r.json().catch(() => ({ error: '本地服务未返回项目数据' }));
  if (!r.ok || data.error)
    throw new Error(typeof data.error === 'string' ? data.error : '请求失败（' + r.status + '）');
  return data;
}
export function visualCandidateStatus(visual?: Artifact['visual']) {
  if (visual?.recommended) return '评审推荐';
  if (visual?.selectionPolicy !== 'poster-evidence') return;
  if (visual.selectionHold) return '待并排核对';
  if (typeof visual.blocked === 'boolean') return visual.blocked ? '需修改' : '可选';
}

export function safeURL(raw: string) {
  try {
    const u = new URL(raw, location.origin);
    if (u.origin === location.origin && /^https?:$/.test(u.protocol)) return u.href;
  } catch {}
  return undefined;
}
export function encodeFile(f: File) {
  return new Promise<{ name: string; data: string }>((ok, bad) => {
    const r = new FileReader();
    r.onerror = () => bad(new Error('无法读取 ' + f.name));
    r.onload = () => ok({ name: f.name, data: String(r.result).split(',')[1] });
    r.readAsDataURL(f);
  });
}
export function clock(at: string) {
  const d = new Date(at);
  return Number.isNaN(d.getTime())
    ? at
    : d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export const ACCEPT = '.txt,.md,.pdf,.docx,.pptx,.png,.jpg,.jpeg';
export function fileIssue(files: File[]) {
  if (files.some((f) => !ACCEPT.split(',').some((ext) => f.name.toLowerCase().endsWith(ext))))
    return '请选择 TXT、MD、PDF、DOCX、PPTX、PNG 或 JPG 文件。';
  if (files.length > 32) return '每次最多添加 32 个附件。';
  if (files.reduce((n, f) => n + f.size, 0) > 28 * 1024 * 1024) return '附件合计不能超过 28 MB。';
  if (files.some((f) => !f.size)) return '请移除空文件后再提交。';
  const keys = files.map((f) => f.name.normalize('NFC').toLowerCase());
  if (new Set(keys).size !== files.length) return '有两个附件同名，请重命名其中一份。';
  return '';
}

export const isDeckPreview = (a: Artifact) =>
  a.stage === 'layout' && a.kind === 'text' && a.name.endsWith('.deck.json');
