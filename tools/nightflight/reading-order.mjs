// Arrange contiguous phrases from the current manuscript. Never create a claim
// from the size of a number or a slide's position in a particular deck.
const pair=(s,pattern)=>s?.match(pattern)?.slice(1);
const labelPair=s=>pair(s,/^([^：:\n]{2,19}[：:])(.+)$/u) || ['',s];
const topicPair=s=>pair(s,/^(.{4,19}?[，：])(.{6,25})$/u) || ['',s];
const count=s=>Array.from(s || '').length;

export function readingPlan(page,d) {
  const title=page.title, pts=page.points ?? [];
  const rows=pts.map(labelPair);
  const split=topicPair(title);
  const hasLabels=rows.length>0 && rows.every(([label])=>label);
  if (d.variant==='compat' || d.variant==='reflow') return;
  if (d.variant==='index.lead' && hasLabels && rows.length<=4)
    return {type:'argument',split,rows};
  if (d.variant==='evidence.lead' && hasLabels && rows.length>=2 && rows.length<=4 && !page.imageNote?.includes('待补')) {
    // One occurrence of the statistic. Keep any scope/time qualifier next to it.
    const metric=pair(rows[0][1],/^([^，。；：%]{0,12}?)((?:约|近|超|超过|不足|逾|低于|高于)?\d+(?:\.\d+)?[%％])([^，；。]{3,22}[，；。]?)(.*)$/u);
    if (metric && count(metric[2])<=16 && count(metric[3])<=39 &&
        !/[-+至到～~—/＜＞<>≤≥]\s*$/u.test(metric[0]) &&
        !/[%％]/u.test(metric[2]) && !/^\s*(?:至|到|[-—～~/]|以上|以下|左右|上下)/u.test(metric[2]))
      return {type:'evidence',split,metric,rows};
  }
  if (d.variant==='index.rows' && page.role==='execution' && hasLabels && rows.length<=4) {
    const parts=pair(title,/^(.{4,19}?[，：](?:确保|做到|让)?)((?:远看|远处|先看|先).{2,13}[、，])(.{4,15})$/u);
    return {type:'principles',split:parts || split,rows};
  }
  if (d.variant==='index.rows' && page.role==='decision' && hasLabels && rows.length===3)
    return {type:'actions',rows};
  if (d.variant==='detail.study' && !page.sources?.length && rows.length===3 && hasLabels && rows.every(r=>count(r[0])<=13))
    return {type:'detail',split:labelPair(title),rows};
  if (d.variant.startsWith('lineup.') && page.role==='compare' && d.assetIds.length===3 && rows.length===4) {
    const [label,body]=rows[3];
    // Never detach a recommendation from the condition under which it applies.
    const parts=pair(body,/^((?:若|如|当|以|针对|面向)[^，；]{3,23}，)([^；]{2,24}；)((?:若|如|当|以|针对|面向)[^，；]{3,23}，)(.{3,28})$/u);
    if (parts && !page.sources?.length) return {type:'recommendation',label,parts,rows};
  }
  if (d.variant==='insight.detail' && rows.length>=3 && rows.length<=4 && hasLabels &&
      /机会|结论|建议|启示|关键|落点/u.test(rows.at(-1)[0])) return {type:'synthesis',rows};
  if (d.variant.startsWith('concept.') && !page.sources?.length && pts.length>=3 && pts.length<=4 &&
      pts[0].endsWith(title) && /^主标\s*·/u.test(pts[0]) && /^副标\s*·/u.test(pts[1]) &&
      rows.slice(2).every(([head])=>head)) return {type:'copy',rows};
}

// Continuous typography. The primary phrase, evidence blocks and reference line
// each have a different job. The same hierarchy is used in all three outputs.
export function composeReading({page,d,profile:P,assets,heading:H,text:T,line:L,paint,image:I,detailCrop:crop,veil,tag,number,note,source}) {
  const plan=readingPlan(page,d);
  if (!plan) return;
  const {type,split,rows}=plan;
  const {ink,paper,accent,style,brand}=P;
  const film=style==='film', press=style==='press', moon=style==='moon';
  const dark=film?'#111511':P.dark, gold='#F1C890', lime='#D7FC46';
  const cream='#FCF8EC', mute='#514F47', hint='#DAD9CD';
  const lightAccent=film?gold:press?lime:'#EED3A9';
  const f=assets[0];
  d.readingOrder=type;
  const head=(s,x,y,w,h,z,color=ink,opts={})=>H(s,x,y,w,h,z,{color,lead:1.20,min:Math.max(22,z*.70|0),...opts});
  const body=(s,x,y,w,h,z=21,color=mute,opts={})=>T(s,x,y,w,h,z,{color,min:18,lead:1.48,...opts});
  const cap=(s,x,y,w,h,z,color=accent)=>T(s,x,y,w,h,z,{color,min:16,weight:600,lead:1.26});
  const no=(x,y,i,color=accent)=>T(String(i).padStart(2,'0'),x,y,52,32,16,{font:'mono',color});
  const meta=(color=accent)=>{tag(64,39,color);number(1108,color);};
  const blocks=(list,x,y,w,h,opts={})=>{
    const {night=false,numbered=false}=opts;
    const step=h/list.length;
    const offset=numbered?59:0;
    const titleSize=step>=156?29:26, size=step>=156?22:21;
    list.forEach(([k,v],i)=>{
      const top=Math.round(y+i*step);
      if (numbered) no(x,top+6,i+1,night?lightAccent:accent);
      cap(k,x+offset,top,w-offset,40,titleSize,night?cream:ink);
      body(v,x+offset,top+46,w-offset,step-57,size,night?hint:mute,{group:'reason'});
    });
  };
  if (type==='argument') {
    meta();
    const [intro,claim]=split;
    const pivot=brand && claim.indexOf(brand);
    const cut=pivot>=4 && count(claim.slice(pivot))>=4 && count(claim.slice(pivot))<=12;
    cap(intro,64,202,492,75,29);
    if (cut) {
      head(claim.slice(0,pivot),60,279,514,83,54);
      head(claim.slice(pivot),60,361,520,153,62,accent);
    } else head(claim,61,intro?276:168,518,intro?300:385,61,ink,{middle:!intro});
    blocks(rows,635,117,582,source?524:552);
    note();
    return paper;
  }
  if (type==='evidence') {
    const [intro,claim]=split, [scope,value,subject,tail]=plan.metric;
    meta();
    cap(intro,64,89,1110,36,24);
    head(claim,60,intro?136:90,1155,intro?85:128,56);
    L(64,236,1152,'#B7B2A4');
    cap(rows[0][0],64,270,480,44,25,ink);
    body(scope,64,316,470,42,22);
    head(value,58,377,495,111,94,accent,{lead:1.08});
    cap(subject,64,496,506,47,26,ink);
    body(tail,64,548,485,92,21);
    blocks(rows.slice(1),606,266,612,380);
    note();
    return paper;
  }
  if (type==='principles') {
    const night=(film||press) && !source;
    const color=night?cream:ink, spot=night?lightAccent:accent;
    meta(spot);
    const [intro,first,second]=split;
    cap(intro,64,180,482,78,25,spot);
    if(second) {
      head(first,59,261,540,109,74,color);
      head(second,59,367,540,164,74,spot);
    } else head(first,60,intro?265:147,515,332,60,color);
    blocks(rows,606,105,610,source?538:578,{numbered:true,night});
    note();
    return night?dark:paper;
  }
  if (type==='actions') {
    meta();
    const titleParts=pair(page.title,/^(.{4,15}?后(?:的)?)(.{5,20})$/u);
    if (titleParts) {
      cap(titleParts[0],65,102,972,52,26);
      head(titleParts[1],60,162,1150,102,68);
    } else head(page.title,61,108,1155,145,55);
    rows.forEach(([k,v],i)=>{
      const x=64+396*i;
      no(x,354,i+1);
      L(x,397,358,'#ABA899');
      head(k,x-2,427,359,66,34,ink);
      body(v,x,511,357,source?125:161,22,mute,{group:'action'});
    });
    note();
    return paper;
  }
  if (type==='synthesis') {
    const x=518;
    I(f,0,0,455,720,crop(f,455/720,.79,f.band.top>.45 ? .06 : .73,.77));
    tag(x,39); number();
    const change=pair(page.title,/^(从.{2,19}?(?:升级为|转向|走向|到))(.{4,21})$/u);
    if(change) {
      cap(change[0],x,92,687,50,24);
      head(change[1],x-3,144,704,84,47);
    } else head(page.title,x-3,94,694,125,42);
    const step=(source?275:300)/(rows.length-1);
    rows.slice(0,-1).forEach(([k,v],i)=>{
      const top=239+i*step;
      cap(k,x,top,165,66,22,ink);
      body(v,x+170,top,530,step-8,20);
    });
    const y=source?514:544;
    L(x,y,697,accent);
    const [k,v]=rows.at(-1);
    cap(k,x,y+20,160,54,23);
    body(v,x+170,y+16,526,110,24,ink,{weight:600,lead:1.4});
    note(x,695);
    return paper;
  }

  if (type==='recommendation') {
    const [a,b,c,e]=plan.parts;
    // Put the actual choice first. Each condition stays in its own column.
    const night=film;
    const color=night?cream:ink, spot=night?gold:accent;
    T(page.title,64,34,830,40,20,{weight:500,color:night?hint:mute});
    number(1108,spot);
    cap(plan.label,64,92,248,55,21,spot);
    const answer=(goal,pick,x,w)=>{
      body(goal,x,88,w,48,25,night?hint:mute,{weight:500});
      const clauses=pair(pick,/^(首选方案\s*[A-Z])((?:并|，|、|（).+)$/u);
      if (clauses) {
        head(clauses[0],x-3,133,w,86,58,color);
        body(clauses[1],x,217,w,55,21,spot,{weight:500});
      } else head(pick,x-2,132,w,124,36,color);
    };
    answer(a,b,265,395);
    answer(c,e,720,493);
    L(64,278,1152,night?'#656155':'#B7B2A4');
    assets.forEach((a,i)=>{
      const x=64+394*i;
      const width=364, height=242;
      I(a,x,311,width,height);
      const name=[String.fromCharCode(65+i),a.direction].filter(Boolean).join('　');
      T(name,x,569,width,43,24,{weight:600,color,align:'center'});
      body(page.points[i],x,614,width,91,19,night?hint:mute,{lead:1.44,align:'center',group:'option'});
    });
    return night?dark:paper;
  }
  if (type==='detail') {
    const [section,claim]=split;
    const halves=pair(claim,/^(.{4,11})(与.{4,11})$/u);
    const night=film;
    const color=night?cream:ink, spot=night?gold:accent;
    if (moon) {
      number();
      I(f,694,145,452,452,{...crop(f,1,.93,1,0),mask:'round'});
    } else if (press) {
      paint(0,0,588,284,lime);
      I(f,0,284,588,436,crop(f,588/436,1,.66,.24));
    } else {
      const view=crop(f,588/720,.90,f.seam ? .34 : .87,.36);
      I(f,0,0,588,720,view);
      if (film) veil(0,0,588,720,'floor');
      else paint(0,0,588,284,paper);
    }
    const tx=moon?61:51;
    const y=moon?48:film?454:45;
    cap(section || page.label,tx,y,490,42,20,spot);
    if(halves) {
      head(halves[0],tx-3,y+56,503,83,59,color);
      head(halves[1],tx-2,y+143,508,92,40,color,{weight:500});
    } else head(claim,tx-3,y+52,493,168,48,color);
    if (moon) {
      blocks(rows,63,315,562,391);
    } else {
      const start=652;
      tag(start,47,spot,f.direction || page.label,475);
      number(1108,spot);
      blocks(rows,start,126,565,551,{night});
    }
    return night?dark:paper;
  }
  if (type==='copy') {
    const left=d.side==='左';
    const x=left?606:64, ix=left?0:753;
    const night=film && !source;
    const color=night?cream:ink, spot=night?gold:accent;
    if(d.variant==='concept.whole' || !f.band) I(f,ix+33,47,461,625);
    else if(moon) I(f,ix+37,132,453,453,{...crop(f,1,.58,.92,.14),mask:'round'});
    else I(f,ix,0,527,720,crop(f,527/720,.57,.97,.09));
    tag(x,44,spot,[d.letter?'方案 '+d.letter:page.label,f.direction].filter(Boolean).join('　'),605);
    const k=page.points[0].slice(0,-page.title.length);
    cap(k,x,135,280,35,18,spot);
    head(page.title,x-4,182,623,122,60,color);
    body(page.points[1],x,306,603,96,24,color,{weight:500});
    L(x,420,595,night?'#726C5B':'#ADA799');
    rows.slice(2).forEach(([k,v],i)=>{
      const y=451+110*i;
      cap(k,x,y,134,75,20,spot);
      body(v,x+132,y-3,477,99,20,night?hint:mute);
    });
    return night?dark:press?lime:paper;
  }
}
