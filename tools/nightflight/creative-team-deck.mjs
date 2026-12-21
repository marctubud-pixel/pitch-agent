import {slotsOf} from './whole-book.mjs';
import {breaksFor} from './finish-edits.mjs';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open, unlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { chromiumPath } from './runtime-dependencies.mjs';

const requireApp = createRequire(new URL('../../apps/workbench-preview/package.json', import.meta.url));
const width = 1280, height = 720, dpi = 96;
const bodyFace = 'PingFang SC';

// The native frames, the verbal brief and the technical check use the same sizes.
export const extensionFrames = Object.freeze([
  {name:'竖屏',x:548,y:95,unit:32,aspect:[9,16]},
  {name:'图文',x:875,y:158,unit:84,aspect:[4,5]},
].map(({name,x,y,unit,aspect:[a,b]})=>Object.freeze({
  name,x,y,w:a*unit,h:b*unit,ratio:a+'∶'+b,title:a+' ∶ '+b+'    /    '+name,
})));
export const extensionGuide=extensionFrames.map(f=>f.name+'版为'+f.ratio).join('，')+'。整幅海报等比居中，外侧留白，不加字。标题、正文和讲稿都按实际比例描述。';

// Only unambiguous descriptions of the output frame may be normalized.
// Product shapes, market figures, gallery labels and other pages are outside this operation.
export function extensionCopy(page) {
  const result={...page};
  const target=extensionFrames[1].ratio;
  for (const field of ['title','body','notes']) {
    if(typeof page[field]!=='string')continue;
    const text=page[field]
      .replace(/(?:正?方形|正?方版)(?=图文)/gu,target)
      .replace(/(图文(?:版|画幅|版式)?(?:采用|使用|为|做成|按|是|比例为|用))(?:(?:一比一|1\s*[∶:：比]\s*1)(?!\d)|正?方形(?=画幅|版式|尺寸|比例|[，。、；]|$))/gu,(_,prefix)=>prefix+target);
    result[field]=text;
  }
  return result;
}

export function checkExtension(page) {
  const corrected=extensionCopy(page);
  for (const field of ['title','body','notes']) {
    const text=page[field]||'';
    if (text!==corrected[field] || /正?方形版|(?:正?方形|一比一|1\s*[:：∶比]\s*1)(?:画幅|版式|尺寸)/u.test(text))
      throw Error('第17页尺寸说明有误。'+extensionGuide);
    for(const [,name,w,h] of text.matchAll(/(竖屏|图文)(?:版|画幅|版式)?(?:采用|使用|为|做成|按|是|比例为|用)?\s*(\d+)\s*[∶:：比]\s*(\d+)/gu)){
      const frame=extensionFrames.find(f=>f.name===name);
      if(!Number(w)||!Number(h)||Number(w)*frame.h!==Number(h)*frame.w)throw Error('第17页画幅不符。'+extensionGuide);
    }
  }
}

async function readArt(path, signal) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || !stat.size || stat.size > 32 * 1024 * 1024) throw Error('提案图片尺寸无效');
    const bytes = await file.readFile({ signal });
    const png = bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
    if (!png && !bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) throw Error('提案图片须为 PNG 或 JPEG');
    return 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + bytes.toString('base64');
  } finally {
    await file.close();
  }
}

// Runs in an offline browser. Pixel reads are used only for palette and geometry.
// Both outputs reference the untouched original files.
async function inspectArt({ art, rect }) {
  art=art??window.inputArt;
  const loaded = {};
  const dims = {};
  for (const [key, src] of Object.entries(art)) {
    const image = new Image();
    image.src = src;
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight;
    if (w*h > 24000000) throw Error('提案图片像素过大');
    dims[key] = { w, h };
    loaded[key] = image;
  }
  window.teamImages = loaded;
  function readPixels(key, limit) {
    const {w,h} = dims[key];
    const scale = Math.min(1, limit / Math.max(w,h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w*scale));
    canvas.height = Math.max(1, Math.round(h*scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(loaded[key], 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
  // Find a contiguous, front-facing white display, not an arbitrary bright patch.
  function findPanel() {
    if (!loaded.background) return null;
    const {w,h} = dims.background;
    if (rect) {
      if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite)) throw Error('灯箱定位参数无效');
      const [x,y,rw,rh] = rect;
      if (x<0 || y<0 || rw<=0 || rh<=0 || x+rw>w || y+rh>h || Math.abs(rw/rh-2/3)>.05)
        throw Error('请核对灯箱位置与竖版海报比例');
      return rect;
    }
    const {data, width:W, height:H} = readPixels('background', 1024);
    const heights = new Uint32Array(W+1);
    let bestArea = W*H*.04, best = null;
    for (let y=0; y<H; y++) {
      const stack = [];
      for (let x=0; x<=W; x++) {
        const i = 4*(y*W+x);
        const low = Math.min(data[i],data[i+1],data[i+2]);
        const high = Math.max(data[i],data[i+1],data[i+2]);
        heights[x] = x<W && low>=190 && high-low<=32 && data[i+3]>244 ? heights[x]+1 : 0;
        let start = x;
        while (stack.length && stack.at(-1).height > heights[x]) {
          const r = stack.pop();
          start = r.start;
          const rw = x-start, rh = r.height, top = y-rh+1;
          if (rw*rh>bestArea && start>1 && x<W-1 && top>1 && y<H-2 && rh>H*.43 && Math.abs(rw/rh - 2/3)<.134) {
            best = [start*w/W, top*h/H, rw*w/W, rh*h/H];
            bestArea = rw*rh;
          }
        }
        if (heights[x] && stack.at(-1)?.height!==heights[x]) stack.push({ start, height:heights[x] });
      }
    }
    return best;
  }
  const {data} = readPixels('poster', 104);
  const tones = new Map();
  for (let i=0; i<data.length; i+=4) {
    if (data[i+3]<210) continue;
    const rgb = [data[i],data[i+1],data[i+2]];
    const chroma = Math.max(...rgb)-Math.min(...rgb);
    if (chroma<25) continue;
    const id = rgb.map(v=>v>>5).join('');
    const tone = tones.get(id) || { sum:[0,0,0], weight:0, count:0 };
    rgb.forEach((v,j)=>tone.sum[j]+=v);
    tone.count++;
    tone.weight += chroma;
    tones.set(id,tone);
  }
  const selected = [...tones.values()].sort((a,b)=>b.weight-a.weight)[0];
  const base = selected ? selected.sum.map(v=>v/selected.count) : [47,59,76];
  const tint = (a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const hex = c=>c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
  const paper = tint(base,[255,254,251],.952);
  const dark = tint(base,[9,16,22],.83);
  const accent = base.map(v=>v*113/Math.max(...base));
  const bright = tint(base,[255,255,255],.57);
  return { dims, panel:findPanel(), palette: { dark:hex(dark), paper:hex(paper), accent:hex(accent), bright:hex(bright) } };
}

// Each text line is positioned once, using real glyph widths. PowerPoint does
// not wrap it again, so the preview has the same line breaks as the PPTX.
function compose({ rows, brand, product, family, dims, palette, panel, focus, key, refined, framing, extensionFrames, direction, fullViews, textViews, slots, plan }) {
  const { paper, dark, accent, bright } = palette;
  const ctx = document.createElement('canvas').getContext('2d');
  const segmenter = new Intl.Segmenter('zh-CN', { granularity:'word' });
  function lines(text, size, bold, width) {
    ctx.font = (bold?'700 ':'400 ') + size + 'px "' + (bold?family:'PingFang SC') + '", "Microsoft YaHei", sans-serif';
    if (ctx.measureText(text).width<=width*.945) return [text];
    const words = Array.from(segmenter.segment(text), x=>x.segment)
      .flatMap(s=>ctx.measureText(s).width>width*.945 ? [...s] : [s]);
    // Prefer a natural pause, then balanced line lengths. Avoid dangling punctuation.
    const cost = [0], previous = [];
    for (let end=1; end<=words.length; end++) {
      cost[end] = Infinity;
      let line = '';
      for (let start=end-1; start>=0; start--) {
        line = words[start]+line;
        const ratio = ctx.measureText(line).width / (width*.945);
        if (ratio>1) break;
        const broken = /^[，、。；：！？」』）”！？,.!?:]/u.test(line) || /[「『（“]$/u.test(line);
        const penalty = broken ? 10 : (bold && /[的、把在让与从将靠到很先最还更就给一]$/u.test(line) ? .6 : 0);
        const natural = /[。，！？、,.!?]$/u.test(line) ? (bold ? .67 : .22) : 0;
        const awkward = /^[的了着过吗呢吧]/u.test(line) || /[把向从与和及在对将于]/u.test(line.slice(-1));
        const score = cost[start] + 1 + (1-ratio)**2 + penalty - natural +
          (rows.length===20 ? (awkward ? .46:0)+(start && line.length<=2 ? .55:0) : 0);
        if (score<cost[end]) { cost[end]=score; previous[end]=start; }
      }
    }
    const out=[];
    for (let end=words.length;end>0;end=previous[end]) {
      if (previous[end]===undefined) throw Error('单个字符超出排版宽度');
      out.unshift(words.slice(previous[end],end).join(''));
    }
    return out;
  }
  function fit(text, w, maxSize, minSize, maxRows, bold) {
    // Optional line breaks are applied only to the matching slide and field.
    // Keep the normal font when possible. Never force overflow or tiny text.
    const active=direction?.design?rows[slots[pages.length-1]-1]:null;
    const field=bold?'title':'body';
    const desired=active?.[field]===text&&active.typeset?.[field];
    if(desired&&desired.length<=maxRows){
      const normal=lines(text,maxSize,bold,w);
      if(desired.length<=normal.length+1){
        // A narrow body column may need an extra point of reduction to
        // honour a whole word. Keep the existing hard floor and leading.
        const minimum=Math.max(minSize,Math.round(maxSize*(bold ? .90 : .86)));
        for(let size=maxSize;size>=minimum;size--){
          if(!desired.every(x=>lines(x,size,bold,w).length===1))continue;
          const pitch=Math.round(size*(bold?1.32:1.56));
          if(desired.length*pitch>Math.max(normal.length*pitch,bold?230:210))continue;
          // Separate complete sentences only when an editor explicitly requested wraps.
          const paragraph=bold?0:Math.round(size*.28);
          const gaps=desired.map((_,i)=>i&&/[。？！]$/u.test(desired[i-1])?paragraph:0);
          const height=desired.length*pitch+gaps.reduce((a,b)=>a+b,0);
          if(height>Math.max(normal.length*pitch,bold?230:210))continue;
          return {words:desired,pitch,size,bold,w,h:height,gaps};
        }
      }
    }
    if (bold && maxRows>1 && lines(text,Math.max(minSize,Math.round(maxSize*.74)),true,w).length===1) maxRows=1;
    for (let size=maxSize; size>=minSize; size--) {
      const words=lines(text,size,bold,w);
      if (words.length<=maxRows) {
        const pitch=Math.round(size*(bold?1.32:1.56));
        return {words, pitch, size, bold, w, h:words.length*pitch};
      }
    }
    throw Error('逐页稿超出版面容量，请精简「'+text.slice(0,12)+'」');
  }
  const pages=[];
  let page;
  function begin(bg) {
    page = { bg, objects:[] };
    pages.push(page);
  }
  function addText(block,x,y,color,align='left') {
    let top=y;
    block.words.forEach((text,i)=>{
      top+=block.gaps?.[i]??0;
      page.objects.push({text,x,y:top,w:block.w,h:block.pitch,size:block.size,bold:block.bold,color,align});
      top+=block.pitch;
    });
  }
  function addPhoto(key, x, y, w, h, mode='fit', fx=.5, fy=.5) {
    const d = dims[key];
    const scale = (mode==='fit'?Math.min:Math.max)(w/d.w,h/d.h);
    const sw = d.w*scale, sh = d.h*scale;
    if (mode==='fit') {
      page.objects.push({ key,x:x+(w-sw)/2,y:y+(h-sh)/2,w:sw,h:sh });
    } else {
      const left = Math.max(0,Math.min(sw-w,sw*fx-w/2));
      const top = Math.max(0,Math.min(sh-h,sh*fy-h/2));
      page.objects.push({key, x,y,w,h, crop:{sw,sh,left,top}});
    }
  }
  function copy(index,x,center,w,size,fg,ink,align='left',maxLines=2) {
    const {title,body} = rows[index];
    const header = fit(title,w,size,rows.length===20 ? 28:41,maxLines,true);
    const detail = body ? fit(body,w,w>700 ? 29:25,23,w<400?6:4,false) : null;
    const gap = w>700 ? 49 : 39;
    const y = Math.round(center-(header.h+(detail?gap+detail.h:0))/2);
    addText(header,x,y,fg,align);
    if (detail) addText(detail,x,y+header.h+gap,ink,align);
  }
  const identity = product.includes(brand) ? product : brand+'　'+product;

  const label = (w,bold,size=22) => {
    const short = [...identity].length * 18 <= w*1.7;
    return fit(identity,w,short?size:18,17,short?3:8,bold);
  };

  if(direction?.design) {
    const {paper:sheet,ink,accent:tone,layout,scale,margin:m,ratio,rhythm,darkOnAccent}=direction.design;
    const style=direction.photo, landscape=style==='place', leftCover=['portrait','left'].includes(layout);
    const shade=bg=>bg===sheet?ink:bg===tone&&darkOnAccent?ink:sheet;
    const chapter=['主视觉提案','传播任务','产品与服务','市场观察','公开资料','同类观察','消费者洞察','传播策略','创意起点','主题文案','画面构思','主视觉','关键细节','使用情境','使用方法','投放示意','画幅延展','现场体验','验证方法','行动建议'];
    const width=1280-2*m;
    function line(s,x,y,w,size,bg,align='left'){
      addText(fit(s,w,size,12,2,false),x,y,shade(bg),align);
    }
    function caption(n,x,w,bg,y=m){
      const counter=String(slots.indexOf(n)+1).padStart(2,'0');
      if(n===1) addText(label(w,true,21),x,y,shade(bg));
      else {
        line(chapter[n-1],x,y,w-61,17,bg);
        line(counter,x+w-55,y,55,17,bg,'right');
      }
    }
    function titleText(n,x,y,w,h,cap,bg,align='left'){
      const s=rows[n-1], color=shade(bg);
      const prose=fit(s.body,w,w>840?29:25,19,w<445?6:4,false);
      const gap=Math.min(36,Math.round(h*.085));
      let head;
      for(let size=cap;size>=26;size-=2){
        head=fit(s.title,w,size,24,4,true);
        if(head.h+prose.h+gap<=h)break;
      }
      const remaining=h-head.h-prose.h-gap;
      if(remaining<0)throw Error('标题正文超出版心 '+n);
      const top=y+Math.round(remaining/2);
      addText(head,x,top,color,align);
      addText(prose,x,top+head.h+gap,color,align);
    }
    function signed(n,x,w,bg){
      const source=rows[n-1].source;
      if(source)line(source,x,606,w,16,bg);
      if(n===1)line(chapter[0],x,616,w,17,bg);
      if(n===18)line('活动设想',x,616,w,17,bg);
    }
    function textPage(n,kind,bg){
      begin(bg);
      caption(n,m,width,bg);
      if(kind==='offset'){
        const s=rows[n-1],fg=shade(bg),w=Math.floor(width*.61);
        const head=fit(s.title,width,scale,31,2,true);
        addText(head,m,Math.round(271-head.h/2),fg);
        addText(fit(s.body,w,26,20,3,false),1280-m-w,427,fg);
      }else{
        const centered=kind==='reading';
        const max=n===10?Math.min(119,scale+16):n===19?scale-6:scale;
        titleText(n,m,146,width,412,max,bg,centered?'center':'left');
      }
      signed(n,m,width,bg);
    }
    function photoPage(n,pic,kind,bg){
      begin(bg);
      const bleed=kind!=='inset'&&kind!=='folio', inset=bleed?0:m;
      const left=kind==='left'||kind==='portrait'||(kind==='inset'&&!landscape);
      const full=!!plan?.origin?.camera||pic==='poster'||pic==='activation'||pic.startsWith('shot')||kind==='folio';
      const size=kind==='portrait'?480:Math.min(732,Math.floor((1280-inset*2)*ratio/100));
      const x=left?size+inset+m:m;
      const w=1280-size-inset-2*m;
      const imageX=left?inset:1280-size-inset;
      addPhoto(pic,imageX,inset,size,720-2*inset,full?'fit':'cover',.5,.50);
      caption(n,x,w,bg);
      titleText(n,x,158,w,423,n===1?scale:Math.min(scale,70),bg);
      signed(n,x,w,bg);
    }
    function horizontal(n,pic,top,bg){
      begin(bg);
      const h=Math.round(Math.min(404,Math.max(351,720*ratio/100)));
      addPhoto(pic,0,top?0:720-h,1280,h,plan?.origin?.camera?'fit':'cover',.5,.5);
      const y=top?h:0;
      caption(n,m,width,bg,y+26);
      const s=rows[n-1],a=Math.round(width*.47),b=width-a-60;
      const head=fit(s.title,a,Math.min(66,scale),26,3,true);
      const body=fit(s.body,b,25,20,3,false);
      const cy=y+Math.round((720-h+48)/2);
      addText(head,m,Math.round(cy-head.h/2),shade(bg));
      addText(body,1280-m-b,Math.round(cy-body.h/2),shade(bg));
    }
    function reveal(n,bg){
      const full=n===12||fullViews.includes(n);
      if(full){
        const side=leftCover?(n===12?'portrait':'folio'):(n===12?'folio':'portrait');
        return photoPage(n,'poster',side,bg);
      }
      begin(bg);
      const left=(n===11)!==leftCover;
      const size=Math.round(1280*ratio/100);
      const x=left?size+m:m,w=1280-size-2*m;
      addPhoto('poster',left?0:1280-size,0,size,720,'cover',.5,n===13?focus:framing.intro);
      caption(n,x,w,bg);titleText(n,x,132,w,467,Math.min(scale,69),bg);
    }
    function board(){
      if(!panel)throw Error('灯箱没有完整正面');
      const peak=plan?.peak===16;
      const bg=peak?tone:leftCover?ink:sheet;
      begin(bg);
      const {w,h}=dims.background;
      const zoom=peak?Math.min(800/w,720/h):Math.min((800-m*.5)/w,(720-m)/h);
      const px=(leftCover?0:480)+(800-w*zoom)/2,py=(720-h*zoom)/2;
      addPhoto('background',px,py,w*zoom,h*zoom);
      addPhoto('poster',px+panel[0]*zoom,py+panel[1]*zoom,panel[2]*zoom,panel[3]*zoom);
      const x=leftCover?824:m;
      caption(16,x,440-m,bg);titleText(16,x,113,440-m,472,Math.min(52,scale),bg);
      line('位置及视距以现场为准',x,610,440-m,16,bg);
    }
    function extension(){
      const bg=layout==='portrait'?tone:landscape?ink:sheet;
      begin(bg);
      const x=leftCover?800:m;
      caption(17,x,458-m,bg);titleText(17,x,129,458-m,464,53,bg);
      for(const {x:px,y:py,w,h,title} of extensionFrames){
        const xx=px-(leftCover?495:0);
        page.objects.push({fill:bg===sheet?'E2E3E2':'FFFFFF',x:xx,y:py,w,h});
        addPhoto('poster',xx,py,w,h);
        line(title,xx,py+h+15,w,17,bg);
      }
    }
    function spotlight(n){
      const hero=n===12, key=hero?'poster':'activation', size=hero?480:800;
      const bg=hero?ink:tone, left=leftCover!==hero;
      const w=1280-size-2*m, x=left?size+m:m;
      begin(bg);
      addPhoto(key,left?0:1280-size,0,size,720,'fit');
      caption(n,x,w,bg);
      titleText(n,x,132,w,448,Math.min(hero?104:60,scale+16),bg);
      if(!hero)signed(18,x,w,bg);
    }
    for(const n of slots){
      const shot='shot'+n, replacement=!!dims[shot];
      const kind=rhythm[n];
      const bg=([7,10,20].includes(n)||n===1&&leftCover)?tone:
        [1,12,19].includes(n)||kind==='offset'||kind==='band'?ink:sheet;
      // A replacement for a planned photograph occupies the same frame.
      // Changing from a spread to an inset would also reset the approved title.
      const frame=replacement&&plan?.frames[n]?shot:plan?.frames[n];
      if(plan?.origin?.cue&&[9,11].includes(n))textPage(n,'offset',bg);
      else if(plan?.peak===n&&(n===12||n===18&&dims.activation))spotlight(n);
      else if(n===1&&plan)photoPage(n,replacement?shot:frame,layout==='portrait'?'left':layout,bg);
      else if(n===1) photoPage(n,layout==='portrait'?'poster':landscape?'scene':style,layout,bg);
      else if(n===16)board();
      else if(n===17)extension();
      else if(n===18) {
        if(dims.activation)photoPage(n,'activation',leftCover?'right':'left',sheet);
        else textPage(n,'stage',ink);
      }else if([11,12,13].includes(n)||(n===9&&(plan||fullViews.includes(9))))reveal(n,bg);
      else if(replacement&&!frame)photoPage(n,shot,kind==='left'?'left':kind==='right'?'right':'inset',bg);
      else if(frame){
        if(['band','wide'].includes(kind))horizontal(n,frame,kind==='band',bg);
        else photoPage(n,frame,['left','right','inset'].includes(kind)?kind:(n===7?'left':'right'),bg);
      }
      else if([4,5,6,10,19].includes(n)||plan||textViews.includes(n)||['stage','reading','offset'].includes(kind)){
        const mode=['stage','reading','offset'].includes(kind)?kind:['reading','offset','stage'][n%3];
        textPage(n,mode,bg);
      }else{
        // Build to the requested page rhythm. Never use an illustrative scene as research evidence.
        const pic=([3,15].includes(n)||n===2&&landscape||n===7&&!landscape)?style:'scene';
        if(['band','wide'].includes(kind))horizontal(n,pic,kind==='band',bg);
        else photoPage(n,pic,kind,bg);
      }
    }
  } else if (rows.length===20 && direction) {
    const essay=direction.id==='essay', poster=direction.id==='poster';
    const chapter=['主视觉提案','传播任务','产品与服务','市场观察','目标人群','同类观察','消费者洞察','传播策略','创意起点','主题文案','画面构思','主视觉','关键细节','使用情境','使用方法','投放模拟','版面延展','现场体验','验证方法','行动建议'];
    const mix=(base,ink,f)=>[0,2,4].map(j=>{
      const at=v=>Number.parseInt(v.slice(j,j+2),16);
      return Math.round(at(base)*(1-f)+at(ink)*f).toString(16).padStart(2,'0');
    }).join('').toUpperCase();
    // Three printable colour systems. Only draw text on deliberate solid grounds.
    const ivory=essay?'F9F4EA':poster?'FFFCF2':'F2F5F8';
    const ink=essay?mix('342319',dark,.45):poster?'161711':'0B2032';
    const dye=essay?mix('622A1A',accent,.36):poster?mix('FFDA36',bright,.25):mix('054992',accent,.15);
    const muted=essay?'644F40':poster?'3E4033':'375069';
    const isDark=bg=>bg===ink || (bg===dye && !poster);
    const fg=bg=>isDark(bg)?ivory:ink;
    const sub=bg=>isDark(bg)?(poster?dye:ivory):muted;
    const side=direction.photo;
    const pageNo=i=>String(i+1).padStart(2,'0');
    function note(text,x,y,w,col,align='left',size=17){
      addText(fit(text,w,size,12,1,false),x,y,col,align);
    }
    function folio(i,bg,x,w,y=48){
      const tint=sub(bg);
      if(essay) note(chapter[i]+'　 /　'+pageNo(i),x,y,w,tint,'left',17);
      else if(poster) {
        note(chapter[i],x,y,w-70,tint,'left',19);
        note(pageNo(i),x+w-60,y,60,tint,'right',19);
      } else {
        note(pageNo(i)+'     '+chapter[i],x,y,w,tint,'left',16);
      }
    }
    // Reserve margins before fitting. Size only goes down within the allowed range.
    function block(i,x,y,w,h,size,bg,align='left',rowsMax=3){
      const row=rows[i];
      const body=row.body?fit(row.body,w,essay?26:25,21,w<455?6:4,false):null;
      const gap=body?(poster?28:34):0;
      let head;
      for(let n=size;n>=29;n-=2){
        head=fit(row.title,w,n,28,rowsMax,true);
        if(head.h+gap+(body?.h||0)<=h)break;
      }
      const used=head.h+gap+(body?.h||0);
      if(used>h)throw Error('第 '+(i+1)+' 页标题和正文不能完整排下');
      const start=Math.round(y+(h-used)/2);
      addText(head,x,start,fg(bg),align);
      if(body)addText(body,x,start+head.h+gap,sub(bg),align);
    }
    function source(i,bg,x,w,y=641){
      if(rows[i].source)note(rows[i].source,x,y,w,sub(bg),'left',16);
    }
    function cover(){
      const bg=essay?ivory:poster?dye:ink;
      begin(bg);
      if(essay){
        addPhoto('scene',534,0,746,720,'cover',.5,.48);
        addText(label(415,false,24),58,67,ink);
        block(0,58,177,413,397,76,bg);
        note(chapter[0],58,633,413,muted);
      } else if(poster) {
        addPhoto('poster',0,0,480,720);
        addText(label(667,true,25),542,48,ink);
        block(0,542,116,678,482,108,bg);
        note(chapter[0],544,638,655,ink);
      } else {
        addPhoto(side,50,49,676,485,'cover');
        note(chapter[0],50,600,618,ivory);
        addText(label(446,false,21),784,65,ivory);
        block(0,784,162,438,476,69,bg);
      }
    }
    function essaySpread(i,pic,kind){
      const left=kind==='left', full=kind==='edge', bg=full?ink:ivory;
      const x=left?770:67,w=left?441:452;
      begin(bg);
      addPhoto(pic,left?57:586,full?0:80,full?694:638,full?720:560,'cover',.5,.5);
      folio(i,bg,x,w);
      block(i,x,128,w,464,56,bg);
      source(i,bg,x,w);
    }
    function graphic(i,pic,flip=false){
      const bg=flip?dye:ink;
      begin(bg);
      const x=flip?56:748,w=flip?486:477;
      addPhoto(pic,flip?591:0,0,689,720,'cover');
      folio(i,bg,x,w);block(i,x,113,w,485,76,bg);
      source(i,bg,x,w);
    }
    function sequence(i,pic,second){
      const bg=ivory;
      begin(bg);
      folio(i,bg,56,455);
      block(i,56,132,431,431,58,bg);
      if(second){
        addPhoto(pic,536,54,690,298,'cover',.5,.48);
        addPhoto(second,536,368,690,298,'cover',.5,.52);
      } else addPhoto(pic,536,54,690,612,'cover');
      source(i,bg,56,440);
    }
    function wide(i,pic){
      const bg=essay?ivory:poster?dye:ink;
      begin(bg);
      const top=poster?0:422;
      const y=poster?298:0;
      addPhoto(pic,0,y,1280,422,'cover',.5,.48);
      folio(i,bg,60,1158,top+26);
      const head=fit(rows[i].title,544,poster?61:54,30,3,true);
      const body=fit(rows[i].body,552,25,21,3,false);
      addText(head,59,top+Math.round(167-head.h/2),fg(bg));
      addText(body,667,top+Math.round(167-body.h/2),sub(bg));
    }
    function type(i,bg){
      begin(bg);
      const center=essay;
      const x=center?115:64,w=center?1050:1152;
      folio(i,bg,x,w);
      if(!essay&&!poster && i!==9) {
        const header=fit(rows[i].title,1100,91,44,2,true);
        addText(header,61,Math.round(258-header.h/2),fg(bg));
        addText(fit(rows[i].body,712,29,22,3,false),498,443,sub(bg));
      } else block(i,x,120,w,468,poster?125:(i===9?101:84),bg,center?'center':'left',2);
      source(i,bg,x,w);
    }
    function art(i,mode='whole'){
      const bg=essay?(i===11?ink:ivory):poster?(i===11?dye:ink):(i===11?dye:ivory);
      begin(bg);
      const safe=mode==='whole'||fullViews.includes(i+1);
      // Preserve the complete portrait when the text describes widely separated details.
      if(essay){
        const right=i===11||i===19;
        const x=right?66:747,w=right?461:472;
        addPhoto('poster',right?588:53,39,640,642,safe?'fit':'cover',.5,i===12?framing.detail:framing.intro);
        folio(i,bg,x,w);block(i,x,137,w,450,55,bg);
      } else if(poster) {
        const x=safe?542:715,w=safe?671:507;
        addPhoto('poster',0,0,safe?480:660,720,safe?'fit':'cover',.5,i===12?framing.detail:framing.intro);
        folio(i,bg,x,w);block(i,x,117,w,494,safe?89:68,bg);
      } else {
        const x=56;
        folio(i,bg,x,544);block(i,x,132,547,470,64,bg);
        if(safe)addPhoto('poster',657,27,567,666);
        else addPhoto('poster',644,62,591,596,'cover',.5,i===12?framing.detail:framing.intro);
      }
    }
    function detail(){
      if(fullViews.includes(13))return art(12);
      const bg=essay?ivory:poster?ink:ivory;
      begin(bg);
      // The whole image stays beside the crop for visual context.
      if(essay) {
        addPhoto('poster',50,50,410,620);
        addPhoto('poster',501,50,728,312,'cover',.5,framing.detail);
        folio(12,bg,503,721,397);block(12,503,440,716,225,49,bg,'left',2);
      } else if(poster) {
        addPhoto('poster',0,0,752,492,'cover',.5,framing.detail);
        addPhoto('poster',826,28,413,664);
        folio(12,bg,42,687,511);
        const header=fit(rows[12].title,704,40,21,1,true);
        const body=fit(rows[12].body,690,22,19,2,false);
        addText(header,42,545,ivory);addText(body,43,613,dye);
      } else {
        addPhoto('poster',62,47,324,486);
        addPhoto('poster',406,47,818,486,'cover',.5,framing.detail);
        const h=fit(rows[12].title,520,43,23,2,true);
        const b=fit(rows[12].body,608,23,20,2,false);
        addText(h,59,Math.round(620-h.h/2),ink);
        addText(b,615,Math.round(620-b.h/2),muted);
      }
    }
    function mockup(){
      if(!panel)throw Error('灯箱没有完整正面');
      const bg=poster?ink:ivory;
      begin(bg);
      const {w,h}=dims.background;
      const scale=Math.min(788/w,672/h),px=(essay?468:22)+(788-w*scale)/2,py=(720-h*scale)/2;
      addPhoto('background',px,py,w*scale,h*scale);
      addPhoto('poster',px+panel[0]*scale,py+panel[1]*scale,panel[2]*scale,panel[3]*scale);
      const x=essay?47:847;
      folio(15,bg,x,376);block(15,x,106,376,485,47,bg);
      note('场景示意',x,633,376,sub(bg));
    }
    function sizes(){
      const bg=essay?ink:poster?dye:ivory;
      begin(bg);
      const x=essay?783:51;
      folio(16,bg,x,436);block(16,x,125,436,464,54,bg);
      for(const {x:px,y:py,w,h,title} of extensionFrames){
        const xx=px-(essay?495:0);
        page.objects.push({fill:bg===ivory?'DCE3E9':'FFFFFF',x:xx,y:py,w,h});
        addPhoto('poster',xx,py,w,h);
        note(title,xx,py+h+15,w,fg(bg));
      }
    }
    function activity(){
      if(!dims.activation)return type(17,essay?dye:ink);
      const bg=essay?ivory:poster?ink:ivory,x=poster?841:49;
      begin(bg);
      addPhoto('activation',poster?29:461,68,789,569,'fit');
      folio(17,bg,x,390);block(17,x,124,390,444,53,bg);
      note('活动效果示意',x,629,390,sub(bg));
    }
    cover();
    const layouts=essay?[
      ()=>wide(1,side),()=>essaySpread(2,'scene','left'),()=>type(3,dye),()=>essaySpread(4,side,'right'),
      ()=>type(5,ivory),()=>essaySpread(6,'scene','edge'),()=>type(7,ivory),
      ()=>art(8),()=>type(9,dye),()=>art(10,'crop'),()=>art(11),detail,
      ()=>wide(13,'scene'),()=>type(14,ivory),mockup,sizes,activity,()=>type(18,ink),()=>art(19)
    ]:poster?[
      ()=>graphic(1,'scene',false),()=>wide(2,side),()=>type(3,ivory),()=>type(4,ink),
      ()=>graphic(5,'scene',true),()=>type(6,dye),()=>graphic(7,side),()=>art(8,'crop'),
      ()=>type(9,dye),()=>art(10),()=>art(11),detail,()=>graphic(13,'scene',true),()=>type(14,ink),
      mockup,sizes,activity,()=>type(18,dye),()=>art(19)
    ]:[
      ()=>type(1,dye),()=>sequence(2,'product',side),()=>type(3,ink),()=>sequence(4,'scene'),
      ()=>type(5,dye),()=>wide(6,'scene'),()=>type(7,ivory),()=>art(8),
      ()=>type(9,ink),()=>art(10,'crop'),()=>art(11),detail,()=>sequence(13,'scene'),
      ()=>sequence(14,side,'product'),mockup,sizes,activity,()=>type(18,dye),()=>type(19,ink)
    ];
    for(const [index,draw] of layouts.entries()){
      const n=index+2;
      // A factual mismatch in an illustrative scene can be removed without changing the locked original.
      if(textViews.includes(n) && ![9,10,11,12,13,16,17,18].includes(n))type(n-1,essay?ivory:poster?dye:ink);
      else if(fullViews.includes(n) && [9,11,12,13].includes(n))art(n-1);
      else draw();
    }
  } else if (rows.length===20) {
    const reversed=key==='B', inset=key==='C';

    const cap=['主视觉提案','传播任务','产品特写','市场观察','目标人群','同类观察','消费者洞察','传播策略','创意出发点','主题文案','构图思路','主视觉','画面特写','使用情境','使用方法','投放模拟','版面延展','现场提案','效果验证','下一步'];
    function small(text,x,y,w,ink,right=false,size=17) {
      addText(fit(text,w,size,12,1,false),x,y,ink,right?'right':'left');
    }
    function stamp(i,x,w,bg,foot=true) {
      const fg=bg===paper?accent:bright;
      small(cap[i],x,44,w-70,fg);
      small(String(i+1).padStart(2,'0'),x+w-60,44,60,fg,true);
      if(foot)small(brand,x,645,w,fg);
    }
    function spread(i,pic,opts={}) {
      const {left=false,bg=paper,size=62,fy=.5,fx=.5,width=664,margin=0}=opts;
      const box=1280-width, x=left?width+53:53;
      const fg=bg===paper?dark:paper;
      begin(bg);
      addPhoto(pic,(left?0:box)+margin,margin,width-2*margin,720-2*margin,'cover',fx,fy);
      stamp(i,x,box-106,bg,i!==0);
      copy(i,x,349,box-106,size,fg,bg===paper?accent:paper,'left',3);
      if(i===0)addText(label(box-106,true,21),x,610,bg===paper?accent:bright);
    }
    function statement(i,bg,hero=false) {
      begin(bg);
      const fg=bg===paper?dark:paper;
      stamp(i,65,1150,bg);
      const head=fit(rows[i].title,1145,hero?111:86,47,2,true);
      addText(head,65,Math.round(325-head.h/2),fg);
      addText(fit(rows[i].body,972,29,22,3,false),68,485,bg===paper?accent:bright);
    }
    function panorama(i,pic,fy=.54,below=false) {
      begin(paper);
      const offset=below?0:420;
      addPhoto(pic,0,below?300:0,1280,420,'cover',.5,fy);
      small(cap[i],58,offset+32,466,accent);
      small(String(i+1).padStart(2,'0'),1160,offset+32,60,accent,true);
      const title=fit(rows[i].title,536,50,32,3,true);
      const body=fit(rows[i].body,559,26,22,3,false);
      addText(title,55,offset+Math.round(171-title.h/2),dark);
      addText(body,663,offset+Math.round(171-body.h/2),accent);
    }
    function fact(i,bg,pic) {
      begin(bg);
      const fg=bg===paper?dark:paper, sub=bg===paper?accent:bright;
      const x=pic?55:65,w=pic?652:1150;
      if(pic) addPhoto(pic,770,0,510,720,'cover',.48,.5);
      stamp(i,x,w,bg,false);
      const block=fit(rows[i].title,w,pic?86:128,34,2,true);
      const header=block.h>230?fit(rows[i].title,w,80,34,2,true):block;
      addText(header,x,Math.round(259-header.h/2),fg);
      addText(fit(rows[i].body,w-20,31,22,4,false),x+2,407,fg);
      small(rows[i].source||brand,x+2,632,w,sub,false,15);
    }
    spread(0,'poster',{left:reversed,bg:reversed?paper:inset?accent:dark,size:94,fy:Math.min(.67,Math.max(.606,focus)),width:640,margin:inset?40:0});
    panorama(1,'place',.32);
    if(refined) {
      begin(paper);
      stamp(2,54,417,paper);
      copy(2,54,350,417,56,dark,accent,'left',3);
      addPhoto('product',510,64,720,267,'cover',.5,.51);
      addPhoto('before',510,351,720,300,'cover',.29,.47);
    } else spread(2,'product',{left:!reversed,width:688,margin:inset?42:0});
    fact(3,inset?accent:dark,reversed?'place':undefined);
    fact(4,inset?dark:paper,reversed?undefined:'before');
    fact(5,reversed?dark:accent,inset?'product':undefined);
    spread(6,'scene',{left:reversed,width:712,margin:38,fx:.39});
    if(reversed) spread(7,'poster',{left:false,bg:dark,width:610,fy:.64,margin:36});
    else statement(7,inset?accent:dark);
    if(refined){
      begin(paper);
      stamp(8,55,447,paper);
      copy(8,55,346,447,58,dark,accent,'left',3);
      addPhoto('poster',558,0,722,720,'cover',.5,.64);
    } else panorama(8,'before',.53,true);
    statement(9,paper,true);
    if(refined){
      begin(accent);
      // Respect the location described on this page, including the identity at either edge.
      addPhoto('poster',0,0,644,720,'cover',.5,framing.intro);
      stamp(10,705,512,accent);
      copy(10,705,351,512,60,paper,paper,'left',3);
    } else panorama(10,'poster',0,true);
    begin(paper);
    addPhoto('poster',reversed?748:52,30,440,660);
    const x=reversed?60:560;
    stamp(11,x,650,paper);
    copy(11,x,348,650,75,dark,accent,'left',3);
    panorama(12,'poster',framing.detail);
    if(refined && framing.identity) {
      // Use the approved original to identify the brand. A generated lifestyle photo is not evidence of the lettering.
      begin(dark);
      addPhoto('poster',reversed?800:38,30,440,660);
      const x=reversed?52:535;
      stamp(13,x,680,dark);
      copy(13,x,350,680,72,paper,bright,'left',3);
    } else spread(13,'scene',{left:!reversed,bg:dark,width:760,fx:.48});
    panorama(14,'after',.53,reversed);
    begin(paper);
    if(!panel)throw Error('灯箱未找到完整的展示面，请核对底图后重排');
    const {w,h}=dims.background;
    const scale=Math.min(798/w,664/h);
    const px=36+(798-w*scale)/2,py=(720-h*scale)/2;
    addPhoto('background',px,py,w*scale,h*scale);
    addPhoto('poster',px+panel[0]*scale,py+panel[1]*scale,panel[2]*scale,panel[3]*scale);
    stamp(15,881,350,paper,false);
    copy(15,881,355,350,refined?42:46,accent,dark,'left',3);
    small('场景示意',881,637,350,accent);
    begin(dark);
    stamp(16,52,430,dark);
    copy(16,52,344,440,58,paper,bright,'left',3);
    // The key art is placed as-is inside each proposed trim, without distorting it.
    for(const {x:px,y:py,w,h,title} of extensionFrames){
      page.objects.push({fill:paper,x:px,y:py,w,h});
      addPhoto('poster',px,py,w,h);
      small(title,px,py+h+15,w,bright);
    }
    if (dims.activation) {
      begin(paper);
      const x=reversed?822:51;
      stamp(17,x,410,paper,false);
      copy(17,x,340,410,57,accent,dark,'left',3);
      addPhoto('activation',reversed?36:509,58,735,602,'cover',.50,.50);
      small('活动效果示意',x,637,410,accent);
    } else spread(17,'place',{left:reversed,width:667,margin:32,fx:.6});
    statement(18,reversed?dark:accent);
    if(refined && reversed) {
      // The last step of a process can contradict the interaction shown in the chosen key visual.
      begin(dark);
      stamp(19,58,646,dark);
      copy(19,58,345,646,77,paper,bright,'left',3);
      addPhoto('poster',768,42,424,636);
    } else spread(19,dims.activation?'activation':'after',{left:!reversed,bg:dark,margin:inset?34:0,size:77,fy:.5});
  } else {

  // A large continuous crop keeps the chosen visual cue in frame. Offset
  // the reading order across routes, keeping the full poster for page four.
  const coverY=dims.hero ? .5 : Math.min(.64,Math.max(.58,focus));
  const coverImage=dims.hero?'hero':'poster';
  const reversed=key==='B', airy=key==='C';
  begin(reversed ? paper : airy ? accent : dark);
  const mark = label(530,true);
  if (reversed) {
    addPhoto(coverImage,0,0,640,720,'cover',.5,coverY);
    addText(mark,695,56,accent);
    copy(0,695,Math.max(381,265+mark.h),528,94,dark,accent);
  } else if (airy) {
    addPhoto(coverImage,682,48,550,624,'cover',.5,coverY);
    addText(mark,62,58,paper);
    copy(0,60,Math.max(381,265+mark.h),566,99,paper,paper);
  } else {
    addPhoto(coverImage,626,0,654,720,'cover',.5,coverY);
    addText(mark,58,55,bright);
    copy(0,56,Math.max(375,265+mark.h),522,98,paper,paper);
  }

  begin(paper);
  if (dims.scene && reversed) {
    addPhoto('scene',0,0,748,720,'cover',.565,.5);
    copy(1,802,349,424,58,accent,dark);
  } else if (dims.scene && !airy) {
    addPhoto('scene',515,0,765,720,'cover',.585,.5);
    copy(1,52,355,417,58,accent,dark);
  } else {
    copy(1,98,352,1084,97,accent,dark,'center');
  }

  begin(reversed ? dark : accent);
  const detailKey=dims.product?'product':'poster';
  if (reversed) {
    addPhoto(detailKey,565,0,715,720,'cover',.5,dims.product ? .5 : .69);
    copy(2,54,350,461,59,paper,paper);
  } else {
    addPhoto(detailKey,0,0,690,720,'cover',.5,dims.product ? .5 : .69);
    copy(2,742,350,482,61,paper,paper);
  }

  begin(airy?dark:paper);
  const posterX=reversed?0:800, wordsX=reversed?548:68;
  addPhoto('poster',posterX,0,480,720);
  copy(3,wordsX,349,655,69,airy?paper:accent,airy?paper:dark);
  const footer = label(648,false,20);
  addText(footer,wordsX+1,Math.min(607,684-footer.h),airy?bright:dark);

  begin(paper);
  if (reversed) {
    addPhoto('poster',0,278,1280,442,'cover',.5,focus);
    addText(fit(rows[4].title,551,52,41,2,true),54,76,dark);
    if(rows[4].body) addText(fit(rows[4].body,551,25,23,4,false),672,68,accent);
  } else {
    addPhoto('poster',0,0,1280,448,'cover',.5,focus);
    addText(fit(rows[4].title,551,52,41,2,true),54,519,accent);
    if(rows[4].body) addText(fit(rows[4].body,551,25,23,4,false),672,512,dark);
  }

  begin(paper);
  if (panel) {
    const {w,h} = dims.background;
    const scale=Math.min(853/w,720/h);
    const x=(853-w*scale)/2, y=(720-h*scale)/2;
    addPhoto('background',x,y,w*scale,h*scale);
    addPhoto('poster',x+panel[0]*scale,y+panel[1]*scale,panel[2]*scale,panel[3]*scale);
    copy(5,895,343,344,49,accent,dark,'left',3);
    addText(fit('投放效果示意',344,18,18,1,false),897,631,dark);
  } else {
    addPhoto('poster',90,85,385,550);
    copy(5,544,339,666,62,accent,dark);
    addText(fit('版面应用示意',666,18,18,1,false),546,610,dark);
  }

  begin(reversed?accent:dark);
  if (airy && dims.scene) {
    addPhoto('scene',0,0,690,720,'cover',.56,.5);
    addText(label(485,true,20),744,54,bright);
    copy(6,744,395,480,67,paper,paper);
  } else {
    addText(label(1090,true),95,50,reversed?paper:bright,'center');
    copy(6,90,365,1100,100,paper,paper,'center');
  }

  }
  for (const [i,slide] of pages.entries()) {
    for (const o of slide.objects) {
      if (o.x<-.01 || o.y<-.01 || o.x+o.w>1280.01 || o.y+o.h>720.01) throw Error('第 '+(i+1)+' 页元素越界');
    }
  }
  return pages;
}

async function showSlide({slide, family}) {
  const body = document.body;
  body.replaceChildren();
  body.style.cssText = 'margin:0;overflow:hidden;background:#'+slide.bg;
  for (const item of slide.objects) {
    const box = document.createElement('div');
    const {x,y,w,h} = item;
    box.style.cssText = 'position:absolute;left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px';
    if(item.fill) box.style.backgroundColor='#'+item.fill;
    else if (item.key) {
      box.style.overflow='hidden';
      const img = window.teamImages[item.key].cloneNode();
      const {sw,sh,left,top} = item.crop || {sw:w,sh:h,left:0,top:0};
      img.style.cssText = 'position:absolute;left:'+(-left)+'px;top:'+(-top)+'px;width:'+sw+'px;height:'+sh+'px';
      box.append(img);
    } else {
      Object.assign(box.style,{
        fontFamily:'"'+(item.bold?family:'PingFang SC')+'", "Microsoft YaHei", sans-serif',
        fontWeight:item.bold?'700':'400', fontSize:item.size+'px', color:'#'+item.color,
        textAlign:item.align, lineHeight:h+'px', whiteSpace:'pre',
      });
      box.textContent = item.text;
    }
    body.append(box);
  }
  await document.fonts.ready;
  await Promise.all([...document.images].map(img=>img.decode()));
  if ([...body.children].some(el=>el.textContent && el.scrollWidth>el.clientWidth+1)) throw Error('预览文字超出可用宽度');
}

function addNativeSlide(pptx, plan, art, notes, family) {
  const slide = pptx.addSlide();
  slide.background = { color:plan.bg };
  for (const node of plan.objects) {
    const shape = { x:node.x/dpi, y:node.y/dpi, w:node.w/dpi, h:node.h/dpi };
    if(node.fill) {
      slide.addShape(pptx.ShapeType.rect,{...shape,fill:{color:node.fill},line:{transparency:100}});
    } else if (node.key) {
      if (node.crop) {
        const {sw,sh,left,top} = node.crop;
        shape.sizing = { type:'crop', x:left/dpi, y:top/dpi, w:shape.w, h:shape.h };
        shape.w = sw/dpi;
        shape.h = sh/dpi;
      }
      const altText = {poster:'主视觉',scene:'使用场景',product:'产品细节',hero:'主题画面',background:'投放背景',place:'接触场景',before:'初次使用',after:'后续体验',activation:'活动示意'}[node.key]??'专题摄影';
      slide.addImage({ ...shape, data:art[node.key], objectName:altText, altText });
    } else {
      slide.addText(node.text, {
        ...shape, align:node.align, valign:'middle', margin:0, paraSpaceAfter:0, paraSpaceBefore:0,
        fontFace:node.bold?family:bodyFace, fontSize:node.size*72/dpi, color:node.color, bold:node.bold, wrap:false, lang:'zh-CN',
      });
    }
  }
  slide.addNotes(notes);
}

function clean(value, limit, name, optional=false) {
  if (typeof value!=='string' || (!optional && !value.trim()) || [...value].length>limit || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) {
    throw Error('提案'+name+'缺失、过长或包含无效字符');
  }
  return value.trim().replace(/\s*[\r\n\t]+\s*/g, ' ');
}

// The pinned PptxGenJS 3.12 writes a slide-master override for every
// slide, even though all slides share one master. Keep real parts intact.
function writePackage(raw) {
  const {unzipSync, zipSync, strFromU8, strToU8} = requireApp('fflate');
  const parts = unzipSync(raw);
  const manifest = '[Content_Types].xml';
  const original = strFromU8(parts[manifest]);
  const corrected = original.replace(/<Override PartName="\/(ppt\/slideMasters\/slideMaster\d+\.xml)"[^>]*\/>/g,
    (entry, part) => parts[part] ? entry : '');
  if (original === corrected) return raw;
  parts[manifest] = strToU8(corrected);
  return zipSync(parts, {level:0});
}

/** Project-bound inputs only. Each output bundle gets unique names, including on a retry. */
// Keep a named corner in frame. The former fixed floor cut off the first 25% of tall posters.
export function slideFraming(rows,focus) {
  const text=i=>[rows[i]?.title,rows[i]?.body].join(' ');
  function anchor(i,fallback) {
    const s=text(i);
    const top=/上角|顶部|上沿|最上方|上端|上缘/u.test(s);
    const bottom=/下角|底部|下沿|最下方|下端|下缘/u.test(s);
    if(top!==bottom)return top?0:1;
    return fallback;
  }
  return {intro:anchor(10,.602),detail:anchor(12,focus),
    identity:/品牌字|品牌标识|商标|品名|标志字|认准字样|认.{0,5}字|核对.{0,8}字/u.test(text(13))};
}

export async function buildTeamDeck({dir,signal,key,brand,product,theme,slides,poster,photos,background,focus=.5,full=false,refined=false,direction,plan,fullViews=[],textViews=[]}) {
  signal?.throwIfAborted();
  if (!['A','B','C'].includes(key) || !Array.isArray(slides) || (full&&direction?.design?slotsOf({slides,plan}).length!==slides.length:slides.length!==(full?20:7))) throw Error(full?'完整提案须含二十页逐页稿':'每套创意方向必须有完整的七页逐页稿');
  brand = clean(brand,80,'品牌');
  product = clean(product,100,'品类');
  theme = clean(theme,35,'主题');
  const slots=slides.map((s,i)=>s.slot??i+1);
  const originals = slides.map((s,i)=>({
    ...(s.typeset?{typeset:{title:breaksFor(s.title,s.typeset.title),body:breaksFor(s.body,s.typeset.body)}}:{}),
    title:clean(s.title,20,'标题'), body:clean(s.body,52,'正文',i===0), notes:clean(s.notes,full?2800:200,'讲稿'), ...(full && s.source ? {source:clean(s.source,60,'出处')} : {}),
  }));
  const rows=direction?.design?Array.from({length:20},(_,i)=>originals[slots.indexOf(i+1)]):originals;
  const art = { poster:await readArt(poster, signal) };
  // An array of other shortlisted posters never enters a client-facing direction.
  for (const name of ['hero','scene','product',...(full?['place','before','after','activation']:[])]) {
    if (photos?.[name]) art[name] = await readArt(photos[name], signal);
  }
  if(direction?.design)for(const slot of slots){
    const key='shot'+slot;
    if(photos?.[key])art[key]=await readArt(photos[key],signal);
  }
  if (background) art.background = await readArt(background.path || background, signal);
  const root=resolve(dir);
  const stem = '提案-'+key+'-'+randomUUID();
  const pptx = join(root,stem+'.pptx'), previews = [];
  const written=[];
  async function save(file, data) {
    signal?.throwIfAborted();
    const out = await open(file,'wx',0o600);
    written.push(file);
    try { await out.writeFile(data,{signal}); }
    finally { await out.close(); }
  }
  const family=direction?.font || bodyFace;
  const Pptx = requireApp('pptxgenjs');
  const deck = new Pptx();
  deck.layout = 'LAYOUT_WIDE';
  deck.author = brand;
  deck.title = theme;
  deck.subject = product;
  deck.theme = {headFontFace:family,bodyFontFace:bodyFace,lang:'zh-CN'};
  const { chromium } = requireApp('playwright');
  signal?.throwIfAborted();
  const browser = await chromium.launch({headless:true,executablePath:chromiumPath(),args:['--disable-background-networking','--disable-sync','--no-first-run']});
  const watchdog=setTimeout(()=>void browser.close().catch(()=>{}),90000);
  const abort = ()=>void browser.close().catch(()=>{});
  signal?.addEventListener('abort',abort,{once:true});
  try {
    signal?.throwIfAborted();
    const page = await browser.newPage({ offline:true, viewport:{width,height} });
    // Stream large files separately instead of copying every PNG into one CDP packet.
    for(const [key,data] of Object.entries(art)){
      await page.evaluate(({key,data})=>{ (window.inputArt??={})[key]=data; },{key,data});
    }
    const info = await page.evaluate(inspectArt,{rect:background?.rect});
    if (!Number.isFinite(focus) || focus<0 || focus>1) throw Error('细节位置超出画面');
    const plans = await page.evaluate(compose,{rows,slots,plan,brand,product,family,focus,key,refined,extensionFrames,direction,fullViews,textViews,framing:slideFraming(rows,focus),...info});
    for (const [index,slide] of plans.entries()) {
      signal?.throwIfAborted();
      addNativeSlide(deck,slide,art,originals[index].notes,family);
      await page.evaluate(showSlide,{slide,family});
      const file = join(root,stem+'-'+(index+1)+'.png');
      await save(file,await page.screenshot({type:'png'}));
      previews.push(file);
    }
    signal?.throwIfAborted();
    await save(pptx,writePackage(await deck.write({outputType:'nodebuffer'})));
    signal?.throwIfAborted();
    const composition=plans.map(pg=>({paper:pg.bg,images:pg.objects.filter(n=>n.key).map(({key,x,y,w,h,crop})=>({key,x,y,w,h,crop})),
       heading:pg.objects.filter(n=>n.text && n.bold).map(({x,y,size,w})=>({x,y,size,w}))}));
    return {pptx,previews,composition};
  } catch (error) {
    await Promise.allSettled(written.map(file=>unlink(file)));
    signal?.throwIfAborted();
    throw error;
  } finally {
    clearTimeout(watchdog);
    signal?.removeEventListener('abort',abort);
    await browser.close().catch(()=>{});
  }
}
