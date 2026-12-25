// The same text hierarchy is used for previews, slide images and editable export.
import {composeCreative} from './creative-layout.mjs';
import {composeTalk} from './talk-layout.mjs';
export function composeStage(drawing) {
  const {page,d,profile:P,assets,heading:H,text:T,image:I,detailCrop:crop,veil,number,tag,source,note}=drawing;
  const {layout}=page.editorial || {};
  if(!layout || ['compat','reflow'].includes(d.variant)) return;
  const {ink,paper,accent,dark,style}=P;
  const press=style==='press', moon=style==='moon', film=style==='film';
  const {title,points:pts}=page;
  const photo=assets[0], light='#FFF9ED', gold='#F0C88A', lime='#D6FD41';
  const caption=d.letter ? '方案 '+d.letter : page.label;
  const mark=(color=accent)=>{tag(68,47,color,caption);number(1104,color);};
  const length=s=>Array.from(s).length;
  const writing=(color=ink)=>({color,weight:press?700:500,lead:1.22});
  d.readingOrder='stage.'+layout;
  const talk=composeCreative(drawing) || composeTalk(drawing);
  if(talk) return talk;
  if(layout==='chart') return; // chart box and native workbook stay paired
  if(layout==='stat') {
    const bg=film?dark:press?lime:paper, fg=film?light:ink;
    mark(film?gold:accent);
    H(title,49,110,689,292,223,{...writing(film?gold:ink),font:press?'sans':'serif',middle:true});
    T(pts[0],73,468,643,95,25,{color:fg});
    H(pts[1],798,217,404,225,55,{...writing(fg),middle:true});
    if(source) T(source,72,640,1130,60,16,{color:film?light:accent});
    return bg;
  }
  if(layout==='gallery' && assets.length>=2 && pts.length>=assets.length) {
    const c=assets.length, w=1140/c, h=pts.length>c?316:355;
    mark();
    H(title,65,94,1148,90,54,writing());
    assets.forEach((asset,i)=>I(asset,68+i*w,194,w-15,h));
    pts.slice(0,c).forEach((s,i)=>T(s,68+i*w,204+h,w-15,72,21,
      {align:'center',weight:500,group:'comparison',min:17}));
    if(pts.length>c) T(pts.slice(c).join('　'),68,613,1135,74,22,{color:accent});
    else if(source && page.role!=='peers') note();
    return paper;
  }
  if(layout==='index' && pts.length<=4) {
    const inverted=press || (film && page.role==='overview');
    const color=inverted?light:ink, secondary=press?lime:inverted?gold:accent;
    mark(secondary);
    H(title,62,126,534,347,Math.min(84,Math.floor(1450/length(title))),{...writing(color),middle:true});
    const step=Math.min(141,490/pts.length);
    pts.forEach((s,i)=>{
      const pair=s.match(/^(.{2,9}?)(?:　|，)(.+)$/u);
      const y=363-step*pts.length/2+i*step;
      H(pair ? pair[1]+(s.includes('，')?'，':'') : s,672,y+1,532,68,38,{...writing(color),group:'index'});
      if(pair) T(pair[2],675,y+65,531,53,22,{color:secondary,weight:500});
    });
    return inverted?dark:paper;
  }
  if(layout==='opening') {
    const inverted=press || (film && page.role==='brief'), color=inverted?light:ink;
    mark(inverted?(press?lime:gold):accent);
    H(title,64,149,1151,294,Math.min(104,Math.floor(1820/length(title))),{...writing(color),middle:true});
    pts.forEach((s,i)=>T(s,70,469+i*87,1128,83,25,{color:inverted?(press?lime:gold):accent}));
    if(source && pts.length<2) T(source,70,636,1125,65,16,{color});
    return inverted?dark:paper;
  }
  if(layout==='specimen') {
    const color=press?lime:ink;
    mark(press?light:accent);
    H(title,59,197,1160,195,105,{...writing(color),middle:true});
    T(pts[0],69,437,1124,86,27,{color:press?light:accent});
    return press?dark:paper;
  }
  if(photo && layout==='distance') {
    const color=film?light:ink;
    const height=Math.min(665,684*photo.height/photo.width);
    I(photo,564,(720-height)/2,684,height);
    tag(61,55,film?gold:accent,caption,440);
    H(title,55,155,472,265,73,{...writing(color),middle:true});
    T(pts[0],61,473,463,130,23,{color:film?gold:accent});
    T(String(page.number).padStart(2,'0'),61,643,180,35,16,{font:'mono',color});
    return film?dark:press?lime:paper;
  }
  if(photo?.band && layout==='moment') {
    const color=film?light:ink;
    const frame=crop(photo,moon?1:728/720,.55,.02,.25);
    if(moon) I(photo,53,68,574,574,{...frame,mask:'round'});
    else I(photo,0,0,728,720,frame);
    tag(790,58,film?gold:accent,caption,436);
    H(title,784,179,439,225,79,{...writing(color),middle:true});
    T(pts[0],792,455,410,92,32,{color:film?gold:accent});
    return film?dark:press?lime:paper;
  }
  if(!photo || !['headline','scene','detail','verdict'].includes(layout)) return;
  const isDetail=layout==='detail', isStatement=layout==='headline', verdict=layout==='verdict';
  const inverse=film && !isDetail || press && verdict, fg=inverse?light:ink;
  const tint=inverse?(press?lime:gold):accent;
  const left=page.imageSide ? page.imageSide==='左' : isDetail || (isStatement && Boolean(d.letter));
  const x=left?704:68, width=left?515:551;
  const ix=left?0:648, iw=left?642:632;
  const focus=(x,y,w,h,ax,scale=1,round=false)=>{
    if(!photo.band) return I(photo,x,y,w,h);
    const frame=crop(photo,w/h,scale,ax,.41);
    I(photo,x,y,w,h,round?{...frame,mask:'round'}:frame);
  };
  if(isDetail && photo.band && length(title)<=13 && length(pts[0] || '')<=28) {
    const region=crop(photo,moon?1:776/720,...(page.editorial.detail || [.56,.5,.55]));
    if(moon) I(photo,656,71,568,568,{...region,mask:'round'});
    else I(photo,504,0,776,720,region);
    tag(60,50,accent,caption,415);
    const clauses=title.match(/^(.{2,7}?[，。])(.{2,6})$/u);
    if(clauses) {
      const z=Math.min(84, Math.floor(403/Math.max(length(clauses[1]),length(clauses[2]))));
      H(clauses[1],53,314-z*1.24,420,1.24*z,z,writing());
      H(clauses[2],53,320,420,1.24*z,z,writing());
    } else H(title,54,159,421,270,67,{...writing(),middle:true});
    T(pts[0],60,472,395,122,23,{color:accent});
    T(String(page.number).padStart(2,'0'),60,645,100,39,16,{font:'mono',color:accent});
    return press?lime:paper;
  }
  if(moon) focus(ix+39,80,553,553,.83,.94,true);
  else if(film && !left && !verdict && photo.band) {
    focus(534,0,746,720,.52);
    veil(533,0,747,720,'sweep');
  } else if(isDetail && film) focus(0,0,642,720,.72,.82);
  else if(verdict) I(photo,680,37,517,646);
  else focus(ix,0,iw,720,.78);
  tag(x,54,tint,caption,480);
  const split=title.match(/^(.{3,9}?[，。])(.{3,12})$/u);
  const z=press?91:79;
  if(split) {
    const size=Math.min(z,Math.floor(width/Math.max(length(split[1]),length(split[2]))));
    H(split[1],x-4,331-size*1.28,width,1.27*size,size,writing(fg));
    H(split[2],x-4,335,width,1.27*size,size,writing(fg));
  } else H(title,x-4,138,width,277,z,{...writing(fg),middle:true});
  T(pts[0],x,473,width,120,isStatement?21:23,{color:tint,weight:500,lead:1.6});
  if(pts[1]) T(pts[1],x,600,width,99,18,{color:fg});
  else T(String(page.number).padStart(2,'0'),x,643,140,38,16,{font:'mono',color:tint});
  return inverse?dark:press?lime:paper;
}
