import { afterEach, expect, it, vi } from 'vitest';
import { DraftQueue, readDraft } from '../nightflight/src/useProposalDrafts';
import { withoutProposalImage } from '../nightflight/src/components/brainstormProposal';

const id = 'd043f327-dcb6-4895-bffa-82782134b3bb';
const outline = { kind: 'kv' as const, singleTouchpoint: false, include: [] };
afterEach(() => { vi.unstubAllGlobals(); });

it('需求连改后等待最新版本，保存时沿用附件，恢复脑暴原图与可移除说明', async () => {
  const direction = '「脑暴-A.png」脑暴采用方向　月光\n蓝色';
  const brief = 'KV\n\n' + direction + '\n\n其他';
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({draft:{
    id, version:3, brief, outline, sprint:false,
    attachments:[{name:'脑暴-A.png',data:'AP8=', direction}],
  }})).mockResolvedValueOnce(Response.json({version:4})).mockResolvedValueOnce(Response.json({version:5}));
  vi.stubGlobal('fetch',fetcher);
  const saved = await readDraft(id);
  expect([...new Uint8Array(await saved.files[0].arrayBuffer())]).toEqual([0,255]);
  expect(withoutProposalImage(brief,saved.files[0]).brief).toBe('KV\n\n其他');
  const queue = new DraftQueue(id,saved.version,saved.files);
  const first = queue.save({...saved,brief:'新海报'});
  await queue.save({...saved,brief:'新海报 KV',sprint:true});
  await first;
  expect(queue.version).toBe(5);
  expect(fetcher.mock.calls.slice(1).map(([,init])=>JSON.parse(init.body))).toEqual([
    {version:3,brief:'新海报',outline,sprint:false},
    {version:4,brief:'新海报 KV',outline,sprint:true},
  ]);
});

it('附件无效时拒绝保存，移除后可以继续写入原有草稿', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({version:2}));
  vi.stubGlobal('fetch',fetcher);
  const queue = new DraftQueue(id,1);
  const draft = {brief:'KV', outline, sprint:false};
  await expect(queue.save({...draft, files:[new File([], '空.txt')]})).rejects.toThrow('空文件');
  await queue.save({...draft, files:[]});
  expect(queue.version).toBe(2);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('另一窗口更新后保留原版本，拒绝无条件覆盖', async () => {
  const fetcher = vi.fn().mockImplementation(() => Promise.resolve(Response.json({error:'草稿已更新'}, {status:409})));
  vi.stubGlobal('fetch',fetcher);
  const queue = new DraftQueue(id,1);
  const draft = {brief:'KV', files:[], outline, sprint:true};
  await expect(queue.save(draft)).rejects.toThrow('草稿已更新');
  await expect(queue.save(draft)).rejects.toThrow('草稿已更新');
  expect(fetcher.mock.calls.map(([,init]) => JSON.parse(init.body).version)).toEqual([1,1]);
});
