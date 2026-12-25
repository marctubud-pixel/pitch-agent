import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrainstormCatalog } from './brainstorm-catalog.mjs';

const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
function fixture(t, rows) {
  const root = mkdtempSync(join(tmpdir(), 'nightflight-catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, 'data'), previews = join(directory, 'previews');
  mkdirSync(previews, { recursive: true });
  const filename = join(directory, 'references.sqlite3');
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE reference_feed(id TEXT PRIMARY KEY, sha TEXT, pool TEXT, title TEXT, tags TEXT,
    review TEXT, source_url TEXT, preview INTEGER)`);
  const add = db.prepare('INSERT INTO reference_feed VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const { id, sha = id, pool = 'curated', title = '一片新茶', industry = '酒饮茶饮', technique = '极简留白',
    source = '', review = {}, preview = 1, bytes = webp } of rows) {
    const tags = { industry: [industry], technique: [technique], scene: ['品牌营销物料'] };
    const info = { decision: 'accept', hard_reject: false, borrowable_points: '借对角线引导视线',
      forbidden_elements: '避开原商标', ...review };
    add.run(id, sha, pool, title, JSON.stringify(tags), JSON.stringify(info), source, preview);
    if (bytes && /^[a-z0-9_-]+$/i.test(id)) writeFileSync(join(previews, id + '.webp'), bytes);
  }
  db.close();
  const catalog = createBrainstormCatalog({ directory });
  t.after(() => catalog.close());
  return { root, directory, filename, previews, catalog };
}

test('read-only search preserves actual borrowing notes, metadata, pagination and distinct empty results', async t => {
  const { directory, filename, catalog } = fixture(t, [
    { id: 'a', pool: 'featured', source: 'https://example.org/case', review: { title_cn: '春茶上市', visual_keywords: '光影' } },
    { id: 'b', review: { first_read: '窗边的光影' } },
    { id: 'c', industry: '个人护理', technique: '自然柔光实拍' },
  ]);
  const original = readFileSync(filename);
  const first = await catalog.search({ industry: '酒饮茶饮', technique: '极简留白', q: '茶 光影', limit: 1 });
  assert.equal(first.available, true);
  assert.equal(first.total, 2);
  assert.equal(first.items.length, 1);
  assert.deepEqual(new Set(first.industries), new Set(['酒饮茶饮', '个人护理']));
  assert.equal(first.techniques.length, 2);
  assert.deepEqual(first.items[0], {
    id: 'a', title: '春茶上市', industry: '酒饮茶饮', technique: '极简留白', source: 'https://example.org/case',
    take: '借对角线引导视线', avoid: '避开原商标', tags: '酒饮茶饮 极简留白 品牌营销物料 光影',
  });
  const [next] = (await catalog.search({ q: '光影', offset: 1, limit: 1 })).items;
  assert.equal(next.id, 'b');
  const empty = await catalog.search({ q: "x' OR TRUE --" });
  assert.equal(empty.available, true);
  assert.equal(empty.total, 0);
  const result = await catalog.read('a');
  assert.deepEqual(result, { bytes: webp, mime: 'image/webp', item: first.items[0] });
  assert.deepEqual(readFileSync(filename), original);
  assert.deepEqual(readdirSync(directory).sort(), ['previews', 'references.sqlite3']);
});

test('unavailable library is distinguishable, environment override accepts project path, close clears access', async t => {
  const { root, directory } = fixture(t, [{ id: 'ok' }]);
  const missing = createBrainstormCatalog({ directory: join(directory, 'missing') });
  assert.equal((await missing.search()).available, false);
  assert.deepEqual(await missing.recommend(), { available: false, items: [] });
  assert.equal(await missing.read('missing'), null);
  missing.close();
  const before = process.env.NIGHTFLIGHT_BRAINSTORM_CATALOG;
  process.env.NIGHTFLIGHT_BRAINSTORM_CATALOG = root;
  const lib = createBrainstormCatalog();
  if (before === undefined) delete process.env.NIGHTFLIGHT_BRAINSTORM_CATALOG;
  else process.env.NIGHTFLIGHT_BRAINSTORM_CATALOG = before;
  assert.equal((await lib.search()).total, 1);
  lib.close();
  assert.equal(await lib.read('ok'), null);
  assert.equal((await lib.search()).available, false);
});

test('all entry points reject archive, moderation, hard failures, unsafe IDs, duplicates and bad previews', async t => {
  const { catalog } = fixture(t, [
    { id: 'ok', pool: 'featured' }, { id: 'archive', pool: 'archive' }, { id: 'reject', pool: 'rejected' },
    { id: 'dup', sha: 'ok' }, { id: 'hard', pool: 'featured', review: { hard_reject: true } },
    { id: 'soft', pool: 'featured', review: { decision: 'reject' } }, { id: 'no', preview: 0 },
    { id: 'missing', bytes: null }, { id: 'fake', bytes: Buffer.alloc(128) }, { id: '../ok' },
  ]);
  assert.deepEqual((await catalog.search()).items.map(x => x.id), ['ok']);
  assert.deepEqual((await catalog.recommend({ breadth: 'random' })).items.map(x => x.id), ['ok']);
  for (const id of ['../ok', 'ok.webp', 'reject', 'archive', 'dup', 'hard', 'soft', 'missing', 'no', 'fake', '%2e%2e', null]) {
    assert.equal(await catalog.read(id), null);
  }
});

test('after a preview becomes unreadable, the next search drops it from the results and total', async t => {
  const { previews, catalog } = fixture(t, [{ id: 'a' }, { id: 'b' }]);
  assert.equal((await catalog.search()).total, 2);
  // Overwrite in place so the directory timestamp can stay unchanged.
  writeFileSync(join(previews, 'a.webp'), Buffer.alloc(128));
  assert.equal(await catalog.read('a'), null);
  const next = await catalog.search();
  assert.equal(next.total, 1);
  assert.deepEqual(next.items.map(item => item.id), ['b']);
});

test('links are denied for previews and database, including a later swap and a linked ancestor', async t => {
  const { root, directory, filename, previews, catalog } = fixture(t, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  assert.ok(await catalog.read('a'));
  const other = join(root, 'other.webp');
  writeFileSync(other, webp);
  unlinkSync(join(previews, 'a.webp'));
  symlinkSync(other, join(previews, 'a.webp'));
  unlinkSync(join(previews, 'b.webp'));
  linkSync(other, join(previews, 'b.webp'));
  assert.equal(await catalog.read('a'), null);
  assert.equal(await catalog.read('b'), null);
  assert.equal((await catalog.search()).total, 1);
  symlinkSync(root, join(root, 'alias'));
  const alias = createBrainstormCatalog({ directory: join(root, 'alias', 'data') });
  assert.equal((await alias.search()).available, false);
  alias.close();
  const backup = join(root, 'elsewhere.sqlite3');
  writeFileSync(backup, readFileSync(filename));
  unlinkSync(filename);
  symlinkSync(backup, join(directory, 'references.sqlite3'));
  assert.equal((await catalog.search()).available, false);
});

test('unsafe origin and local metadata do not leave the catalog', async t => {
  const { catalog } = fixture(t, ['file:///tmp/a', 'https://example.org/case?token=sample',
    'https://name:pw@example.org/', 'http://127.0.0.1/', 'http://localhost:1234/'].map((source, n) => ({
    id: 'ref' + n, source, title: '/tmp/private-title', review: { borrowable_points: 'token=sample', forbidden_elements: 'file:///tmp/sample' },
  })));
  const { items } = await catalog.search();
  assert.equal(items.length, 5);
  assert.ok(items.every(x => !x.source && !x.take && !x.avoid));
  assert.doesNotMatch(JSON.stringify(items), /sample|private-title/);
});

test('brief, seed, category distance and exclusions constrain recommendations with real evidence', async t => {
  const { catalog } = fixture(t, [
    { id: 'a', title: '葡萄酒', pool: 'featured' }, { id: 'b', title: '茶的影子' },
    { id: 'c', title: '茶与花窗', review: { visual_keywords: '纸艺镂空' } },
    { id: 'd', title: '咖啡节', industry: '咖啡冲调' }, { id: 'e', title: '冰箱', industry: '3C数码家电' },
  ]);
  const find = async (breadth, exclude = []) => (await catalog.recommend({ brief: '茶饮新品', seed: '纸艺镂空', breadth, exclude })).items;
  const close = await find('close');
  assert.equal(close[0].id, 'c');
  assert.match(close[0].reason, /纸艺|镂空/);
  assert.deepEqual((await find('close', ['c'])).map(x => x.id), ['b', 'a']);
  assert.deepEqual((await find('adjacent')).map(x => x.id), ['d']);
  assert.deepEqual((await find('cross')).map(x => x.id), ['e']);
  assert.equal((await find('random', ['a', 'b', 'c', 'd', 'e'])).length, 0);
});

test('the shortlist alternates visual methods, suppresses same-source variants and never exceeds twelve', async t => {
  const { catalog } = fixture(t, Array.from({ length: 36 }, (_, i) => ({
    id: 'ref' + i, source: 'https://example.org/case/' + Math.floor(i / 2),
    technique: ['插画纹样结合', '影棚硬光实拍', '拼贴解构'][Math.floor(i / 2) % 3],
    industry: ['汽车出行', '香水香氛'][Math.floor(i / 2) % 2],
  })));
  for (const breadth of ['cross', 'random']) {
    const { items } = await catalog.recommend({ brief: '茶饮', breadth });
    assert.equal(items.length, 12);
    assert.equal(new Set(items.map(i => i.source)).size, 12);
    assert.equal(new Set(items.map(i => i.industry)).size, 2);
    assert.equal(new Set(items.map(i => i.technique)).size, 3);
  }
});

test('a later withdrawal invalidates cached results and read permissions', async t => {
  const { filename, catalog } = fixture(t, [{ id: 'ok' }]);
  assert.ok(await catalog.read('ok'));
  const db = new DatabaseSync(filename);
  db.exec("UPDATE reference_feed SET pool='rejected'");
  db.close();
  assert.equal(await catalog.read('ok'), null);
  assert.equal((await catalog.search()).total, 0);
});

test('compact searches and seed-only briefs use category terms and respect the output format', async t => {
  const { catalog } = fixture(t, [
    { id: 'tea', title: '中秋的茶' }, { id: 'wine', title: '白酒' },
    { id: 'a', title: '新咖啡', industry: '咖啡冲调', technique: '新品上市KV' },
    { id: 'b', title: '新咖啡', industry: '咖啡冲调', technique: '单品包装' },
  ]);
  assert.deepEqual((await catalog.search({ q: '中秋茶饮' })).items.map(i => i.id), ['tea']);
  assert.equal((await catalog.search({ q: '中秋茶饮不可匹配词' })).total, 0);
  const options = { seed: '咖啡，不要茶饮', breadth: 'close' };
  assert.deepEqual((await catalog.recommend({ ...options, target: 'packaging' })).items.map(i => i.id), ['b', 'a']);
  assert.deepEqual((await catalog.recommend({ ...options, target: 'kv' })).items.map(i => i.id), ['a', 'b']);
});

test('while a SQLite journal is pending the adapter does not use a stale moderation decision', async t => {
  const { filename, catalog } = fixture(t, [{ id: 'a' }]);
  assert.ok(await catalog.read('a'));
  writeFileSync(filename + '-wal', Buffer.alloc(64));
  assert.equal((await catalog.search()).available, false);
  assert.equal(await catalog.read('a'), null);
  unlinkSync(filename + '-wal');
  assert.ok(await catalog.read('a'));
});
