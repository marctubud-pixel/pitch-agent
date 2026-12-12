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

export type DeckStyle = 'bento' | 'editorial' | 'consulting';
export interface Project extends Summary {
  proposalKind?: 'kv' | 'packaging';
  briefScope?: {status: 'accepted' | 'unclear' | 'unsupported'; types: string[]; reason: string};
  finalReturn?:{returnStage:StageId;reason:string};
  delivery?: {state:'draft'|'blocked'|'review'|'ready'|'accepted'|'stale'|'unverified'; reason:string; cleared:boolean};
  finalReview?: RefinedReview | {outcome: 'pass' | 'return'; reason: string};
  deckStyle?: DeckStyle;
  canSwitchDeckStyle?: boolean;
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
export type Action = 'restore_version' | 'confirm_brief' | 'message' | 'choice' | 'retry' | 'adopt' | 'render_manuscript' | 'research_again' | 'research_continue' | 'research_digest' | 'accept_final' | 'deck_style' | 'review_direction';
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
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetch(
    path,
    body === undefined
      ? { cache: 'no-store', signal }
      : { signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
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
