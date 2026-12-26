import { api, encodeFile, fileIssue } from './live';
import { useEffect, useState } from 'react';
import { defaultOutline, type OutlineSelection } from './components/StartScreen';
import { originalDirection, restoreDirection } from './components/brainstormProposal';

const path = '/api/proposal-drafts';
const endpoint = (id: string) => path + '/' + encodeURIComponent(id);
export type DraftInfo = { id: string; title: string; version: number; updatedAt: string; fileCount: number; purpose?: string };
type Content = { brief: string; files: File[]; outline: OutlineSelection; sprint: boolean };
type Attachment = { name: string; data: string; direction?: string };
type Stored = Omit<Content, 'files'> & { id: string; version: number; attachments: Attachment[] };

export async function readDraft(id: string) {
  const { draft } = await api<{ draft: Stored }>(endpoint(id));
  if (draft.id !== id || !draft.version) throw Error('草稿版本不匹配，请重新打开。');
  const { version, brief, outline, sprint, attachments } = draft;
  const files = attachments.map(({ name, data, direction }) => {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    const file = new File([bytes], name);
    restoreDirection(file, direction);
    return file;
  });
  return { id, version, brief, files, outline, sprint };
}

// One writer per draft. New edits replace the waiting snapshot, never an in-flight write.
export class DraftQueue {
  private pending?: Content;
  private saving?: Promise<void>;
  constructor(readonly id: string, public version = 0, private files: File[] = []) {}

  save(snapshot: Content) {
    this.pending = snapshot;
    return this.saving ??= this.drain();
  }

  private async drain() {
    try {
      while (this.pending) {
        const snapshot = this.pending;
        this.pending = undefined;
        await this.write(snapshot);
      }
    } finally {
      this.saving = undefined;
    }
  }

  private async write({ brief, outline, sprint, files }: Content) {
    const issue = fileIssue(files);
    if (issue) throw Error(issue);
    const changed = files !== this.files && (this.version > 0 || files.length > 0);
    const attachments = changed ? await Promise.all(files.map(async file => ({
      ...await encodeFile(file), direction: originalDirection(file),
    }))) : undefined;
    const body = { version: this.version, brief, outline, sprint, attachments };
    const keepalive = !attachments && new Blob([JSON.stringify(body)]).size < 60_000;
    const result = await api<{ version: number }>(endpoint(this.id), body, undefined, keepalive);
    if (!(result.version > this.version)) throw Error('没有收到草稿保存确认。');
    this.version = result.version;
    this.files = files;
  }
}

type Editor = Content & { queue: DraftQueue };
type Pending = { doc: Editor; promise: Promise<void>; problem?: string };
function fresh(): Editor {
  return { queue: new DraftQueue(crypto.randomUUID()), brief: '', files: [], outline: defaultOutline, sprint: false };
}
const message = (e: unknown) => e instanceof Error ? e.message : '请检查本机服务后重试。';

export function useProposalDrafts(local: boolean, route: string, busy: boolean) {
  const [doc, setDoc] = useState(fresh);
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [rows, setRows] = useState<DraftInfo[]>([]);
  const [problem, setProblem] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [discarding, setDiscarding] = useState(false);
  const editor = route === '/new' || route === '/mode';
  const home = local && (!route || route === '/' || (route === '/mode' && !doc.brief.trim() && !doc.files.length));
  const [opening, setOpening] = useState<string>(() => local && editor ? history.state?.proposalDraft || '' : '');
  const { queue } = doc;
  const active = pending[queue.id];

  useEffect(() => {
    if (!home || busy || discarding) return;
    let live = true;
    api<{drafts: DraftInfo[]}>(path).then(({ drafts }) => {
      if (live) setRows(drafts);
    }).catch(e => { if (live) setProblem('草稿列表读取失败。' + message(e)); });
    return () => { live = false; };
  }, [home, pending, refresh, busy, discarding]);

  useEffect(() => {
    if (!opening) return;
    let live = true;
    const source = location.hash;
    readDraft(opening).then(saved => {
      if (!live || source !== location.hash) return;
      setDoc({...saved, queue: new DraftQueue(saved.id, saved.version, saved.files)});
      if (source !== '#/mode') location.hash = '/new';
    }).catch(e => {
      if (!live || source !== location.hash) return;
      setProblem('草稿打开失败。' + message(e));
      location.hash = '/';
    }).finally(() => { if (live) setOpening(''); });
    return () => { live = false; };
  }, [opening]);

  useEffect(() => {
    if (local && editor && !opening && (queue.version || active) && history.state?.proposalDraft !== queue.id) {
      history.replaceState({...history.state, proposalDraft: queue.id}, '');
    }
  }, [local, editor, opening, queue, active, route]);

  useEffect(() => {
    if (!Object.keys(pending).length) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);

  function edit(next: Editor) {
    setDoc(next);
    if (!local) return;
    const {id} = next.queue;
    const item: Pending = {doc: next, promise: next.queue.save(next)};
    setPending(all => ({...all, [id]: item}));
    function finish(problem?: string) {
      setPending(all => {
        if (all[id] !== item) return all;
        const updated = {...all};
        if (problem) updated[id] = {...item, problem};
        else delete updated[id];
        return updated;
      });
    }
    item.promise.then(() => finish(), e => finish(message(e)));
  }

  function copy() {
    setPending(all => {
      const updated = {...all};
      delete updated[queue.id];
      return updated;
    });
    edit({...doc, queue: new DraftQueue(crypto.randomUUID())});
  }

  function start(brief = '', files: File[] = [], outline = defaultOutline) {
    const next = {...fresh(), brief, files, outline};
    setOpening('');
    setProblem('');
    if (brief || files.length || outline.kind) edit(next);
    else setDoc(next);
    location.hash = '/new';
  }

  async function discard({id, version}: DraftInfo) {
    setProblem('');
    setDiscarding(true);
    try {
      await api(endpoint(id), {version, discard: true});
      setRows(rows => rows.filter(row => row.id !== id));
      setDoc(current => current.queue.id === id ? fresh() : current);
    } catch (e) {
      setProblem('未能清除草稿。' + message(e));
    } finally {
      setDiscarding(false);
    }
  }

  async function flush() {
    if (!local) return undefined;
    if (active) await active.promise;
    if (!queue.version) throw Error('草稿还未保存，请返回修改需求后重试。');
    return queue.version;
  }

  return {
    doc, edit, start, flush, opening,
    created() {
      setRows(rows => rows.filter(row => row.id !== queue.id));
      setDoc(current => current.queue === queue ? fresh() : current);
    },
    status: local ? {
      problem: active?.problem, saving: !!active, saved: !!queue.version,
      retry: () => edit(doc),
      copy,
    } : undefined,
    shelf: {
      rows: rows.filter(row => !pending[row.id]),
      waiting: Object.values(pending).map(({doc,problem})=>({
        id:doc.queue.id, title:doc.brief.trim().split('\n')[0] || doc.files[0]?.name || '未命名草稿', problem,
      })),
      busy: busy || !!opening || discarding, problem,
      retry() { setProblem(''); setRefresh(n=>n+1); },
      resume(id: string) {
        setProblem('');
        if (pending[id]) {
          setDoc(pending[id].doc);
          location.hash = '/new';
        } else setOpening(id);
      },
      discard,
    },
  };
}
export type DraftShelf = ReturnType<typeof useProposalDrafts>['shelf'];
export type DraftStatus = ReturnType<typeof useProposalDrafts>['status'];
