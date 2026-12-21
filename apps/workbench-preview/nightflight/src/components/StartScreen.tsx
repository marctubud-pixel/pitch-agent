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

/** A. 起始页：一个大输入框 + 上传 Brief（模拟） */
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
        <p className="eyebrow">交给主理人 · 它在你睡觉时继续做</p>
        <h1 className="entry-title">这次要提什么案？</h1>
        <label className="sr-only" htmlFor="brief-input">
          项目需求
        </label>
        <textarea
          id="brief-input"
          className="entry-input"
          placeholder={EXAMPLE_BRIEF}
          value={brief}
          onChange={(e) => {
            setBrief(e.target.value);
            setError('');
          }}
          rows={6}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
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
          <button type="button" className="link-btn" onClick={() => setBrief(EXAMPLE_BRIEF)}>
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
          继续 →
        </button>
        <p className="entry-foot">
          写清想做什么、产品属于什么品类、有哪些卖点，就可以开始调研。下一步选择合作方式。
        </p>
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
  return <main className="entry">
    <div className="mode-box simple-mode">
      <button type="button" className="back-link" disabled={busy} onClick={onBack}>← 返回修改需求</button>
      <h1 className="entry-title">想怎么合作？</h1>
      <div className={onBrainstorm ? 'mode-grid mode-three' : 'mode-grid'}>
        <section className="mode-col">
          <h2>全自动</h2>
          <p className="mode-lead">{full ? sprint ? '调研、定策略、出图，选稿由你定。' : '夜航从调研做到终审，交付一主两备。' : '夜航自动推进，需要你确认时会暂停。'}</p>
          {full && <label className="kv-switch"><input type="checkbox" checked={sprint} disabled={busy}
            onChange={e=>setSprint(e.target.checked)}/>只做 10 张 KV</label>}
          <button type="button" className="btn btn-dark btn-xl" disabled={busy} onClick={() => full && sprint ? onStart('auto',true,true) : onStart('auto', full)}>{full && sprint ? '生成 10 张 →' : '全自动开始 →'}</button>
        </section>
        <section className="mode-col">
          <h2>协作</h2>
          <p className="mode-lead">一起定方向，关键选择由你拍板。</p>
          <button type="button" className="btn btn-dark btn-xl" disabled={busy} onClick={() => onStart('collab')}>协作开始 →</button>
        </section>
        {onBrainstorm && <section className="mode-col">
          <h2>创意脑暴</h2>
          <p className="mode-lead">先看十个方向，挑喜欢的继续发散。</p>
          <button type="button" className="btn btn-xl" disabled={busy} onClick={onBrainstorm}>进入脑暴 →</button>
        </section>}
      </div>
      <p className="entry-foot" aria-live="polite">{busy ? '正在建立项目…' : '生成时会使用已配置的模型额度。'}</p>
    </div>
  </main>;
}
