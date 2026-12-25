import { useRef, useState } from 'react';
import type { Mode } from '../types';
import { ACCEPT, fileIssue, type Summary } from '../live';
import { AttachButton, AttachmentChips } from './Attachments';
import { EXAMPLE_BRIEF } from '../data/project';
import { Icon } from './Icon';

export type OutlineSelection = {
  kind: '' | 'packaging' | 'kv';
  include: string[];
  singleTouchpoint: boolean;
  classic?: boolean;
};
export const defaultOutline: OutlineSelection = { kind: '', include: [], singleTouchpoint: false };
const extras = {
  packaging: [['series', '系列 SKU']],
  kv: [['adaptation', '第二画幅'], ['process', '制作过程'], ['motion', '动效']],
} as const;

/** A. 起始页：一个大输入框 + 上传 Brief */
export function StartScreen({
  initialBrief,
  initialFiles,
  initialOutline,
  projects,
  onSubmit,
  onBrainstorm,
}: {
  initialBrief: string;
  initialFiles: File[];
  initialOutline: OutlineSelection;
  projects: Summary[];
  onBrainstorm?: (brief: string, files: File[], outline: OutlineSelection) => void;
  onSubmit: (brief: string, files: File[], outline: OutlineSelection) => void;
}) {
  const [brief, setBrief] = useState(initialBrief);
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [outline, setOutline] = useState(initialOutline);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const add = (items: File[]) => {
    setFiles((prev) => [...prev, ...items]);
    setError('');
  };
  const submit = () => {
    const issue = fileIssue(files);
    if (issue) {
      setError(issue);
      return;
    }
    if (!brief.trim() && !files.length) {
      setError('先写下项目需求，或上传一份 Brief。');
      return;
    }
    onSubmit(brief.trim() || '请根据随附的 Brief 制作提案。', files, outline);
  };
  return (
    <main className="entry">
      <div className="entry-box">
        <h1 className="entry-title">这次要提什么案？</h1>
        <label className="sr-only" htmlFor="brief-input">
          项目需求
        </label>
        <textarea
          id="brief-input"
          className="entry-input"
          placeholder="写下产品、受众、卖点和使用场景。做海报时，写明「KV」或「主视觉」。"
          value={brief}
          onChange={(e) => {
            setBrief(e.target.value);
            setError('');
          }}
          rows={5}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="entry-tools">
          <input
            ref={file}
            id="brief-file"
            type="file"
            className="sr-only"
            accept={ACCEPT}
            multiple
            onChange={(e) => {
              add(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <button type="button" className="btn" onClick={() => file.current?.click()}>
            <Icon name="upload" />
            上传 Brief
          </button>
          <AttachButton projects={projects} inputId="start-refs" label="参考资料" drop="down" onAdd={add} />
          {onBrainstorm && <button type="button" className="btn"
            onClick={() => onBrainstorm(brief, files, outline)}>创意脑暴</button>}
          <button type="button" className="link-btn" onClick={() => {setBrief(EXAMPLE_BRIEF); setError('')}} hidden={!!brief.trim()}>
            填入示例
          </button>
        </div>
        <AttachmentChips items={files} remove={(i) => setFiles((fs) => fs.filter((_, n) => n !== i))} />
        <details className="outline-settings">
          <summary>提案结构 · {outline.kind === 'kv' ? 'KV' : outline.kind === 'packaging' ? '包装' : '按简报识别'}</summary>
          <div>
            <label>提案类型{' '}
              <select value={outline.kind} onChange={(e) => setOutline({
                ...defaultOutline, kind: e.target.value as OutlineSelection['kind'],
              })}>
                <option value="">按简报识别</option>
                <option value="packaging">包装</option>
                <option value="kv">KV</option>
              </select>
            </label>
            {outline.kind && <fieldset>
              <legend>本次委托</legend>
              {outline.kind==='kv' && <label><input type="checkbox" checked={!!outline.classic}
                onChange={e=>setOutline({...outline,classic:e.target.checked})} /> 全自动只做一套</label>}
              {[...extras[outline.kind], ['activation', '营销延展']].map(([key, label]) =>
                <label key={key}><input type="checkbox" checked={outline.include.includes(key)}
                  onChange={(e) => setOutline(prev => ({ ...prev, include: e.target.checked
                    ? [...prev.include, key] : prev.include.filter(x => x !== key) }))} /> {label}</label>)}
              <label><input type="checkbox" checked={outline.singleTouchpoint}
                onChange={(e) => setOutline({ ...outline, singleTouchpoint: e.target.checked })} /> 仅一个应用触点</label>
            </fieldset>}
          </div>
        </details>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-dark btn-xl" onClick={submit}>
          继续选模式 →
        </button>
      </div>
    </main>
  );
}

/** B. Only the decision owner changes. Delivery options belong with the brief. */
export function ModeScreen({brief, attachments, busy, outline, local, onBack, onStart, onBrainstorm}: {
  brief: string;
  fileName: string | null;
  attachments: File[];
  busy: boolean;
  outline: OutlineSelection;
  local: boolean;
  onBack: () => void;
  onBrainstorm?: () => void;
  onStart: (m: Mode, fullProposal?: boolean, kvSprint?: boolean) => void;
}) {
  const isKV = outline.kind === 'kv' || (!outline.kind &&
    /KV|海报|主视觉|灯箱|平面广告/iu.test(brief) && !/包装设计|包装提案|包装方案|调研报告/u.test(brief));
  const [sprint,setSprint]=useState(false);
  const full = local && !outline.classic && isKV && !outline.singleTouchpoint && !outline.include.length && !attachments.length;
  const limited = attachments.length ? '已添加附件' : outline.classic ? '已选只做一套' :
    outline.include.length || outline.singleTouchpoint ? '自定义了提案结构' :
    outline.kind==='packaging' ? '包装项目' : '未指定 KV';
  if (local) return <main className="entry">
    <div className="mode-box work-modes">
      <button type="button" className="back-link" disabled={busy} onClick={onBack}>← 修改需求</button>
      <h1 className="entry-title">想怎么合作？</h1>
      <div className="work-choices">
        <section>
          <h2>全自动</h2>
          <div>
            {full && <div className="work-delivery" role="radiogroup" aria-label="交付内容">
              <label><input name="deliverable" type="radio" checked={!sprint} onChange={()=>setSprint(false)} disabled={busy}/>三套提案</label>
              <label><input name="deliverable" type="radio" checked={sprint} onChange={()=>setSprint(true)} disabled={busy}/>只做 10 张 KV</label>
            </div>}
            <p aria-live="polite">{full ? sprint ? '调研后出图，止于选稿，不含 PPT。' : '从调研到终审，拿到一主两备。' : '自动推进，需要你确认时暂停。'}</p>
          </div>
          <button type="button" className="btn btn-dark" disabled={busy}
            onClick={()=>full && sprint ? onStart('auto',true,true) : onStart('auto',full)}>
            {full ? sprint ? '生成 10 张' : '生成三套提案' : '开始提案'} →</button>
        </section>
        <section>
          <h2>协作</h2><p>你确认任务、选方向、提修改意见。</p>
          <button type="button" className="btn" disabled={busy} onClick={()=>onStart('collab')}>开始协作 →</button>
        </section>
        {onBrainstorm && <section>
          <h2>创意脑暴</h2><p>围绕想法多轮出图，可加参考、做样机。</p>
          <button type="button" className="btn" disabled={busy} onClick={onBrainstorm}>进入脑暴 →</button>
        </section>}
      </div>
      {!full && <details className="work-limit">
        <summary>{limited}，使用常规提案。如何开启三案和十稿？</summary>
        <p>点「修改需求」，直接写文字简报，不添加附件。在「提案结构」中选择 KV，其余选项保持未勾选。</p>
      </details>}
      <p className="entry-foot" role="status">{busy ? '正在建立项目…' : '生成时会使用已配置的模型额度。'}</p>
    </div>
  </main>;
  return <main className="entry">
    <div className="mode-box simple-mode">
      <button type="button" className="back-link" disabled={busy} onClick={onBack}>← 返回修改需求</button>
      <h1 className="entry-title">想怎么合作？</h1>
      <div className="mode-grid">
        <section className="mode-col">
          <h2>全自动</h2>
          <p className="mode-lead">夜航自动推进，需要你确认时会暂停。</p>
          <button type="button" className="btn btn-dark btn-xl" disabled={busy} onClick={() => onStart('auto',false)}>全自动开始 →</button>
        </section>
        <section className="mode-col">
          <h2>协作</h2>
          <p className="mode-lead">一起定方向，关键选择由你拍板。</p>
          <button type="button" className="btn btn-dark btn-xl" disabled={busy} onClick={() => onStart('collab')}>协作开始 →</button>
        </section>
      </div>
      <p className="entry-foot" aria-live="polite">{busy ? '正在建立项目…' : '生成时会使用已配置的模型额度。'}</p>
    </div>
  </main>;
}
