import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readInputs } from './codex-runner.mjs';
import { createBrainstormCatalog } from './brainstorm-catalog.mjs';
import { createBrainstormEngine, supportsPhotoScene } from './brainstorm-engine.mjs';

const base = '/api/brainstorm';
const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const origin = ({brief, seed, target}) => ({brief, seed, target});
const files = s => s.rounds.flatMap(r => r.images);
const done = s => files(s).filter(i => i.status === 'done');
const refView = item => ({ ...item, url: base + '/catalog/' + encodeURIComponent(item.id) });
const hasText = text => /[^\s\p{Cc}\p{Cf}]/u.test(text);
const briefRequired = '请先填写想法或简报，或上传含有正文的简报文件。';
const label = s => (s.seed || s.brief || s.uploads[0]?.name || s.refs[0]?.title || '未命名脑暴')
  .replace(/\s+/g, ' ').slice(0, 36);
function imageType(bytes) {
  if (!Buffer.isBuffer(bytes)) return;
  if (bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (bytes.subarray(0,3).toString('hex') === 'ffd8ff') return 'jpg';
  if (bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') return 'webp';
}
function serve(res, bytes) {
  res.writeHead(200, { 'Content-Type': mime[imageType(bytes)], 'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff', 'Cross-Origin-Resource-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; sandbox" });
  res.end(bytes);
}
function message(error) {
  const detail = String(error?.message || '');
  if (/请填写这个服务|请在菜单中保存|钥匙串|HTTP 40[13]/.test(detail))
    return '请打开「模型与 API」，检查当前应用的文字、视觉理解及生图设置与授权。';
  if (!detail || /\/|api[_ -]?key|bearer|sk-|token|[a-z0-9]{32}/i.test(detail))
    return '本次调用未完成，请检查本机模型设置、登录状态和网络后重试。';
  return detail.slice(0, 240);
}
function blocksFurtherRequests(error) {
  return /请填写这个服务|请在菜单中保存|钥匙串|HTTP (?:40[12349]|429|5\d\d)|限额|限流|超过配额|额度|超时|连接服务失败|网络连接|timed out|ENOTFOUND|ECONN|rate.limit|unauthorized|quota|Codex 调用失败|参考图读取失败/i
    .test([error?.code, error?.message].join(' '));
}
const fingerprint = bytes=>createHash('sha256').update(bytes).digest('hex');
function interrupt(round) {
  if (round.director) {
    const reviewing = round.images.length===10 && round.images.every(i=>i.status==='done');
    round.director.stage = 'stopped';
    if (reviewing) {
      round.status = 'done';
      round.director.error = '评审已中断，十张作品已保留，可单独重新评审。';
      return;
    }
  }
  round.status = 'stopped';
  round.error = '本轮已中断，已经完成的作品已保留。可手动重试剩余作品。';
  for (const image of round.images) {
    if (['pending','running'].includes(image.status)) image.status = 'stopped';
  }
}

// Brainstorming never advances the seven-stage pipeline. Only an explicit
// client handoff can turn selected images into a new project draft.
export function createBrainstorm({root, db, check, body, parseAttachments,
  catalog = createBrainstormCatalog(), engine = createBrainstormEngine()}) {
  const home = join(root, 'brainstorm');
  const jobs = new Map(), editing = new Set(), requests = new Set();
  let closed = false, generatingPhoto = false;
  db.exec('CREATE TABLE IF NOT EXISTS brainstorm_sessions(id TEXT PRIMARY KEY, title TEXT, updatedAt TEXT, state TEXT)');
  const put = db.prepare('INSERT OR REPLACE INTO brainstorm_sessions VALUES (?, ?, ?, ?)');
  const get = db.prepare('SELECT state FROM brainstorm_sessions WHERE id=?');
  const list = db.prepare('SELECT id,title,updatedAt FROM brainstorm_sessions ORDER BY updatedAt DESC, rowid DESC');
  function save(s) {
    check(!closed, '工作台正在关闭', 503);
    s.title = label(s);
    s.updatedAt = new Date().toISOString();
    put.run(s.id, s.title, s.updatedAt, JSON.stringify(s));
  }
  for (const row of db.prepare("SELECT state FROM brainstorm_sessions WHERE state LIKE '%\"status\":\"running\"%'").all()) {
    const s = JSON.parse(row.state);
    for (const round of s.rounds) if (round.status === 'running') interrupt(round);
    save(s);
  }

  function field(value, max = 500) {
    check(typeof value === 'string' && value.length <= max, '内容格式无效或超出 ' + max + ' 字');
    return value.trim();
  }
  function inputs(input) {
    const target = input.target ?? 'kv';
    check(['kv','packaging'].includes(target), '请选择 KV 或包装');
    return { brief: field(input.brief ?? '', 150000), seed: field(input.seed ?? '', 6000), target };
  }
  function ids(value, max) {
    check(Array.isArray(value) && value.length <= max && value.every(v => typeof v === 'string' && v.length <= 128)
      && new Set(value).size === value.length, '选择数量或编号无效');
    return value;
  }
  function asset(s, bytes) {
    const format = imageType(bytes);
    check(format, '图片格式无效，请使用 PNG、JPEG 或 WebP');
    const id = randomUUID();
    writeFileSync(join(home,s.id,id + '.' + format), bytes, {flag:'wx', mode:0o600});
    return {id, format, url:base + '/' + s.id + '/files/' + id};
  }
  const pathOf = (s, file) => join(home,s.id,(file.assetId ?? file.id) + '.' + file.format);
  async function temporary(fn) {
    mkdirSync(home, {recursive:true, mode:0o700});
    const dir = mkdtempSync(join(home,'.request-'));
    try { return await fn(dir); }
    finally { rmSync(dir, {recursive:true, force:true}); }
  }
  function documentText({name,text}) {
    // readInputs annotates Office parts and PDF pages for proposal review.
    // Require actual content before adding the filename to the editable brief.
    if (/\.(docx|pptx)$/i.test(name)) {
      text = text.replace(/^(?:word\/document\.xml|ppt\/slides\/slide\d+\.xml) ，图片对象 \d+\r?$/gm,'');
    } else if (/\.pdf$/i.test(name)) {
      text = text.replace(/^第\d+页 (?:此页未提取到文字(?=\r?$))?/gm,'');
    }
    check(hasText(text), '「'+name+'」未提取到可阅读的正文，请上传含有文字的简报或直接填写想法。');
    return name + '\n' + text.trim();
  }
  async function intake(input, signal) {
    const s = inputs(input);
    const uploads = parseAttachments(input.uploads ?? [], [], 'brainstorm');
    const docs = uploads.filter(f => !/\.(png|jpe?g|webp)$/i.test(f.name));
    const pictures = uploads.filter(f => !docs.includes(f));
    check(pictures.length <= 4, '最多可上传 4 张图片');
    for (const f of pictures) check(imageType(f.bytes), '图片格式无效，请使用 PNG、JPEG 或 WebP');
    if (docs.length) {
      const texts = await temporary(async dir => {
        const attachments = docs.map(({name,bytes}) => {
          check(!imageType(bytes), '图片请作为参考图上传。');
          writeFileSync(join(dir,name), bytes, {flag:'wx', mode:0o600});
          return { name };
        });
        try { return (await readInputs(dir, {attachments}, 'brief', signal)).texts; }
        catch (err) { check(false, message(err)); }
      });
      s.brief = field([s.brief,...texts.map(documentText)].filter(Boolean).join('\n\n'),150000);
    }
    signal.throwIfAborted();
    return {s,pictures};
  }
  async function create(input, signal) {
    const {s,pictures} = await intake(input,signal);
    Object.assign(s,{id:randomUUID(), refs:[], favorites:[], rounds:[]});
    mkdirSync(join(home,s.id), {recursive:true, mode:0o700});
    s.uploads = pictures.map(({name,bytes}) => ({name,...asset(s,bytes)}));
    save(s);
    return s;
  }
  async function references(s, items, signal) {
    check(Array.isArray(items), '参考图列表无效');
    ids(items.map(i => i?.id),8);
    const known = [...s.refs,...s.rounds.flatMap(r => r.refs)];
    const refs = [];
    for (const item of items) {
      let saved = known.find(r => r.id === item.id);
      if (!saved) {
        const entry = await catalog.read(item.id);
        signal.throwIfAborted();
        check(entry, '这张参考已不可用，请重新选择', 404);
        const {id:assetId,format,url} = asset(s,entry.bytes);
        saved = {...entry.item,assetId,format,url};
      }
      refs.push({...saved, take:field(item.take ?? saved.take,1000), avoid:field(item.avoid ?? saved.avoid,1000),
        locked:item.locked === true});
    }
    return refs;
  }
  async function photoScene(input,signal) {
    check(input.confirm===true,'请确认生成一张 AI 摄影底图');
    check(Object.keys(input).every(key=>['target','scene','form','description','confirm'].includes(key)),
      '摄影底图只接受场景、包装形态和补充说明，请勿提交原稿或完整简报');
    const {target,scene,form}=input;
    check(supportsPhotoScene(target,scene,form),'请选择与作品类型相符的摄影场景和包装形态');
    const description=field(input.description ?? '',240);
    // One scene at a time per workbench, even across tabs. Keep the lock
    // through cancellation until the provider actually finishes.
    check(!generatingPhoto,'已有摄影底图正在生成，请稍后再试',409);
    generatingPhoto=true;
    let bytes;
    try {
      bytes=await temporary(dir=>engine.photoScene({target,scene,...(form?{form}:{}),description,dir,signal}));
    } catch (error) {
      if (!signal.aborted) check(false,message(error),502);
    } finally {
      generatingPhoto=false;
    }
    check(!signal.aborted,'已取消生成摄影底图',499);
    const format=imageType(bytes);
    check(format && bytes.length<=24*1024*1024,'未得到可用的摄影底图',502);
    return {dataUrl:'data:'+mime[format]+';base64,'+bytes.toString('base64')};
  }
  async function recommend(input, signal) {
    const {s,pictures} = await intake(input,signal);
    check(hasText(s.brief),briefRequired);
    const current = input.sessionId && load(field(input.sessionId,100));
    const options = {...s, breadth:input.breadth ?? 'close', exclude:ids(input.exclude ?? [], 500)};
    check(['close','adjacent','cross','random'].includes(options.breadth), '请选择发散范围');
    const result = await catalog.recommend(options);
    check(result.available, '本机图库暂不可用，若正同步请稍后重试', 503);
    if (!result.items.length) return {available:true,items:[]};
    return temporary(async dir => {
      const uploads = current ? current.uploads.map(f => ({...f,path:pathOf(current,f)})) :
        pictures.map(({name,bytes}) => {
          const id = randomUUID(), path = join(dir,id + '.' + imageType(bytes));
          writeFileSync(path,bytes,{flag:'wx',mode:0o600});
          return {id,name,path};
        });
      const items = [];
      for (const item of result.items) {
        signal.throwIfAborted();
        const entry = await catalog.read(item.id);
        if (!entry) continue;
        const path = join(dir,randomUUID() + '.' + imageType(entry.bytes));
        writeFileSync(path,entry.bytes,{flag:'wx',mode:0o600});
        items.push({...item,path});
      }
      check(items.length >= 3, '可用参考不足三张，请减少排除项或改用手选', 409);
      let selection;
      try { selection = await engine.recommend({...options,uploads,items,dir,signal}); }
      catch (error) { check(false,message(error),502); }
      const found = [];
      for (const choice of selection) {
        const item = result.items.find(i => i.id === choice.id);
        if (!item || found.some(i => i.id === choice.id)) continue;
        found.push({...refView(item),take:field(choice.take ?? item.take,1000),avoid:field(choice.avoid ?? item.avoid,1000)});
      }
      return {available:true,items:found.slice(0,8)};
    });
  }

  // Snapshot the ten registered originals once. Never let a later file change
  // silently move a recommendation to another version of the artwork.
  function checkedOriginal(s,image) {
    const fd = openSync(pathOf(s,image),constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const file = fstatSync(fd);
      check(file.isFile() && file.size>0 && file.size<=32*1024*1024,'评审需要每张不超过 32 MB 的原图。');
      const data = readFileSync(fd);
      check(fingerprint(data)===image.sha256,'作品原图已改变，无法按原稿评审。');
      return data;
    } finally { closeSync(fd); }
  }
  async function assess(s,round,signal) {
    const director = round.director;
    director.stage = 'reviewing';
    save(s);
    try {
      const review = await temporary(async dir => {
        const images = round.images.map(image => {
          const path = join(dir,randomUUID()+'.'+image.format);
          writeFileSync(path,checkedOriginal(s,image),{flag:'wx',mode:0o600});
          return {id:image.id,sha256:image.sha256,path};
        });
        const result = await engine.review({...origin(round),roundNumber:round.number,
          reviewVersion:director.version ?? '2.3',images,signal,dir});
        signal.throwIfAborted();
        for (const image of round.images) checkedOriginal(s,image);
        return {...result,originals:images.map(({id,sha256})=>({id,sha256})),reviewedAt:new Date().toISOString()};
      });
      signal.throwIfAborted();
      director.review = review;
      director.stage = 'ready';
    } catch (error) {
      signal.throwIfAborted();
      director.error = '评审未完成，十张作品已保留。'+message(error);
      director.stage = 'failed';
    }
    round.status = 'done';
  }

  function schedule(s, round) {
    const controller = new AbortController();
    const { signal } = controller;
    jobs.set(s.id, {s,round,controller});
    // The HTTP response includes the immutable input snapshot before any model work.
    setImmediate(async () => {
      if (signal.aborted) return;
      try {
        // Retry review against the original round, without reconstructing
        // parent/reference inputs or running planning and drawing again.
        if (round.director?.stage==='reviewing') return await assess(s,round,signal);
        const local = file => ({...file, path:pathOf(s,file)});
        const prior = done(s);
        const parents = round.parentIds.map(id => local(prior.find(image => image.id === id)));
        const refs = round.refs.map(local);
        const common = {...origin(round), mode:round.mode, roundNumber:round.number,
          uploads:s.uploads.map(local), signal};
        if (!round.images.length) {
          const {concepts,plan} = await temporary(async dir => {
            const input = {...common,dir,parents,refs};
            return round.director ? engine.direct(input) : {concepts:await engine.plan(input)};
          });
          signal.throwIfAborted();
          check(Array.isArray(concepts) && concepts.length === 10, '需要完整的 10 个方向，请重试');
          const images = concepts.map(concept => ({...concept, id:randomUUID(), status:'pending'}));
          if (round.director) {
            const shortlist = plan.shortlist.map((item,i)=>({...item,id:images[i].id}));
            round.director.plan = {...plan,shortlist};
            round.director.stage = 'drawing';
          }
          round.images = images;
          save(s);
        }
        const seen = new Map();
        for (const [i,priorImage] of round.images.entries()) {
          if (priorImage.status==='done') seen.set(priorImage.sha256 || fingerprint(readFileSync(pathOf(s,priorImage))),i+1);
        }
        // Serial drawing keeps the local model bridge cancellable and bounds spend on failure.
        for (const image of round.images) {
          signal.throwIfAborted();
          if (image.status !== 'pending') continue;
          image.status = 'running';
          save(s);
          try {
            const bytes = await temporary(dir => engine.draw({...common, dir, concept:image,
              parents:parents.filter(p => image.parentIds.includes(p.id)),
              refs:refs.filter(r => image.refIds.includes(r.id))}));
            signal.throwIfAborted();
            check(imageType(bytes),'未得到可用的图片');
            const sha256=fingerprint(bytes);
            check(!seen.has(sha256),'与本轮第 '+seen.get(sha256)+' 张原图完全重复，请单独重试。');
            const file = asset(s,bytes);
            seen.set(sha256,round.images.indexOf(image)+1);
            Object.assign(image, {status:'done', sha256, assetId:file.id, format:file.format, url:file.url});
          } catch (error) {
            signal.throwIfAborted();
            image.status = 'failed';
            image.error = message(error);
            if (blocksFurtherRequests(error)) {
              interrupt(round);
              round.error = image.error + ' 已暂停后续出图。';
              return;
            }
          }
          save(s);
        }
        const count = round.images.filter(i => i.status === 'done').length;
        if (round.director) {
          if (count===10) return await assess(s,round,signal);
          round.director.stage = 'failed';
        }
        round.status = count === 10 ? 'done' : count ? 'partial' : 'failed';
        if (count < 10) round.error = round.images.find(i => i.error)?.error || '部分作品未完成';
      } catch (error) {
        if (signal.aborted) return;
        interrupt(round);
        round.status = 'failed';
        if (round.director) round.director.stage = 'failed';
        round.error = message(error);
      } finally {
        if (!signal.aborted) {
          jobs.delete(s.id);
          save(s);
        }
      }
    });
  }
  function stop({s,round,controller}) {
    controller.abort();
    jobs.delete(s.id);
    interrupt(round);
    save(s);
  }
  function load(id) {
    const current = jobs.get(id);
    if (current) return current.s;
    const row = get.get(id);
    check(row, '脑暴记录不存在',404);
    return JSON.parse(row.state);
  }
  async function change(s, input, signal) {
    const job = jobs.get(s.id);
    if (input.action === 'stop') {
      check(job, '当前没有运行中的脑暴',409);
      stop(job);
      return;
    }
    if (input.action === 'favorite') {
      check(typeof input.selected === 'boolean' && done(s).some(i => i.id === input.id), '请选择已完成的作品');
      const selected = new Set(s.favorites);
      if (input.selected) selected.add(input.id);
      else selected.delete(input.id);
      s.favorites = [...selected];
      save(s);
      return;
    }
    check(!job, '请等待本轮结束或先停止本轮',409);
    if (input.action === 'review') {
      const r = s.rounds.find(r => r.id === input.roundId);
      check(r?.status==='done' && ['stopped','failed'].includes(r.director?.stage) &&
        !r.director.review && r.images.length===10 && r.images.every(i=>i.status==='done'),
        '只可重新评审已出齐十张且评审未完成的总监轮次。',409);
      r.status = 'running';
      r.director.stage = 'reviewing';
      delete r.director.error;
      save(s);
      schedule(s,r);
      return;
    }
    if (input.action === 'retry') {
      const r = s.rounds.find(r => r.id === input.roundId);
      check(r && ['failed','partial','stopped'].includes(r.status), '本轮无需重试',409);
      const todo = r.images.filter(i => (!input.id || i.id === input.id) && ['failed','stopped'].includes(i.status));
      check(todo.length || (!input.id && !r.images.length), '没有可重试的作品',409);
      for (const image of todo) {
        image.status = 'pending';
        delete image.error;
      }
      r.status = 'running';
      if (r.director) r.director.stage = r.images.length ? 'drawing' : 'planning';
      delete r.error;
      save(s);
      schedule(s,r);
      return;
    }
    check(['save','start'].includes(input.action), '未知脑暴操作');
    check(input.director===undefined || (input.action==='start' && typeof input.director==='boolean'),
      '请在本轮开始时确认是否启用创意总监。');
    const draft = inputs({...origin(s), ...input});
    if (input.action === 'start' && !s.rounds.length) check(hasText(draft.brief),briefRequired);
    const refs = await references(s,input.refs ?? s.refs,signal);
    signal.throwIfAborted();
    if (input.action === 'save') {
      Object.assign(s, draft, {refs});
      save(s);
      return;
    }
    const {mode} = input;
    check(['free','extend','mix','deepen'].includes(mode), '请选择发散方式');
    // Never infer parents from favorites or prior rounds. Even a stale client
    // sending selections with a free request must not leak those into the prompt.
    const parentIds = mode === 'free' ? [] : ids(input.parentIds,10);
    const available = new Set(done(s).map(i => i.id));
    check(parentIds.every(id => available.has(id)), '母图必须来自当前脑暴已完成的作品');
    check(mode === 'free' || (mode === 'deepen' ? parentIds.length === 1 : parentIds.length >= (mode === 'mix' ? 2 : 1)),
      '延伸至少选一张，融合至少两张，深化只选一张');
    check(draft.brief || draft.seed || refs.length || s.uploads.length || parentIds.length, '请先输入创意起点或选择参考图');
    const round = {id:randomUUID(), number:s.rounds.length + 1, ...draft, refs, mode, parentIds,
      status:'running', images:[]};
    if (input.director===true) round.director = {version:input.directorVersion ?? '2.3',stage:'planning'};
    s.rounds.push(round);
    Object.assign(s, draft, { refs:refs.filter(item => item.locked) });
    save(s);
    schedule(s,round);
  }
  async function handle({req,res,parts,send}) {
    const [, , id, operation, fileId] = parts;
    const read = req.method === 'GET';
    check(read || req.method === 'POST', '不支持该操作',405);
    const controller = new AbortController();
    const abort = () => controller.abort();
    requests.add(controller);
    res.once('close',abort);
    try {
      const input = read ? null : await body(req);
      controller.signal.throwIfAborted();
      check(input?.directorVersion===undefined || (id && !operation && input.action==='start' &&
        input.director===true && ['2.3','2.4','2.5'].includes(input.directorVersion)),
        '仅在本轮开始并启用创意总监时可选择评审版本 2.3、2.4 或 2.5。');
      if (!id) {
        if (read) return send(200,{sessions:list.all()});
        return send(201,{session:await create(input,controller.signal)});
      }
      if (id === 'photo-scene' && !operation) {
        check(!read,'请提交摄影场景',405);
        return send(200,await photoScene(input,controller.signal));
      }
      if (id === 'brief' && !operation) {
        check(!read, '请提交简报文件', 405);
        check(Array.isArray(input.uploads) && input.uploads.length && input.uploads.every(f =>
          typeof f?.name === 'string' && /\.(txt|md|pdf|docx|pptx)$/i.test(f.name)),
          '请选择 TXT、MD、PDF、DOCX 或 PPTX 简报文件。');
        const {s} = await intake({uploads:input.uploads},controller.signal);
        return send(200,{brief:s.brief});
      }
      if (id === 'catalog' && read) {
        if (!operation) {
          const query = new URL(req.url,'http://localhost').searchParams;
          const result = await catalog.search(Object.fromEntries(query));
          return send(200,{...result,items:result.items.map(refView)});
        }
        const entry = parts.length === 4 && await catalog.read(operation);
        check(entry,'参考图不存在',404);
        return serve(res,entry.bytes);
      }
      if (id === 'recommend' && !read && !operation)
        return send(200,await recommend(input,controller.signal));
      const s = load(id);
      if (operation) {
        check(read && operation === 'files' && parts.length === 5, '文件不存在',404);
        const file = [...s.uploads,...done(s),...s.refs,...s.rounds.flatMap(r => r.refs)]
          .find(f => (f.assetId ?? f.id) === fileId);
        check(file,'文件不存在',404);
        if (file.status==='done' && file.sha256 && s.rounds.some(r=>r.director && r.images.includes(file))) {
          let bytes;
          try { bytes=checkedOriginal(s,file); }
          catch { check(false,'无法验证本轮原图，请检查原件是否缺失或已变更。',409); }
          return serve(res,bytes);
        }
        return serve(res,readFileSync(pathOf(s,file)));
      }
      if (!read) {
        check(!editing.has(id),'上一次保存还未完成，请稍后再试',409);
        editing.add(id);
        try { await change(s,input,controller.signal); }
        finally { editing.delete(id); }
      }
      return send(200,{session:s});
    } finally {
      requests.delete(controller);
      res.off('close',abort);
    }
  }
  return {
    handle,
    close() {
      for (const controller of requests) controller.abort();
      for (const job of jobs.values()) stop(job);
      closed = true;
      catalog.close();
    },
  };
}
