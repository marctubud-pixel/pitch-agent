// Local WorkBot / Eagle index only. Never open an Eagle original or fetch a source URL.
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
const unique = xs => [...new Set(xs.filter(Boolean))];
const text = value => typeof value === 'string' ? value.trim() : '';
const normalize = value => text(value).normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const stat = path => lstatSync(path, { throwIfNoEntry: false });
const stamp = s => [s.dev, s.ino, s.size, s.ctimeMs, s.mtimeMs].join('-');

function directoryPath(path) {
  const canonical = realpathSync.native(path);
  // macOS has system aliases for /tmp and /var. Reject user-controlled links at every level.
  const expected = process.platform === 'darwin' ? path.replace(/^\/(tmp|var)\//, '/private/$1/') : path;
  if (canonical !== expected || !stat(canonical)?.isDirectory()) throw new Error('图库目录不可用');
  return canonical;
}

function locate(directory) {
  let root = directoryPath(resolve(directory));
  if (!stat(join(root, 'references.sqlite3'))) root = directoryPath(join(root, 'data'));
  const path = join(root, 'references.sqlite3');
  const previews = directoryPath(join(root, 'previews'));
  const db = stat(path);
  if (!db?.isFile() || db.nlink !== 1) return null;
  // immutable never creates SQLite sidecars. Defer while changes may still live in a journal.
  for (const suffix of ['-wal', '-journal']) {
    const file = stat(path + suffix);
    if (file && (!file.isFile() || file.size)) return null;
  }
  // HFS+ can give two commits the same file timestamp. Include SQLite's
  // file change counter so a withdrawal is visible on the next request.
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    const counter = Buffer.alloc(4);
    if (!info.isFile() || info.nlink !== 1 || stamp(info) !== stamp(db) ||
        readSync(fd, counter, 0, 4, 24) !== 4) return null;
    return { path, previews, version: [stamp(db), counter.readUInt32BE(0), stamp(stat(previews))].join('/') };
  } finally {
    closeSync(fd);
  }
}

function readRows(path) {
  const url = pathToFileURL(path);
  url.search = 'mode=ro&immutable=1';
  const db = new DatabaseSync(url.href, { readOnly: true, allowExtension: false });
  try {
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY');
    return db.prepare(`SELECT id, sha, title, source_url, pool, tags, review
      FROM reference_feed WHERE preview = 1 AND pool IN ('featured', 'curated')`).all();
  } finally {
    db.close();
  }
}

// During indexing read just the WebP header. Reopen the same regular file on demand.
function preview(directory, id, expected) {
  let fd;
  try {
    const path = join(directory, id + '.webp');
    const info = stat(path);
    if (!info?.isFile() || info.nlink !== 1 || info.size < 24 || info.size > 8 * 1024 * 1024) return null;
    const version = stamp(info);
    if (expected && expected !== version) return null;
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    if (stamp(fstatSync(fd)) !== version) return null;
    const bytes = Buffer.alloc(expected ? info.size : 20);
    if (readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length ||
        bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.readUInt32LE(4) + 8 !== info.size ||
        !/^WEBPVP8[ LX]$/.test(bytes.toString('latin1', 8, 16)) ||
        bytes.readUInt32LE(16) > info.size - 20) return null;
    return expected ? bytes : version;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function sourceURL(value) {
  try {
    const u = new URL(value);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash || u.port ||
        !u.hostname.includes('.') || /(?:\.local|\.internal|\.localhost|\.\d+)$/i.test(u.hostname)) return '';
    return u.href;
  } catch { return ''; }
}

function clean(value, length = 240) {
  const str = text(value).replace(/\s+/g, ' ');
  if (/(?:https?|file):|(?:^|\s)\/[\w.-]|\/(?:Users|Volumes|home|private|tmp)\/|[A-Z]:\\|\b(?:Bearer|token|api[_-]?key|password)\b|[\w.-]+@[\w.-]+\./i.test(str)) return '';
  return str.slice(0, length);
}

function record(row) {
  if (!validId(row.id)) return null;
  let review, tags;
  try { review = JSON.parse(row.review); tags = JSON.parse(row.tags); } catch { return null; }
  // Eagle stars may promote an entry even when its review rejects it.
  if (review?.decision !== 'accept' || review.hard_reject || !tags || typeof tags !== 'object') return null;
  const labels = key => unique((Array.isArray(tags[key]) ? tags[key] : []).map(v => clean(v, 40)));
  const industries = labels('industry'), techniques = labels('technique');
  const all = ['industry', 'technique', 'scene', 'composition', 'tone', 'style', 'mood', 'subject'].flatMap(labels);
  const item = {
    id: row.id, title: clean(review.title_cn, 80) || clean(row.title, 80) || '未命名参考',
    industry: industries.join(' '), technique: techniques.join(' '), source: sourceURL(row.source_url),
    take: clean(review.borrowable_points), avoid: clean(review.forbidden_elements),
    tags: unique([...all, clean(review.visual_keywords)]).join(' '),
  };
  // Keep the broad category out of content evidence (e.g. a wine tagged 酒饮茶饮 is not tea).
  const evidence = [item.title, ...all.filter(t => !industries.includes(t)),
    clean(review.visual_keywords), clean(review.first_read)].map(normalize).join(' ');
  const searchable = [evidence, normalize(item.industry), normalize(item.take)].join(' ');
  const quality = (row.pool === 'featured' ? 1 : 0) + Math.min(5, Number(review.overall_score) || 0) / 5;
  return { item, industries, techniques, evidence, searchable, quality, sha: text(row.sha) || row.id,
    style: techniques[0] || labels('composition')[0] || '' };
}

async function buildIndex(location) {
  const rows = readRows(location.path).map(record).filter(Boolean)
    .sort((a, b) => b.quality - a.quality || a.item.id.localeCompare(b.item.id));
  const records = new Map(), hashes = new Set();
  for (let i = 0; i < rows.length; i++) {
    if (i % 64 === 0) await setImmediate();
    const row = rows[i];
    if (hashes.has(row.sha)) continue;
    row.version = preview(location.previews, row.item.id);
    if (!row.version) continue;
    records.set(row.item.id, row);
    hashes.add(row.sha);
  }
  const list = [...records.values()];
  const facets = key => unique(list.flatMap(row => row[key])).sort((a,b) => a.localeCompare(b, 'zh'));
  return { ...location, records, list, industries: facets('industries'), techniques: facets('techniques') };
}

// Product terms select a category. Adjacent categories share consumption or presentation contexts.
const families = [
  ['酒饮茶饮', '咖啡冲调', '食品零食', '餐饮连锁'],
  ['美妆护肤', '香水香氛', '个人护理', '医疗保健'],
  ['服饰鞋履', '汽车出行', '3C数码家电', '家居生活'],
  ['母婴宠物', '食品零食', '个人护理', '家居生活'],
  ['电影游戏', 'IP设计', '美术造诣', '金融文创', '电商平台'],
];
const products = {
  酒饮茶饮: '茶 茶饮 奶茶 抹茶 乌龙 龙井 饮料 气泡水 汽水 果汁 可乐 酒 啤酒 白酒 葡萄酒 威士忌 tea beer wine',
  咖啡冲调: '咖啡 拿铁 coffee', 食品零食: '食品 零食 月饼 饼干 蛋糕 巧克力 牛奶 酸奶 乳品 鸡蛋 坚果 糕点',
  餐饮连锁: '餐饮 火锅 汉堡 餐厅', 美妆护肤: '美妆 护肤 口红 精华液 面霜 彩妆 防晒',
  香水香氛: '香水 香氛 香薰 香调 perfume', 个人护理: '个护 洗发 沐浴 牙膏', 医疗保健: '医疗 保健 医药 维生素',
  服饰鞋履: '衣服 服饰 服装 球鞋 跑鞋 运动鞋 鞋履', 汽车出行: '汽车 新能源车 电动车 出行',
  '3C数码家电': '手机 电脑 耳机 数码 家电 空调 冰箱', 家居生活: '家具 家居 床垫 灯具',
  母婴宠物: '婴儿 母婴 宠物 猫粮 狗粮 尿裤', 电影游戏: '电影 游戏 电竞', IP设计: '吉祥物 ip形象',
  金融文创: '银行 金融 信用卡 保险 文创', 电商平台: '电商 外卖 购物节', 美术造诣: '画展 艺术展',
};
const themes = [
  '中秋 月饼 月亮 满月 圆月 月光 玉兔 团圆 月相 赏月',
  '新年 新春 春节 年货 除夕 生肖 舞狮 烟花', '端午 粽子 龙舟 粽叶', '七夕 情人节 浪漫 爱心',
  '清爽 轻盈 通透 冰爽 无糖 0糖 零糖 冰块 气泡 飞溅', '独处 一个人 单人 夜晚 窗边',
  '包装 礼盒 瓶标 盒型 烫金 开盒', '纸艺 剪纸 镂空 折纸 层叠', '极简 留白 克制 负空间',
  '微距 特写 纹理 材质', '影子 投影 光影 阴影 逆光', '透明 玻璃 折射 透光 水滴',
  '错位 超现实 隐喻 反差 拼贴', '手绘 插画 童趣 卡通', '东方 中式 水墨 书法 山水',
  '运动 动势 速度 腾空 悬浮', '年轻 青春 潮流 活力', '自然 森林 山脉 植物 原料',
].map(line => line.split(' '));
const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
// Resolve compact searches like a festival followed immediately by a product category.
const phrases = unique([...themes.flat(), ...Object.values(products).flatMap(labels => labels.split(' '))])
  .filter(term => term.length > 1).sort((a, b) => b.length - a.length);
const splitQuery = new RegExp('(' + phrases.join('|') + ')', 'gu');
const filler = new Set('参考 需要 希望 方向 创意 设计 风格 画面 视觉 主视觉 海报 新品 广告 表达 品牌 一个 一些 客户 产品 打造 围绕 可以 进行 重点 元素 使用 方案 帮我 结合 体现 感觉 效果'.split(' '));

function concepts(value) {
  const raw = text(value);
  const excerpt = raw.length <= 6000 ? raw : raw.slice(0, 4000) + '\n' + raw.slice(-2000);
  // Do not promote nouns in a negative brief clause as creative cues.
  const input = excerpt.replace(/(?:不要|不用|避免|排除|禁用|不希望|不想要|不使用|\bavoid\b|\bwithout\b)[^，,。；;！？!?\n]*/giu, ' ');
  const norm = normalize(input);
  const words = [...segmenter.segment(input)].filter(x => x.isWordLike).map(x => normalize(x.segment))
    .filter(x => x.length > 1 && !filler.has(x));
  const groups = themes.filter(group => group.some(term => norm.includes(term)));
  const direct = unique([...groups.flat().filter(term => norm.includes(term)), ...words]).slice(0, 24);
  return { norm, direct, related: unique(groups.flat()).filter(t => !direct.includes(t)) };
}

function subject(norm) {
  return Object.entries(products).map(([industry, labels]) => {
    const terms = labels.split(' ').filter(t => norm.includes(t));
    const explicit = norm.includes(normalize(industry)) ? 5 : 0;
    return { industry, terms, weight: terms.reduce((n, t) => n + norm.split(t).length - 1, explicit) };
  }).filter(s => s.weight).sort((a, b) => b.weight - a.weight)[0];
}

const hits = (row, terms) => terms.filter(term => row.evidence.includes(term)).slice(0, 3);

function candidates(index, { brief, seed, target, breadth = 'close', exclude }) {
  const excluded = new Set(Array.isArray(exclude) ? exclude : []);
  const context = concepts(brief), idea = concepts(seed);
  const { industry: primary, terms: product = [] } = subject(context.norm) || subject(idea.norm) || {};
  const related = new Set(families.filter(group => group.includes(primary)).flat());
  const words = context.direct.filter(t => !product.includes(t));
  const random = breadth === 'random';
  const lanes = new Map();
  for (const row of index.list) {
    if (excluded.has(row.item.id)) continue;
    const same = primary && row.industries.includes(primary);
    const nearby = row.industries.some(x => related.has(x));
    if (primary && (breadth === 'close' && !same || breadth === 'adjacent' && (same || !nearby) ||
        breadth === 'cross' && (!row.industries.length || nearby))) continue;
    const direct = random ? [] : hits(row, words), exact = random ? [] : hits(row, idea.direct);
    const linked = random ? [] : hits(row, idea.related), extended = random ? [] : hits(row, context.related);
    const matched = random ? [] : hits(row, product);
    const format = target === 'packaging' ? /包装/.test(row.item.tags) : target === 'kv' && /KV|主视觉/.test(row.item.tags);
    const rank = random ? Math.random() : row.quality + 6 * exact.length + 3 * direct.length +
      2 * linked.length + extended.length + (same ? 7 : 1) * matched.length + (format ? 4 : 0);
    const clue = exact[0] || matched[0] || direct[0] || linked[0] || extended[0];
    const branch = random ? '随机' : exact.length ? '创意' : matched.length ? '产品' :
      direct.length ? '简报' : clue ? '联想' : '手法';
    const reason = unique([branch, clue, row.item.industry, row.style]).join(' · ');
    if (!lanes.has(branch)) lanes.set(branch, []);
    lanes.get(branch).push({ row, rank, reason, onProduct: matched.length > 0 });
  }
  // Let a named product win over its broad category. Retain the category as a fallback for sparse indexes.
  const ranked = [...lanes.values()].map(list => list.sort((a, b) => b.rank - a.rank));
  const focused = ranked.map(list => list.filter(hit => hit.onProduct)).filter(list => list.length);
  const works = new Set(focused.flat().map(({ row }) => row.item.source || row.item.id));
  const selected = breadth === 'close' && works.size >= 12 ? focused : ranked;
  return selected.sort((a, b) => b[0].rank - a[0].rank);
}

function choose(lanes, breadth = 'close') {
  const items = [], works = new Set(), styles = new Map(), kinds = new Map();
  // Alternate routes, then relax diversity caps for small collections.
  for (const cap of [2, 4, 12]) {
    const queue = lanes.map(list => [...list].reverse());
    let added;
    do {
      added = false;
      for (const lane of queue) {
        while (lane.length) {
          const { row, reason } = lane.pop();
          const { item, style } = row;
          const work = item.source || item.id;
          const n = styles.get(style) || 0, m = kinds.get(item.industry) || 0;
          if (works.has(work) || n >= cap || (breadth !== 'close' && m >= cap)) continue;
          works.add(work);
          styles.set(style, n + 1);
          kinds.set(item.industry, m + 1);
          items.push({ ...item, reason });
          if (items.length === 12) return items;
          added = true;
          break;
        }
      }
    } while (added);
  }
  return items;
}

export function createBrainstormCatalog({ directory = process.env.NIGHTFLIGHT_BRAINSTORM_CATALOG ||
  join(homedir(), 'Documents', 'ChatGPT', 'ai搜图', 'data') } = {}) {
  let cache, version, closed = false;
  async function snapshot() {
    try {
      if (closed || !directory) return null;
      const location = locate(directory);
      if (!location) return null;
      if (version !== location.version) {
        version = location.version;
        cache = buildIndex(location);
      }
      const result = await cache;
      return !closed && locate(directory)?.version === location.version ? result : null;
    } catch {
      cache = version = undefined;
      return null;
    }
  }
  return {
    async search({ q, industry, technique, offset = 0, limit = 24 } = {}) {
      const index = await snapshot();
      if (!index) return { available: false, items: [], total: 0, industries: [], techniques: [] };
      const terms = unique(text(q).slice(0, 200).split(/[\s、，,]+/).map(normalize)).slice(0, 12);
      const filtered = index.list.filter(row => (!industry || row.industries.includes(industry)) &&
        (!technique || row.techniques.includes(technique)));
      const match = parts => filtered.filter(row => parts.every(term => row.searchable.includes(term)));
      let rows = match(terms);
      if (!rows.length && terms.length === 1) {
        const parts = terms[0].split(splitQuery).filter(Boolean);
        if (parts.length > 1 && parts.length <= 12) rows = match(parts);
      }
      const start = Math.max(0, Math.trunc(Number(offset)) || 0);
      const count = Math.max(1, Math.min(60, Math.trunc(Number(limit)) || 24));
      return { available: true, total: rows.length, items: rows.slice(start, start + count).map(r => ({ ...r.item })),
        industries: [...index.industries], techniques: [...index.techniques] };
    },
    async recommend(options = {}) {
      const index = await snapshot();
      return { available: !!index, items: index ? choose(candidates(index, options), options.breadth) : [] };
    },
    async read(id) {
      if (!validId(id)) return null;
      const index = await snapshot();
      const row = index?.records.get(id);
      if (!row) return null;
      const bytes = preview(index.previews, id, row.version);
      if (!bytes) {
        // A failed preview read can reveal a change the directory timestamp missed.
        if (version === index.version) cache = version = undefined;
        return null;
      }
      return { bytes, mime: 'image/webp', item: { ...row.item } };
    },
    close() { closed = true; cache = version = undefined; },
  };
}
