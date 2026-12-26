import type { DraftStatus } from '../useProposalDrafts';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Mode } from '../types';
import { ACCEPT, fileIssue, type Summary } from '../live';
import { AttachButton } from './Attachments';
import { EXAMPLE_BRIEF } from '../data/project';
import { Icon } from './Icon';
import { withoutProposalImage } from './brainstormProposal';
import './StartScreen.css';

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

const briefLimit = 64_000;
const tooLong = '项目需求最多 64,000 个字符，请精简文字或保留附件。';
const textFile = (file: File) => /\.(txt|md)$/i.test(file.name);

export async function convertBriefFile(brief: string, files: File[], index: number) {
  const file = files[index];
  if (!file || !textFile(file)) throw Error('仅支持将 TXT、MD 转为需求文字。');
  // Even three-byte UTF-8 characters must fit the service's UTF-16 limit.
  if (file.size > briefLimit * 3 + 3) throw Error(tooLong);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw Error('无法读取文字，请检查文件或另存为 UTF-8 编码。');
  }
  if (!text.trim()) throw Error('文件没有可用文字，请检查内容。');
  if (/\p{Cc}/u.test(text.replace(/[\t\r\n]/g, ''))) throw Error('文件包含非文本内容，请另存为 UTF-8 纯文本。');
  const next = brief ? brief + '\n\n' + text : text;
  if (next.length > briefLimit) throw Error(tooLong);
  return { brief: next, files: files.filter((_, i) => i !== index) };
}

export function deliveryLimit(brief: string, files: File[], outline: OutlineSelection) {
  if (files.length) return '保留附件';
  if (outline.classic) return '已选「全自动只做一套」';
  if (outline.include.length || outline.singleTouchpoint) return '已自定义提案结构';
  if (outline.kind === 'packaging') return '包装项目';
  if (!outline.kind && (!/KV|海报|主视觉|灯箱|平面广告/iu.test(brief) ||
    /包装设计|包装提案|包装方案|调研报告/u.test(brief))) return '未指定 KV';
  return '';
}

function DraftFeedback({status}: {status: DraftStatus}) {
  if (!status) return null;
  if (status.problem) return <div className="draft-problem" role="alert">
    草稿未保存。{status.problem}{' '}
    <button type="button" className="link-btn" onClick={status.retry}>重试保存</button>{' '}
    <button type="button" className="link-btn" onClick={status.copy}>另存为新草稿</button>
  </div>;
  return <span className="draft-status" role="status">
    {status.saving ? '正在保存草稿…' : status.saved ? '草稿已保存到本机' : ''}
  </span>;
}

/** A. 起始页：一个大输入框 + 上传 Brief */
export function StartScreen({
  local,
  initialBrief,
  initialFiles,
  initialOutline,
  projects,
  onSubmit,
  onEdit,
  status,
  onBrainstorm,
}: {
  local: boolean;
  initialBrief: string;
  initialFiles: File[];
  initialOutline: OutlineSelection;
  projects: Summary[];
  onBrainstorm?: (brief: string, files: File[], outline: OutlineSelection) => void;
  status?: DraftStatus;
  onEdit?: (brief:string, files:File[], outline:OutlineSelection)=>void;
  onSubmit: (brief: string, files: File[], outline: OutlineSelection) => void;
}) {
  const [brief, setBrief] = useState(initialBrief);
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [outline, setOutline] = useState(initialOutline);
  useLayoutEffect(() => {
    if (brief !== initialBrief || files !== initialFiles || outline !== initialOutline) {
      onEdit?.(brief, files, outline);
    }
  }, [brief, files, outline, initialBrief, initialFiles, initialOutline, onEdit]);
  const [error, setError] = useState('');
  const [readingIndex, setReadingIndex] = useState<number>();
  const reading = readingIndex !== undefined;
  const limited = deliveryLimit(brief, files, outline);
  const file = useRef<HTMLInputElement>(null);
  const add = (items: File[]) => {
    setFiles((prev) => [...prev, ...items]);
    setError('');
  };
  async function convert(index: number) {
    setReadingIndex(index);
    setError('');
    try {
      const next = await convertBriefFile(brief, files, index);
      setBrief(next.brief);
      setFiles(next.files);
    } catch (e) {
      setError((e instanceof Error ? e.message : '文字读取失败。') + '需求和附件均已保留。');
    } finally {
      setReadingIndex(undefined);
    }
  }
  const submit = () => {
    if (reading) return;
    const issue = fileIssue(files);
    if (issue) {
      setError(issue);
      return;
    }
    if (!brief.trim() && !files.length) {
      setError('先写下项目需求，或上传一份 Brief。');
      return;
    }
    if (brief.trim().length > briefLimit) {
      setError(tooLong);
      return;
    }
    onSubmit(brief, files, outline);
  };
  return (
    <main className="entry">
      <div className="entry-box">
        <div className="draft-heading">
          <h1 className="entry-title">这次要提什么案？</h1>
          <DraftFeedback status={status} />
        </div>
        <label className="sr-only" htmlFor="brief-input">
          项目需求
        </label>
        <textarea
          id="brief-input"
          className="entry-input"
          placeholder="写下产品、受众、卖点和使用场景。做海报时，写明「KV」或「主视觉」。"
          value={brief}
          readOnly={reading}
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
            disabled={reading}
            multiple
            onChange={(e) => {
              add(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <button type="button" className="btn" disabled={reading} onClick={() => file.current?.click()}>
            <Icon name="upload" />
            上传 Brief
          </button>
          <AttachButton projects={projects} inputId="start-refs" label="参考资料" drop="down" onAdd={add} disabled={reading} />
          {onBrainstorm && <button type="button" className="btn" disabled={reading}
            onClick={() => onBrainstorm(brief, files, outline)}>创意脑暴</button>}
          <button type="button" className="link-btn" disabled={reading} onClick={() => {setBrief(EXAMPLE_BRIEF); setError('')}} hidden={!!brief.trim()}>
            填入示例
          </button>
        </div>
        {!!files.length && <ul className="att-chips brief-files">
          {files.map((f, i) => (
            <li key={i} className="file-chip">
              <span className="file-chip-name" title={f.name}>{f.name}</span>
              {textFile(f) && <button type="button" className="link-btn brief-convert"
                disabled={reading} onClick={() => convert(i)} aria-label={'将 ' + f.name + ' 转为需求文字'}>
                {readingIndex === i ? '正在读取…' : '转为需求文字'}
              </button>}
              <button type="button" disabled={reading} aria-label={'移除 ' + f.name}
                onClick={() => {
                  const next=withoutProposalImage(brief,f);
                  setFiles(files.filter((_, n) => n !== i));
                  setBrief(next.brief);
                  setError(next.warning);
                }}>×</button>
            </li>
          ))}
        </ul>}
        {files.some(textFile) && <p className="hint">转换会把文字追加到上方需求框，并从附件中移除该文件。</p>}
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
        {local && (files.length || brief.trim() || outline.kind) ? (
          <p className="brief-delivery" role="status">{limited
            ? limited + '，全自动将制作一套常规提案。三套提案和 10 张 KV 仅适用于无附件、默认结构的文字 KV。'
            : '全自动可选三套提案或只做 10 张 KV。'}</p>
        ) : null}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-dark btn-xl" disabled={reading} onClick={submit}>
          继续选模式 →
        </button>
      </div>
    </main>
  );
}

/** B. Only the decision owner changes. Delivery options belong with the brief. */
export function ModeScreen({brief, attachments, busy, status, outline, local, sprint, onSprintChange, onBack, onStart, onBrainstorm}: {
  brief: string;
  sprint: boolean;
  status?: DraftStatus;
  onSprintChange: (sprint: boolean) => void;
  attachments: File[];
  busy: boolean;
  outline: OutlineSelection;
  local: boolean;
  onBack: () => void;
  onBrainstorm?: () => void;
  onStart: (m: Mode, fullProposal?: boolean, kvSprint?: boolean) => void;
}) {
  const limited = deliveryLimit(brief, attachments, outline);
  const full = local && !limited;
  if (local) return <main className="entry">
    <div className="mode-box work-modes">
      <div className="draft-heading">
        <button type="button" className="back-link" disabled={busy} onClick={onBack}>← 修改需求</button>
        <DraftFeedback status={status} />
      </div>
      <h1 className="entry-title">想怎么合作？</h1>
      <div className="work-choices">
        <section>
          <h2>全自动</h2>
          <div>
            {full && <div className="work-delivery" role="radiogroup" aria-label="交付内容">
              <label><input name="deliverable" type="radio" checked={!sprint} onChange={()=>onSprintChange(false)} disabled={busy}/>三套提案</label>
              <label><input name="deliverable" type="radio" checked={sprint} onChange={()=>onSprintChange(true)} disabled={busy}/>只做 10 张 KV</label>
            </div>}
            <p aria-live="polite">{full ? sprint ? '调研后出图，止于选稿，不含 PPT。' : '从调研到终审，拿到一主两备。' : '制作一套常规提案，需要你确认时暂停。'}</p>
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
        <summary>{attachments.length ? '带附件仅做一套，如何改选三套提案或 10 张 KV？' : limited+'，如何改选三套提案或 10 张 KV？'}</summary>
        <p>点「修改需求」，直接填写文字，或把 TXT、MD 转为需求文字。移除其余附件，在「提案结构」中选择 KV，其余选项保持未勾选。</p>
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
