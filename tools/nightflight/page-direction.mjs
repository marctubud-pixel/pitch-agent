import {composeStage} from './stage-layout.mjs';
import {composeReading} from './reading-order.mjs';
import {directBook,directPage} from './direction-studies.mjs';
// Compile the reading order and image policy before creating a single slide.
// Source images never enter the decision log. No network or model is involved.
export async function measureAssets(images) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 96;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const records = [];
  for (const {id, data} of images) {
    const image = new Image();
    image.src = data;
    try { await image.decode(); } catch { throw Error('图片未解码，无法排版：' + id); }
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 48, 96);
    ctx.drawImage(image, 0, 0, 48, 96);
    const pixels = ctx.getImageData(0, 0, 48, 96).data;
    const rows = Array.from({length:96}, (_, y) => [0,1,2].map(c => {
      let sum = 0;
      for (let x=0; x<48; x++) sum += pixels[4*(48*y+x)+c];
      return Math.round(sum / 48);
    }));
    // A large horizontal seam separates a light headline area from a photograph.
    const boundary = (start, end) => {
      let score = 56, at;
      for (let y=start; y<end; y++) {
        const delta = rows[y].reduce((v,n,c)=>v+Math.abs(n-rows[y-2][c]),0)/3;
        if (delta > score) { score = delta; at = y/96; }
      }
      return at;
    };
    const sample = (start,end) => rows[0].map((_,c) =>
      Math.round(rows.slice(start,end).reduce((v,r)=>v+r[c],0)/(end-start)));
    records.push([id,{width:image.naturalWidth,height:image.naturalHeight,
      top:sample(0,4),base:sample(61,86),seam:boundary(24,51),strip:boundary(85,95)}]);
  }
  return records;
}

const mix = (rgb, base, amount) => '#' + rgb.map((v,i) =>
  Math.round(v*(1-amount)+base[i]*amount).toString(16).padStart(2,'0')).join('');
const units = s => Array.from(s || '').reduce((sum,c)=>sum+(/[\x00-\x7F]/u.test(c) ? .58 : 1),0);
const two = n => String(n).padStart(2,'0');
const ratio = m => m.width / m.height;
const pick = (variant,template,goal,reason,reference) => ({variant,template,goal,reason,reference});

// A detail is a second reading of a work that also has a full display.
// Never use this inference to crop packaging, sources, mockups or comparison images.
function detailBand(f, m, packaging) {
  const composition = f.observation?.composition || '';
  if (packaging || !m || ratio(m) > .89 || !/(?:海报|宣传图|广告)/u.test(composition)) return;
  if (!/(?:上.{0,15}(?:文案|标题|标语)|左文右物)/u.test(composition)) return;
  const top = m.seam && /白底|分景|上下|信息区/u.test(composition) ? m.seam+.004 :
    /下半部|左文右物/u.test(composition) ? .554 : .467;
  const bottom = /底部.{0,10}(?:条|信息区)/u.test(composition) ? (m.strip || .94)-.009 : .993;
  if (bottom-top < .31) return;
  return {top,bottom,evidence:m.seam ? '读图记录与横向色差边界' : '读图记录中的上文下景，需看校样'};
}

export function comparableSeries(points) {
  const parsed = points.map(s=>s.match(/^([^·：:]{1,16}?)\s*·\s*([^·：:%]{1,18}?)\s+(\d+(?:\.\d+)?)%\s*[：:]/u));
  if (!parsed[0]) return;
  const subset = parsed.filter(v=>v && v[1]===parsed[0][1]);
  if (subset.length < 2 || subset.length>4 ||
      subset.some(v=>Number(v[3])>100 || /增长|同比|环比|降幅|增速/u.test(v[1]+v[2])) ||
      new Set(subset.map(v=>v[2])).size !== subset.length) return;
  return {group:subset[0][1],labels:subset.map(v=>v[2]),values:subset.map(v=>Number(v[3]))};
}

export function planArtDirection(plan, measurements, style, theme={}) {
  const packaging = plan.project?.carriers?.includes('packaging') || false;
  const briefBrand = plan.brief?.task?.body?.match(/^(?:品牌|品牌名)[：:]\s*([^\n]{1,24})$/mu)?.[1]?.trim();
  const title = plan.pages[0]?.title || '';
  const brand = [theme.brandName,briefBrand,title.split(/\s+·\s+/u)[0]]
    .find(s=>s && title.startsWith(s) && units(s)<=9 && title.length>s.length) || '';
  const figures = [...plan.figures,...(plan.derivatives || []),...(plan.peerImages || [])];
  const full = new Set(plan.pages.filter(p=>p.role==='work').flatMap(p=>p.figures || []));
  const stock = new Map(figures.flatMap(f=>{
    const m=measurements.get(f.name);
    if (!m) return [];
    const band = full.has(f.id) ? detailBand(f,m,packaging) : undefined;
    return [[f.id,{...f,...m,band, paper:mix(m.top,[251,248,240],.70),
      ink:mix(m.base,[10,14,12],.77)}]];
  }));
  const candidates=plan.figures.map(f=>stock.get(f.id)).filter(f=>f && full.has(f.id));
  const ordered=[...new Set(candidates.map(f=>f.direction))];
  const corporate=style==='consulting';
  const dark=theme.primary && /^#[\da-f]{6}$/iu.test(theme.primary) ? theme.primary : '#20332B';
  const tint=theme.accent && /^#[\da-f]{6}$/iu.test(theme.accent) ?
    mix(theme.accent.slice(1).match(/../gu).map(x=>parseInt(x,16)),[40,24,12],.40) : undefined;
  const profile={
    brand, packaging, style,
    paper: corporate ? '#FAFBFA' : (packaging?'#FCF5EC':candidates[0]?.paper || '#F7F4EC'),
    ink: corporate ? '#1D2C3A' : (packaging?'#42281C':'#202D25'),
    dark:mix(dark.slice(1).match(/../gu).map(x=>parseInt(x,16)),[12,15,18],.36),
    accent:style==='editorial'?'#943828':tint || (packaging?'#9D4726':'#86532F'),
    face:corporate || (packaging && style!=='editorial') ? 'sans' : 'serif',
  };
  const chapters = [...new Set(plan.pages.map(p=>p.chapter).filter(Boolean))];
  const opening = candidates.find(f=>f.band && f.seam) || candidates.find(f=>ratio(f)>1.15) || candidates[0];
  const decisions=plan.pages.map(p=>{
    const ids=p.figures || [], points=p.points || [];
    const pics=ids.map(id=>stock.get(id)).filter(Boolean);
    const hero=pics[0], count=points.length, length=units(points.join(''));
    const series=p.role==='trend' && (p.editorial?.series || comparableSeries(points));
    const fallback=[];
    const direction=hero?.direction;
    const letter=['direction','work','breakdown','application'].includes(p.role) && ordered.includes(direction) ? String.fromCharCode(65+ordered.indexOf(direction)) : '';
    const side=p.imageSide || (style==='editorial'?'右':'左');
    let extra=[], choice;
    const use = (...args)=>{choice=pick(...args);};
    switch (p.role) {
      case 'cover':
        if (opening && !pics.length && !corporate && !/不露|不展示|不剧透|纯文字/u.test(p.imageNote||'')) extra=[opening];
        use(extra[0]?.band?'cover.detail':extra.length?'cover.product':'cover.type','cover.type',
          '识别品牌和本次议题',extra[0]?.band?'从后文完整作品提取场景，避开海报字区':extra.length?'封面展示完整产品，保留包装边界':'标题独立开场','君乐宝 26–27');
        break;
      case 'contents':
        use('contents.folio','contents.list','预告章节','按章节首个真实页码定位，重复章名只取首次','静态参考 12');
        break;
      case 'trend':
        use(series?'evidence.chart':'evidence.read','summary.list','交代数据及口径',series?
          '只比较同一明确维度的百分比，其他指标单列原文':'未识别统一比例口径，保留原文与限定','静态参考 03–04');
        break;
      case 'audience':
        use('evidence.lead','summary.list','读出人群依据','首条完整证据居前，其余观察并列','静态参考 05');
        break;
      case 'peers':
      case 'compare':
        if (pics.length>=2 && pics.length<=4 && count>=pics.length) {
          const mixed=Math.max(...pics.map(ratio))/Math.min(...pics.map(ratio))>1.65;
          use(mixed?'lineup.mixed':'lineup.equal','compare.lineup','在同一视野内比较',
            mixed?'按原始宽高比调节栏宽，保留完整图和各自的判断':'同尺寸完整展示，推荐依据独立放置','民生 68 / 静态参考 11');
        } else {
          use('evidence.read','summary.list','说明可见差异','以可核文字为主','静态参考 05');
          if (!pics.length) fallback.push('无可用对照图，保留文字比较');
        }
        break;
      case 'strategy':
        use('statement.pause','summary.statement','强调策略原句','在密集研究后留出阅读停顿','贵酒 26 / 歪马 27');
        break;
      case 'overview':
        if (!pics.length && count>=candidates.length && candidates.length>=2 && candidates.length<=3 &&
            candidates.every((f,i)=>f.direction && points[i].includes(f.direction))) extra=candidates;
        use(extra.length?'overview.strip':'index.rows','summary.list','预览各案的区别',
          extra.length?'逐项验证方向与图的对应后建立影像带':'无逐一匹配的方向图，采用文字索引','贵酒 28');
        break;
      case 'direction':
        if (hero && pics.length===1) use(hero.band && !corporate?'concept.detail':'concept.whole',side==='左'?'design.half':'design.halfR',
          '先读主张与副标','对应原稿单独解释立意，遵循手动指定的图侧','君乐宝 26–27');
        break;
      case 'work':
        if (hero && !count && pics.length===1) use(ratio(hero)>1.18?'work.wide':hero.band && !corporate?'work.diptych':'work.portrait','upload.framed',
          '检视作品全貌',ratio(hero)>1.18?'横稿通栏，标题退至侧边':hero.band && !corporate?
            '左侧提取材料特写，右侧保留完整作品':'竖稿按高度居中，品牌与包装四边完整','君乐宝 27 / 浦发 23');
        break;
      case 'breakdown':
        if (hero && pics.length===1 && count<=3) use(hero.band?'detail.study':'detail.whole','design.halfR',
          '检验细节是否支撑说法',hero.band?'前页保留全貌，本页标出放大局部':'没有可靠分界，保留整幅','贵酒 31 / 浦发 23');
        break;
      case 'application':
        if (pics.length===2 && pics.some(f=>f.role==='mockup') && !count)
          use('scene.lead','compare.lineup','评估场景尺度','样机占主视野，旁置原始延展图，合成场景不拆层','贵酒 33–37 / 民生 68');
        break;
      case 'close':
        use('closing.echo',/^(感谢观看|谢谢观看|谢谢)/u.test(p.title)?'closing.type':'summary.statement',
          '回到品牌', '保留原结尾，沿用封面色与标题字','歪马 27');
        break;
      case 'insight':
        if (!pics.length && !corporate && candidates.length) {
          const source=p.title+points.join('');
          const scored=candidates.filter(f=>f.band).map(f=>{
            const name=Array.from(f.direction || '');
            const hits=name.slice(1).filter((c,i)=>source.includes(name[i]+c)).length;
            return {f,score:hits*4+new Set(name.filter(c=>source.includes(c))).size-(f===opening?2:0)};
          });
          const best=scored.sort((a,b)=>b.score-a.score)[0];
          if (best?.score>=2) extra=[best.f];
        }
        use(extra.length?'insight.detail':'index.lead','summary.list','让洞察联系实际场景',
          extra.length?'以同案作品局部呼应判断，保留文字依据':'结论与依据分栏','静态参考 14');
        break;
      case 'brief':
      case 'execution':
      case 'decision':
        use(p.role==='brief'?'index.lead':'index.rows','summary.list',p.role==='decision'?'明确需拍板的事项':'分清主次与行动',
          p.role==='brief'?'标题与依据分栏阅读':'短标题与完整原文逐条对齐','静态参考 05 / 14');
        break;
    }
    if(p.archive && p.editorial?.lineage){
      extra=[];
      use('scene.'+p.editorial.layout,'summary.list','按原稿提炼演讲页',p.editorial.lineage.layout,'现场精编');
    }
    const missing=ids.filter(id=>!stock.has(id));
    if (missing.length) fallback.push('缺少原图 '+missing.join('、'));
    if (!p.archive && (count>6 || length>305 || units(p.title)>49) && pics.length<=4) {
      fallback.push('超出标准容量，切换宽栏并保留整图');
      use('reflow','summary.list','容纳完整文稿','回收展示空间，正文优先','静态参考 05');
      extra=[];
    }
    if (!choice || pics.length>4 || missing.length || (choice.variant!=='reflow' && pics.length && !/^(?:concept|work|detail|scene|lineup)\./u.test(choice.variant))) {
      fallback.push('沿用兼容版式，需复核图文容量');
      choice=pick('compat',null,'保留原稿','不强行套入图文版式','原版式库'); extra=[];
    }
    if (missing.length) {
      choice=pick('reflow','summary.list','展示可用原文','指定原图缺失，保留待补说明','原版式库');
    }
    if (p.template?.type && ![choice.variant,choice.template].includes(p.template.type))
      fallback.push('原稿模板 '+p.template.type+' 与本页材料不适配，采用实际页型');
    const focus=stock.get(p.editorial?.focus);
    const chosen=focus && !pics.length && !missing.length ? [focus] : [...pics,...extra];
    return {number:p.number,role:p.role,...choice,side,letter,missing,series:series || undefined,
      assetIds:chosen.map(f=>f.id),textUnits:Math.ceil(length),fallback_reason:fallback.join('。'),
      starts:p.role==='contents'?points.map((s,i)=>plan.pages.find(t=>t.chapter===(chapters.includes(s)?s:chapters[i]))?.number):undefined};
  });
  directBook(profile,decisions,candidates);
  return {profile,stock,decisions};
}


// Crop in source coordinates, shared by the HTML clipping window and PowerPoint srcRect.
export function detailCrop(asset, aspect, widthFraction=1, anchorX=.5, anchorY=.5) {
  const {top,bottom} = asset.band;
  const width = Math.min(widthFraction,(bottom-top)*aspect/ratio(asset));
  const height = width*ratio(asset)/aspect;
  return {left:(1-width)*anchorX,top:top+(bottom-top-height)*anchorY,width,height};
}

// Calculate complete line sets before committing any breaks. Keep short quoted
// names, numeric units and brand names together. Prefer existing punctuation
// and constrain ragged endings without adding a line to the layout.
export async function typeset() {
  await document.fonts.ready;
  const canvas=document.createElement('canvas').getContext('2d');
  const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
  const failures=[];
  for (const slide of document.querySelectorAll('.slide')) {
    const cohorts=new Map(), records=[];
    for (const el of slide.querySelectorAll('[data-slot]')) {
      const st=getComputedStyle(el);
      const [limit,preferred,min,leading]=el.dataset.slot.split(',').map(Number);
      const width=parseFloat(st.width)-3;
      const original=el.dataset.content;
      const brand=el.dataset.brand;
      const group=el.dataset.group;
      const words=[];
      const atom=/地铁灯箱|户外广告牌|商场大屏|手机开屏|门店海报|电商首图|主视觉|小红书|茶饮|饮品|月饼|瓶身|杯身|色彩|标题|新中式|商场|开屏|灯箱|「[^「」]{1,10}」|《[^《》]{1,12}》|“[^“”]{1,9}”|(?:约|超|近)?\d+(?:\.\d+)?(?:个百分点|万家|亿元|万元|个月|[%％亿万年件元天秒糖])/gu;
      const add=t=>{
        if(words.length && (/^[，、。：；？！,.:;?!’”）】》」%…\s]/u.test(t) ||
          /[（《“「【]$/u.test(words.at(-1)))) words[words.length-1]+=t;
        else words.push(t);
      };
      const segment=t=>{ for(const v of segmenter.segment(t)) add(v.segment); };
      const fragments=brand?original.split(brand):[original];
      for (const [i,part] of fragments.entries()) {
        if(i) add(brand);
        let cursor=0;
        for (const hit of part.matchAll(atom)) {
          segment(part.slice(cursor,hit.index));
          add(hit[0]);
          cursor=hit.index+hit[0].length;
        }
        segment(part.slice(cursor));
      }
      const fit=max=>{
        for(let size=max;size>=min;size--) {
          canvas.font=st.fontWeight+' '+size+'px '+st.fontFamily;
          const measure=s=>canvas.measureText(s).width;
          const maxLines=Math.floor((limit+.5)/(size*leading));
          if(!maxLines) continue;
          if(measure(original)<=width) return {size,lines:[original]};
          if(maxLines===1) continue;
          const n=words.length;
          // Compute the minimum possible number of lines first.
          const lineEnds=[];
          let start=0;
          while (start<n) {
            let end=start, line='';
            while(end<n && measure(line+words[end])<=width) line+=words[end++];
            if(end===start) break;
            lineEnds.push(end);
            start=end;
          }
          if(start<n || lineEnds.length>maxLines) continue;
          const total=lineEnds.length;
          if(total===1) return {size,lines:[original]};
          const title=size>=31 || st.textAlign==='center';
          const ideal=measure(original)/total;
          let frontier=new Map([[0,{cost:0,lines:[]}]]);
          for(let row=0;row<total;row++){
            const next=new Map(), last=row===total-1;
            for(const [i,prev] of frontier) {
              let s='';
              for(let j=i+1;j<=lineEnds[row];j++) {
                s+=words[j-1];
                if(last && j<n) continue;
                const w=measure(s);
                if(w>width) break;
                const a=s.trimEnd(), b=words[j] || '';
                const strong=/[，。：；！？]/u.test(a.at(-1));
                const soft=/[、”」》]/u.test(a.at(-1)) || /^[“「《]/u.test(b);
                const awkward=/[的将把向以让于或和与及从在被为而]$/u.test(a) || /^[的了着+×·]/u.test(b);
                const target=title?ideal:last?Math.min(width*.82,ideal):Math.min(width,ideal+size*1.1);
                const rag=((w-target)/size)**2;
                const cost=prev.cost + rag*(title ? .95 : last ? .12 : .28)
                  + (w<Math.min(width*.34,ideal*.60) ? 72 : 0)
                  + (last?0:awkward?26:strong?-22:soft?-8:0);
                if(!next.has(j) || cost<next.get(j).cost) next.set(j,{cost,lines:[...prev.lines,s]});
              }
            }
            frontier=next;
          }
          if(frontier.has(n))return {size,lines:frontier.get(n).lines};
        }
      };
      const result=fit(preferred);
      if(!result){
        failures.push({page:Number(slide.dataset.page),text:original.slice(0,18)});
        continue;
      }
      if(group)cohorts.set(group,Math.min(result.size,cohorts.get(group) ?? Infinity));
      records.push({el,limit,leading,fit,result,group});
    }
    for(const {el,limit,leading,fit,result,group} of records) {
      const sibling=cohorts.get(group);
      const {size,lines}=sibling && sibling<result.size?fit(sibling) || result:result;
      el.style.fontSize=size+'px';
      el.textContent=lines.join('\n');
      if (el.dataset.alignY==='center') el.style.top=(Number(el.dataset.origin)+(limit-lines.length*leading*size)/2)+'px';
    }
  }
  return failures;
}


const safe=value=>String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replace(/\s+/gu,' ').trim();
const bounds=(x,y,w,h)=>'position:absolute;left:'+x+'px;top:'+y+'px;width:'+w+'px;'+(h?'height:'+h+'px;':'');
const splitLead=s=>s.match(/^([^：]{2,22}：)(.+)$/u)?.slice(1) || ['',s];

export function composePage(page, d, art, imageByName, chartSpecs, index) {
  const {profile:P,stock}=art;
  const {variant,letter}=d;
  d.frames=[];
  const points=page.points || [];
  const assets=d.assetIds.map(id=>stock.get(id)), f=assets[0];
  const section=letter?'方案 '+letter:page.label;
  const pieces=[];
  const {paper,ink,dark,accent,face,brand}=P;
  const light='#FFF9ED';
  let bg=paper;
  const source=(page.sources || []).map(s=>s.source).filter(Boolean).join('　/　');
  const text=(value,x,y,w,h,size,opts={})=>{
    if (!value) return;
    const {font='',weight=400,color=ink,align='left',lead=size>=36?1.24:1.44,
      min=Math.min(size,size>=36?29:size>=18?17:13),middle=false}=opts;
    const content=safe(value);
    pieces.push('<div data-ppt="text" class="'+font+'" data-slot="'+[h,size,min,lead].join(',')+
      '" data-group="'+safe(opts.group)+'" data-brand="'+safe(brand)+'" data-align-y="'+(middle?'center':'top')+'" data-origin="'+y+'" data-content="'+content+
      '" style="'+bounds(x,y,w)+'font-size:'+size+'px;line-height:'+lead+';white-space:pre;text-align:'+align+
      ';font-weight:'+weight+';color:'+color+'">'+content+'</div>');
  };
  const heading=(value,x,y,w,h,size,opts={})=>
    text(value,x,y,w,h,size,{font:face,weight:face==='serif'?600:700,...opts});
  const line=(x,y,w,color='#D1C9BC')=>
    pieces.push('<div data-ppt="line" style="'+bounds(x,y,w,1)+'background:'+color+'"></div>');
  const image=(asset,x,y,w,h,crop)=>{
    const img=imageByName.get(asset.name);
    const style=bounds(x,y,w,h);
    const payload=' data-ppt="img" data-asset="'+safe(img.id)+'" src="'+img.data+'" alt="'+safe(img.alt || img.id)+'"';
    if (crop) {
      const cw=w/crop.width,ch=h/crop.height;
      pieces.push('<div style="'+style+'overflow:hidden;'+(crop.mask?'border-radius:50%':'')+'"><img'+payload+' data-window="1" style="'+
        bounds(-cw*crop.left,-ch*crop.top,cw,ch)+'object-fit:contain"/></div>');
    } else pieces.push('<img'+payload+' style="'+style+'object-fit:contain"/>');
    (d.frames ||= []).push({id:asset.id,source:asset.name,sha256:asset.sha256,dimensions:[asset.width,asset.height],
      policy:crop?'detail':'contain',...(crop && {crop,reason:asset.band.evidence})});
  };
  const tag=(x=64,y=42,color=accent,caption=section,w=750)=>
    text([brand,caption].filter(Boolean).join('　 /　 '),x,y,w,32,17,{weight:600,color});
  const number=(x=1106,color=accent)=>text(two(page.number),x,42,108,28,16,{align:'right',font:'mono',color});
  const title=(value=page.title)=>{tag();number();heading(value,62,89,1156,113,units(value)>25?41:47);};
  const note=(x=64,w=1152)=>{
    if (source) text(source,x,648,w,57,14,{color:'#5C594E',lead:1.32,min:13});
  };
  const stacked=(list,x,y,w,h,ratio=1)=>{
    const step=h/list.length;
    list.forEach((point,i)=>{
      const [label,body]=splitLead(point);
      const top=y+i*step;
      if (i) line(x,top-11,w);
      if (label) text(label,x,top,w,33,21*ratio,{weight:600,color:accent});
      text(body,x,top+(label?36:0),w,step-(label?55:20),22*ratio,{middle:!label});
    });
  };

  const paint=(x,y,w,h,color)=>pieces.push('<div data-ppt="shape" style="'+bounds(x,y,w,h)+'background:'+color+'"></div>');
  const veil=(x,y,w,h,kind)=>{
    const css={sweep:'90deg,#10120F,rgba(16,18,15,.91) 12%,rgba(16,18,15,0) 58%',
      screen:'180deg,rgba(16,18,15,.67),rgba(16,18,15,.81)',
      floor:'180deg,rgba(16,18,15,0) 20%,rgba(16,18,15,.83) 65%,#10120F'}[kind];
    pieces.push('<div data-ppt="shape" data-veil="'+kind+'" style="'+bounds(x,y,w,h)+'background:linear-gradient('+css+')"></div>');
  };
  delete d.readingOrder;
  const drawing={page,d,profile:P,assets,heading,text,line,paint,image,detailCrop,veil,tag,number,note,source};
  const directed=composeStage(drawing) || (!page.editorial?.layout && composeReading(drawing)) || directPage(drawing);
  if (directed) return '<section class="slide" data-page="'+page.number+'" style="background:'+directed+'">'+pieces.join('')+'</section>';
  if (variant==='reflow') {
    tag(64,42,accent,page.label);number();
    heading(page.title,62,89,1156,115,39,{min:26});
    const col=assets.length ? 693 : 1152;
    text(points.join('　　'),64,224,col,400,24,{lead:1.5,min:18});
    assets.forEach((a,i)=>{
      const n=assets.length>2?2:1;
      const w=431/n, h=392/Math.ceil(assets.length/n);
      image(a,780+(i%n)*w,216+Math.floor(i/n)*h,w-12,h-12);
    });
    if (d.missing.length) text('待补原图　'+d.missing.join('、'),64,613,1140,31,17,{color:accent});
    note();
  } else if (variant.startsWith('cover.')) {
    const isProduct=f && !f.band;
    const split=f ? (isProduct?485:515) : 1216;
    const w=split-100;
    if (f?.band) image(f,split,0,1280-split,720,detailCrop(f,(1280-split)/720));
    else if (f) {
      const height=Math.min(720,(1280-split)/ratio(f));
      image(f,split,(720-height)/2,1280-split,height);
    }
    const subject=brand ? page.title.slice(brand.length).trimStart() : page.title;
    const topic=subject.replace(/^·\s*/u,'');
    const separator=subject.includes('·') && topic!==subject ? '·　':'';
    if (brand) heading(brand,55,146,w+20,247,brand.length<=3?164:106,{middle:true,color:f?.ink || ink});
    heading(separator+topic,64,brand?407:144,w,brand?138:316,brand?33:78,{middle:!brand,weight:500,min:23});
    const detail=points.join('　').split(/(?=\s·\s面向)/u);
    if (detail.length===2) {
      text(detail[0],64,568,w,51,22,{color:accent,weight:500});
      text(detail[1],64,617,w,51,17,{color:accent});
    } else text(points.join('　'),64,557,w,122,19,{color:accent});
  } else if (variant==='contents.folio') {
    bg=dark;
    heading(page.title,60,66,377,190,106,{color:light});
    text(brand,65,607,310,54,27,{color:light});
    const step=526/points.length;
    points.forEach((pt,k)=>{
      const y=89+k*step;
      if (k) line(453,y,757,'#647169');
      text(two(k+1),453,y,70,step,18,{font:'mono',middle:true,color:'#E1BD90'});
      heading(pt,532,y,569,step,37,{color:light,middle:true,weight:500,min:21});
      text(d.starts[k]?two(d.starts[k]):'',1110,y,100,step,19,{font:'mono',middle:true,align:'right',color:light});
    });
  } else if (variant==='index.lead' || variant==='insight.detail') {
    const detail=variant==='insight.detail';
    if (detail) image(f,0,0,478,720,detailCrop(f,478/720,.78,f.band.top>.45 ? .06 : .72,.78));
    if (detail) {
      tag(538); number(); heading(page.title,537,93,676,119,39);
      stacked(points,540,234,676,440,.91);
    } else {
      tag(); number();
      heading(page.title,61,144,502,395,60,{middle:true});
      stacked(points,623,119,585,505,1.03);
    }
    note();
  } else if (variant==='evidence.chart') {
    const clauses=page.title.match(/^(.{5,22}?[，：])(.{5,22})$/u);
    if (clauses) {
      tag(); number();
      text(clauses[1],63,92,1115,48,25,{weight:600,color:accent});
      heading(clauses[2],60,139,1156,77,53);
    } else title();
    const {labels,values,group}=d.series;
    const box={x:62,y:311,w:489,h:284,labels,values,color:dark.slice(1),maxVal:100};
    chartSpecs.set(index,box);
    text(group,64,247,480,47,25,{weight:600});
    // Browser-only equivalent of the editable chart and embedded spreadsheet.
    labels.forEach((name,i)=>{
      const row=box.h/labels.length;
      const pos=box.y+i*row+(row-25)/2;
      const bar=values[i]*2.78;
      pieces.push('<div style="'+bounds(box.x,pos,155,28)+'font-size:19px">'+safe(name)+'</div>'+
        '<div style="'+bounds(box.x+156,pos,bar,24)+'background:'+dark+'"></div>'+
        '<div style="'+bounds(box.x+167+bar,pos-1,70,30)+'font-size:20px">'+values[i]+'%</div>');
    });
    const step=403/points.length;
    if(page.editorial?.layout==='chart') {
      points.forEach((s,i)=>text(s,651,299+i*128,548,points.length===1?222:110,i?25:33,{color:i?accent:ink,weight:i?400:600,min:18}));
    } else
    points.forEach((point,i)=>{
      const [label,body]=splitLead(point), y=239+i*step;
      text(label,590,y,625,32,21,{weight:600,color:ink,group:'evidence-head'});
      text(body,590,y+35,625,step-36,20,{color:'#514F47',lead:1.40,group:'evidence-body',min:18});
    });
    note();
  } else if (variant==='evidence.read' || variant==='evidence.lead') {
    title();
    const [lead,...others]=points;
    // Unstructured evidence remains a sentence. Never lift a bare number out of a range.
    const [topic,statement]=splitLead(lead || '');
    if (topic) text(topic,64,224,480,70,25,{color:accent,weight:600});
    heading(statement,61,topic?305:220,481,topic?263:345,33,{weight:500,min:20});
    stacked(others,619,212,590,388);
    if (page.imageNote?.includes('待补')) text(page.imageNote,64,588,1130,46,17,{color:accent});
    note();
  } else if (variant==='index.rows') {
    title();
    const step=(source?423:474)/points.length;
    points.forEach((pt,i)=>{
      const y=188+i*step;
      const [label,body]=splitLead(pt);
      line(64,y,1152);
      text(two(i+1),64,y,90,step,25,{font:'mono',color:accent,middle:true});
      if (label) heading(label,174,y,300,step,28,{middle:true,min:19});
      text(body,label?502:176,y,label?707:1035,step,24,{middle:true});
    });
    note();
  } else if (variant==='statement.pause' || variant==='closing.echo') {
    bg=dark;
    const closing=variant==='closing.echo';
    if (!closing) tag(66,54,'#E4C99D');
    else if (brand) heading(brand,64,52,700,85,43,{color:light});
    heading(page.title,62,155,1135,347,units(page.title)<15?94:73,{color:light,middle:true});
    text(points.join('　'),65,531,1146,146,22,{color:'#E4C99D'});
  } else if (variant==='overview.strip' || variant.startsWith('lineup.')) {
    const strip=variant==='overview.strip';
    const comparison = page.role==='compare';
    if (comparison) {
      heading(page.title,62,35,1110,80,43);
      number();
    } else title();
    const tail=points.slice(assets.length).join('　');
    const mixed=variant==='lineup.mixed';
    const weights=assets.map(a=>mixed?Math.max(.97,Math.min(1.6,ratio(a))):1);
    const gap=32, sum=weights.reduce((a,b)=>a+b,0);
    let x=64;
    const start=comparison?122:175;
    const h=strip?183:comparison?(tail?340:400):(tail?251:330);
    assets.forEach((a,i)=>{
      const w=weights[i]/sum*(1152-gap*(assets.length-1));
      const crop=strip && a.band?detailCrop(a,w/h,1,.5,a.band.top>.45 ? .91 : .44):undefined;
      image(a,x,start,w,h,crop);
      const y=start+h+12;
      const key=strip || page.role==='peers'?splitLead(points[i]):[a.direction && comparison ? String.fromCharCode(65+i)+'　'+a.direction:'',points[i]];
      if (key[0]) heading(key[0],x,y,w,43,strip?29:24,{align:comparison?'center':'left',min:18,group:'caption'});
      text(key[1],x,y+(key[0]?49:0),w,(tail?(comparison?608:strip?566:586):comparison?682:640)-y-(key[0]?49:0),strip?21:20,
        {align:comparison?'center':'left',min:17,lead:1.4,group:'caption-body'});
      x+=w+gap;
    });
    if (tail && comparison) {
      pieces.push('<div data-ppt="shape" style="'+bounds(0,612,1280,108)+'background:'+dark+'"></div>');
      text(tail,65,616,1150,95,22,{color:light,align:'center',middle:true,lead:1.48});
    } else if (tail) {
      line(64,strip?571:586,1152);
      text(tail,64,strip?593:595,1152,strip?86:66,strip?25:21,{color:accent,weight:600,
        middle:true,min:17,lead:1.32});
      if (source) text(source,64,671,1150,39,14,{color:'#5C594E',lead:1.3});
    }
    if (source && !tail && !comparison) note();
  } else if (variant.startsWith('concept.')) {
    const left=d.side==='左';
    const ix=left?0:728, x=left?610:61;
    const cropped=variant==='concept.detail';
    if (cropped) image(f,ix,0,552,720,detailCrop(f,552/720,.55,.95,.06));
    else image(f,ix+36,44,480,632);
    tag(x,47,accent,[section,f.direction!==page.title?f.direction:''].filter(Boolean).join('　'),611);
    const main=points.find(t=>/^主标\s*·/u.test(t)), sub=points.find(t=>/^副标\s*·/u.test(t));
    const details=points.filter(t=>t!==main && t!==sub);
    if (main && main.endsWith(page.title)) {
      text(main.slice(0,-page.title.length),x,154,610,34,18,{color:accent});
      heading(page.title,x-3,194,613,148,61);
    } else {
      heading(page.title,x-3,121,613,143,54);
      text(main,x,266,609,75,26,{weight:600});
    }
    text(sub,x,351,608,77,22,{weight:500});
    line(x,449,606);
    const step=203/Math.max(1,details.length);
    details.forEach((pt,i)=>text(pt,x,475+step*i,600,step-8,20,{lead:1.48}));
  } else if (variant.startsWith('work.')) {
    bg=f.paper;
    const wide=variant==='work.wide';
    const pair=variant==='work.diptych';
    const start=wide ? Math.max(252,1280-720*ratio(f)) : (pair ? 674 : Math.max(542,1218-680*ratio(f)));
    if (pair) {
      // The left detail is a close view, the complete approved work stays on the right.
      const tight=Boolean(f.seam) && f.band.top<.46;
      const crop=detailCrop(f,start/720,tight ? .407 : .57,tight ? .19 : .045,tight ? 0 : .84);
      image(f,0,0,start,720,crop);
      pieces.push('<div data-ppt="shape" data-veil="1" style="'+bounds(0,0,start,720)+
        'background:linear-gradient(180deg,rgba(13,15,10,.42),rgba(13,15,10,.04) 31%,rgba(13,15,10,.79) 79%,rgba(13,15,10,.89))"></div>');
      image(f,start+34,35,535,650);
    } else if (wide) image(f,start,0,1280-start,720);
    else image(f,start,30,1280-start-52,660);
    const c=pair?light:f.ink, w=start-95;
    tag(58,48,c,section,w);
    const display=f.direction && !wide ? f.direction : page.title;
    heading(display,54,wide?234:444,w,wide?211:132,wide?32:76,{color:c,middle:true});
    if (display!==page.title) text(page.title,59,585,w,67,22,{color:c});
    text(page.label,59,655,w,45,15,{color:c});
  } else if (variant.startsWith('detail.')) {
    bg=f.paper;
    if (f.band) image(f,588,0,692,720,detailCrop(f,692/720,.94,f.band.top>.53 ? .065 : .81,.5));
    else image(f,588,35,630,650);
    tag(58,42,accent,section+(f.band?'　 /　 作品局部':''),485);
    const [label,body]=splitLead(page.title);
    if (label) text(label,58,104,492,32,17,{color:accent});
    heading(body,55,label?145:98,488,112,39);
    stacked(points,58,289,481,407,.91);
  } else if (variant==='scene.lead') {
    const scene=assets.find(a=>a.role==='mockup'), alt=assets.find(a=>a!==scene);
    bg=P.dark;
    const start=ratio(alt)<.85?383:361;
    const col=start-74;
    tag(38,38,light,section,col);
    heading(scene.label || page.label,36,104,col,129,36,{color:light});
    const topic=page.title.split(/(?=\s·\s)/u);
    if (topic.length===2) {
      text(topic[0],38,235,col,56,19,{color:light});
      text(topic[1],38,296,col,46,16,{color:light});
    } else text(page.title,38,239,col,95,19,{color:light});
    image(alt,36,345,col,282);
    text(alt.label,38,648,col,47,16,{color:light});
    image(scene,start,0,1280-start,720);
  } else return null;
  return '<section class="slide" data-page="'+page.number+'" style="background:'+bg+'">'+pieces.join('')+'</section>';
}
