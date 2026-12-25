// A direction governs the whole book. The study is a projection of those same pages.
export const directions = [
  {id:'moon',name:'月窗',description:'纸白、宋体和圆形取景。让人先看材质与留白。',paper:'#F6F3E9',ink:'#252921',accent:'#953726',dark:'#343B31',face:'serif'},
  {id:'press',name:'醒目',description:'浓绿与青柠色，大字配近景。让人先记住产品。',paper:'#F6F8EC',ink:'#053F29',accent:'#0E5B38',dark:'#063922',face:'sans'},
  {id:'film',name:'夜映',description:'暗场、琥珀色和宽银幕。让人先进入使用场景。',paper:'#F1EDE4',ink:'#28221D',accent:'#845020',dark:'#121713',face:'serif'},
];

export function studyIndices(pages) {
  if (!pages.length) return [];
  const indices=[];
  const at=(role,n=0)=>pages.map((p,i)=>p.role===role?i:-1).filter(i=>i>=0).at(n);
  const add=i=>{ if (Number.isInteger(i) && i>=0 && !indices.includes(i) && indices.length<5) indices.push(i); };
  add(at('cover') ?? 0);
  add(at('strategy') ?? at('insight') ?? at('brief'));
  add(at('work') ?? at('direction'));
  add(at('breakdown',1) ?? at('breakdown') ?? at('direction',1) ?? at('execution'));
  add(at('application',1) ?? at('application') ?? at('compare'));
  for(const role of ['compare','peers','trend','close']) add(at(role));
  pages.forEach((_,i)=>add(i));
  // Check how a direction handles prose and business decisions as well as pictures.
  for(const i of [at('audience') ?? at('trend'),at('execution'),at('compare') ?? at('decision')]) {
    if(Number.isInteger(i) && !indices.includes(i)) indices.push(i);
  }
  // When a selected source page splits, show both beats in the same preview.
  for(const i of indices.slice()) {
    const src=pages[i].editorial;
    if(src?.total>1) pages.forEach((p,j)=>{
      if(p.editorial?.sourceNumber===src.sourceNumber && !indices.includes(j) && indices.length<12) indices.push(j);
    });
  }
  if(pages.some(p=>p.editorial?.task)) {
    for(const role of ['compare','decision','brief','peers']) {
      for(const [i,p] of pages.entries()) {
        if(p.role===role && !indices.includes(i) && indices.length<12) indices.push(i);
      }
    }
  }
  return indices.sort((a,b)=>a-b);
}

export function directBook(profile, decisions, candidates) {
  const route=directions.find(d=>d.id===profile.style);
  if (!route) return;
  const {paper,ink,accent,dark,face}=route;
  Object.assign(profile,{paper,ink,accent,dark,face,direction:route.name});
  const photos=candidates.filter(f=>f.band);
  const opener=profile.style==='press'
    ? photos.find(f=>!f.seam && f.band.top<.5) || photos.at(1) || photos[0]
    : photos.find(f=>f.seam) || photos[0];
  for(const d of decisions) {
    d.direction=route.name;
    if (opener && (d.variant==='cover.detail' || (d.role==='strategy' && d.variant==='statement.pause' && profile.style!=='press'))) d.assetIds=[opener.id];
  }
}

const short=s=>Array.from(s || '').length;
const folio=n=>String(n).padStart(2,'0');
const gold='#F0C88A', white='#FFFAEF', night='#10120F', lime='#D6FD41', green='#053D27';
const splitLabel=s=>s.match(/^(.{1,16}?[：:])(.+)$/u)?.slice(1) || ['',s];
const round={mask:'round'};

// Each placement produces editable text, original picture windows or native fills.
// Subject lines remain consecutive in document order for manuscript verification.
export function directPage({page,d,profile:P,assets,heading:H,text:T,line:L,paint,image:I,detailCrop:crop,veil}) {
  const style=P.style, moon=style==='moon', press=style==='press', film=style==='film';
  if (!(moon || press || film) || ['compat','reflow'].includes(d.variant)) return;
  const f=assets[0], pts=page.points || [], label=page.label, title=page.title;
  const {ink,paper,brand,accent}=P;
  const numeral=folio(page.number);
  const context=[brand,d.letter?'方案 '+d.letter:label].filter(Boolean).join('     /     ');
  const small=(s,x,y,w,color=ink,align='left')=>T(s,x,y,w,35,17,{color,align,weight:500});
  const type=(s,x,y,w,h,z,color=ink,o={})=>H(s,x,y,w,h,z,{color,lead:1.17,...o});
  const cap=(s,x,y,w,c=ink)=>T(s,x,y,w,33,16,{font:'mono',color:c,weight:500});
  const pic=(src,x,y,w,h,frac=1,ax=.5,ay=.5,circle=false)=>{
    if(!src.band) return I(src,x,y,w,h);
    const region=crop(src,w/h,frac,ax,ay);
    I(src,x,y,w,h,circle?{...region,...round}:region);
  };
  const run=(s,x,y,size,color=ink)=>{
    Array.from(s).filter(c=>c.trim()).forEach((c,i)=>type(c,x,y+i*size*1.06,size*1.31,size*1.27,size,color,{align:'center',min:size-1,weight:500}));
  };
  const split=title.match(/^(.{5,29}?[，,。；：])(.{3,})$/u);
  const mark=(color=ink)=>{
    small(context,57,40,686,color);
    cap(numeral,1180,41,57,color);
  };
  // A short, standalone title is a valid lockup. Do not infer a brand from it on other pages.
  const headline=brand || title;
  if (d.variant.startsWith('cover.') && f && headline && short(headline)<=6) {
    const subject=brand ? title.slice(brand.length).trim() : '';
    const intro=pts.join('　');
    if(moon) {
      // A standing title and a circular view share one optical centre.
      if(f.band) pic(f,70,67,563,563,1,.59,.38,true);
      else I(f,40,63,632,573);
      if(brand && short(headline)<=3) run(headline,936,133,short(headline)===3?125:162);
      else type(headline,775,133,444,318,short(headline)>4?78:95,ink,{middle:true});
      const plain=subject.replace(/^·\s*/u,'');
      if(subject!==plain) type('·',879,118,56,75,49,accent,{align:'center'});
      if(short(plain)<=14) run(plain,877,196,27,ink);
      else type(plain,711,517,460,101,29);
      small(intro,73,649,1115,ink);
      return paper;
    }
    if(press) {
      pic(f,616,0,664,720,1,.84,.02);
      small(label==='封面'?'01    /    '+(P.packaging?'包装设计':'主视觉设计'):label,41,38,520);
      L(44,86,524,green);
      type(headline,29,93,566,310,short(headline)<=2?249:158,green,{lead:1.1,middle:true});
      type(subject,43,446,528,113,42,green,{weight:700});
      T(intro,46,582,511,112,23,{weight:600,lead:1.62});
      return lime;
    }
    if(film){
      if(f.band) {
        pic(f,429,0,851,720,1,.5,.12);
        veil(428,0,852,720,'sweep');
      } else I(f,522,0,758,720);
      type(headline,64,203,515,220,short(headline)<4?158:97,white,{weight:500,middle:true});
      type(subject,76,432,488,115,32,gold,{weight:500});
      T(intro,78,603,492,86,18,{color:white});
      return night;
    }
  }
  if (d.variant==='statement.pause' && !pts.length && page.role==='strategy') {
    const first=split?.[1] || title, last=split?.[2] || '';
    const hinge=first.match(/^(.{3,14}?(?:凭|依靠|通过|看到|认出))(.{5,17})$/u);
    if(moon) {
      if(f) pic(f,835,165,363,363,.37,.21,0,true);
      small(context,78,69,540,accent);
      if(hinge) {
        type(hinge[1],76,201,701,79,42,ink,{weight:500});
        type(hinge[2],72,296,738,105,Math.min(67,Math.floor(724/short(hinge[2]))),ink);
      } else type(first,72,173,f?711:1076,244,54,ink,{lead:1.32,middle:true});
      type(last,75,433,f?714:1100,133,42,accent,{weight:500});
      cap(numeral,76,625,83);
      return paper;
    }
    if(press) {
      mark(lime);
      L(60,91,1161,lime);
      // Keep the supporting qualifier subordinate to the primary claim.
      if(hinge) {
        type(hinge[1],55,155,1160,85,48,white);
        type(hinge[2],47,247,1180,222,Math.min(136,Math.floor(1160/short(hinge[2]))),lime,{lead:1.16,middle:true});
      } else type(first,45,145,1179,302,94,lime,{lead:1.14,middle:true});
      type(last,55,512,1149,148,46,white);
      return green;
    }
    if(f && f.band) {
      pic(f,0,0,1280,720,.58,.28,.77);
      veil(0,0,1280,720,'screen');
    }
    mark(gold);
    if (hinge) {
      type(hinge[1],90,166,1100,91,41,white,{align:'center',weight:500});
      type(hinge[2],70,257,1140,141,Math.min(88,Math.floor(1120/short(hinge[2]))),gold,{align:'center',weight:500});
    } else type(first,90,170,1100,220,58,gold,{align:'center',middle:true,weight:500});
    type(last,91,430,1100,136,42,white,{align:'center',weight:500});
    return night;
  }
  if (d.variant.startsWith('work.') && f && !pts.length) {
    const name=f.direction || title, wide=f.width/f.height>1.14;
    if (wide){
      const c=film?white:ink;
      I(f,346,26,904,668);
      small(context,45,58,284,c);
      type(title,42,232,269,270,44,c);
      small(label,45,622,272,c);
      return film?night:press?lime:paper;
    }
    if(moon) {
      I(f,47,36,535,648);
      small(context,671,62,499,accent);
      if(f.band) pic(f,940,100,227,227,.36,f.seam ? .19 : .11,f.seam?0:.77,true);
      type(name,668,350,544,141,70,ink,{weight:500,middle:true});
      if(name!==title) T(title,674,515,498,78,22);
      L(675,602,493,'#ACAA9B');
      small(label,675,628,332,accent);cap(numeral,1133,628,58);
      return paper;
    }
    if(press){
      paint(665,0,615,720,green);
      I(f,706,42,532,636);
      small(context,53,46,558);
      L(55,103,548,green);
      const mid=Math.ceil(short(name)/2);
      if(short(name)>=4 && short(name)<=8){
        type(name.slice(0,mid),44,142,576,185,163,green,{lead:1.07});
        type(name.slice(mid),44,322,576,185,163,green,{lead:1.07});
      } else type(name,42,143,576,359,111,green);
      if (name!==title) T(title,55,540,553,80,24,{weight:600});
      small(label,54,647,392);cap(numeral,570,648,59);
      return lime;
    }
    if(f.band){
      pic(f,0,0,1280,720,.61,.035,.29);
      veil(0,0,1280,720,'screen');
    }
    I(f,404,28,472,664);
    small(context,42,48,343,gold);
    type(name,43,423,320,158,54,white,{middle:true});
    if(name!==title) T(title,45,588,312,88,18,{color:white});
    small(label,928,48,300,gold,'right');
    cap(numeral,1195,639,58,gold);
    return night;
  }
  if (d.variant.startsWith('detail.') && f && f.band && pts.length>0 && pts.length<=3) {
    const [prefix,claim]=splitLabel(title);
    if (moon){
      if (f.band.top>.45 && f.band.top<.52) {
        pic(f,643,65,423,423,.49,.20,.66,true);
        pic(f,1002,432,216,216,.325,.921,0,true);
      } else pic(f,683,97,535,535,1,f.band.top>.54 ? .1 : .81,.26,true);
      small(prefix || context,62,46,575,accent);
      type(claim,59,101,558,134,44,ink);
      pts.forEach((pt,i)=>{
        const [head,body]=splitLabel(pt);
        const y=266+131*i;
        T(head,64,y,554,34,20,{weight:600,color:accent});
        T(body,64,y+(head?35:0),540,head?83:118,19,{lead:1.42});
      });
      small('作品局部',702,620,225,accent,'center');
      return paper;
    }
    const dark=film, c=dark?white:green, spot=dark?gold:green;
    if(dark) {
      pic(f,0,0,1280,385,1,.5,.68);
      veil(0,0,1280,386,'floor');
      small(prefix || context,51,231,891,gold);
      type(claim,46,274,1189,97,49,white);
    } else {
      paint(0,0,1280,384,lime);
      small(prefix || context,45,40,458);
      type(claim,39,96,505,241,56,green,{middle:true});
      pic(f,576,0,704,384,.70,.01,.48);
    }
    const col=1150/pts.length;
    pts.forEach((pt,i)=>{
      const [head,body]=splitLabel(pt), x=51+col*i;
      if (press) type(folio(i+1),x,415,col-16,64,49,green);
      else L(x,428,col-39,'#98805E');
      T(head,x,dark?463:501,col-20,45,23,{weight:600,color:spot});
      T(body,x,dark?518:550,col-31,dark?161:148,20,{color:c,lead:1.48});
    });
    return dark?night:paper;
  }
  if (d.variant==='scene.lead') {
    const scene=assets.find(a=>a.role==='mockup'), alt=assets.find(a=>a!==scene);
    if(moon) {
      small(context,55,47,600,accent);
      cap(numeral,1184,47,62);
      type(title,52,102,1150,96,40);
      const land=alt.width/alt.height>1;
      if (land) {
        I(alt,53,223,561,374);I(scene,668,223,561,374);
        small(alt.label,53,622,531);small(scene.label,668,622,531);
      } else {
        I(alt,63,192,335,432);I(scene,467,192,743,432);
        small(alt.label,63,641,356);small(scene.label,467,641,704);
      }
      return paper;
    }
    if(press){
      I(scene,0,0,865,720);
      paint(865,0,415,720,lime);
      // Separate columns protect both edges of the composed mockup.
      small(context,914,46,332);
      type(scene.label || label,906,109,341,171,50,green);
      T(title,912,286,322,85,20,{weight:600});
      I(alt,912,388,319,215);
      small(alt.label,914,630,333);
      return lime;
    }
    I(scene,0,0,987,720);
    small(context,1007,63,239,gold);
    type(scene.label || label,1003,136,236,170,34,white);
    T(title,1008,312,224,118,17,{color:white});
    I(alt,1006,451,229,163);
    small(alt.label,1006,636,242,gold);
    return night;
  }
  if (d.variant.startsWith('concept.') && f && !page.imageSide && pts.length && pts.length<=4) {
    const x=d.side==='左' ? 610 : 57, ix=d.side==='左'?0:731;
    const c=film?white:ink;
    if(moon && f.band) pic(f,ix+43,122,470,470,.53,.97,.01,true);
    else if(f.band) pic(f,ix,0,549,720,.55,.95,.06);
    else I(f,ix+29,44,486,630);
    const copy=pts.filter(t=>/^(主标|副标)\s*·/u.test(t)), notes=pts.filter(t=>!copy.includes(t));
    const repeats=copy[0]?.endsWith(title);
    small(context,x,54,531,film?gold:accent);
    if (repeats) small(copy[0].slice(0,-title.length),x,121,481,film?gold:accent);
    type(title,x-3,165,615,142,press?65:56,c,{middle:true});
    const lead=(repeats?copy.slice(1):copy).join('　');
    T(lead,x,333,604,101,22,{color:film?gold:c,weight:500});
    L(x,449,593,film?'#AD8955':accent);
    const step=197/Math.max(notes.length,1);
    notes.forEach((pt,i)=>T(pt,x,476+i*step,593,step-7,20,{color:c}));
    return film?night:press?lime:paper;
  }
  if (d.variant==='closing.echo'){
    if(moon) {
      small(brand,71,58,657,accent);
      type(title,90,190,1100,250,65,ink,{align:'center',middle:true,weight:500});
      T(pts.join('　'),120,505,1040,110,23,{align:'center',color:accent});
      return paper;
    }
    const c=film?white:green;
    small(brand,64,58,782,c);
    type(title,57,172,1163,300,press?98:73,c,{middle:true});
    T(pts.join('　'),65,551,1139,130,23,{color:film?gold:green});
    return film?night:lime;
  }
}