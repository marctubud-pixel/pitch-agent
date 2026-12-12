import type { Entry, Size } from './brainstormArchive';

type Context = CanvasRenderingContext2D;
const textFace = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const headingFace = '"Songti SC", STSong, "Noto Serif CJK SC", "PingFang SC", serif';
const normalize = (v:string)=>v.replace(/[\s\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g,' ').trim();

// Keep the original intact. When its aspect already fits, avoid shrinking it
// into a thumbnail just to make room for a caption.
export function pagePlan({width:w,height:h}:Size, ratio:number){
  const side=w/h>ratio;
  const spare=1-(side?h*ratio/w:w/ratio/h);
  if(spare<.18||Math.min(w,h)<300||Math.max(w/h,h/w)>3)return;
  const width=Math.round(side?Math.min(h*ratio,w*.60):w);
  const height=Math.round(side?width/ratio:Math.min(w/ratio,h*.68));
  const artW=side?width:Math.round(height*ratio);
  const inset=side?Math.floor(Math.min((h-height)/2,w*.05)):Math.floor(Math.min((w-artW)/2,h*.05));
  const page=(side?w-artW:h-height)-inset;
  const gutter=Math.round(Math.min(page*.14,Math.min(w,h)*.118));
  const tx=side?gutter:Math.floor(w*.098);
  const tw=side?page-2*tx:w-2*tx;
  const th=side?h:page;
  if(tw<180||th<170)return;
  return {
    side, tx, tw, th, ty:side?0:height+inset,
    left:side?page:Math.floor((w-artW)/2),top:side?Math.floor((h-height)/2):inset,artW,height
  };
}

// Fit whole graphemes. If a line will overflow, omit the secondary paragraph
// or abandon the caption entirely. Full copy is always in the companion text.
function fit(g:Context,copy:string,limit:number,maxRows:number){
  const rows:string[]=[];
  if(g.measureText(copy).width>limit){
    // Prefer complete thoughts over mechanically packed lines.
    for(const stop of [/(?<=[。！？；])/u,/(?<=[。！？；，、])/u]){
      const phrases=copy.split(stop).map(s=>s.trim()).filter(Boolean);
      const balanced:string[]=[];
      for(const phrase of phrases){
        if(balanced.length&&g.measureText(balanced.at(-1)+phrase).width<=limit)balanced[balanced.length-1]+=phrase;
        else balanced.push(phrase);
      }
      if(balanced.length<=maxRows&&balanced.every(line=>g.measureText(line).width<=limit && line.length>1))return balanced;
    }
  }
  let line='';
  const parts=typeof Intl.Segmenter==='function'
    ?Array.from(new Intl.Segmenter('zh').segment(copy), item=>item.segment):Array.from(copy);
  for(const part of parts){
    if(g.measureText(line+part).width<=limit){line+=part;continue}
    if(!line||rows.length>=maxRows-1)return;
    let next=part;
    if(/^[，。！？、：；）】”’…,.!?]/u.test(part)||/[（【“‘]$/u.test(line)){
      const chars=Array.from(line);
      if(chars.length>1){next=chars.pop()+part;line=chars.join('')}
    }
    rows.push(line.trim());line=next.trimStart();
  }
  rows.push(line.trim());
  return rows.every(row=>row&&g.measureText(row).width<=limit)?rows:undefined;
}
function palette(img:HTMLImageElement) {
  const sample=document.createElement('canvas');sample.width=sample.height=12;
  const g=sample.getContext('2d')!;
  g.drawImage(img,0,0,12,12);
  const data=g.getImageData(0,0,12,12).data;
  const colors=[];
  for(let i=0;i<data.length;i+=4){
    const rgb=[data[i],data[i+1],data[i+2]];
    const saturation=Math.max(...rgb)-Math.min(...rgb);
    const light=rgb[0]*.3+rgb[1]*.59+rgb[2]*.11;
    colors.push({rgb,saturation,light});
  }
  colors.sort((a,b)=>a.light-b.light);
  const vivid=colors.slice(18,126).sort((a,b)=>b.saturation-a.saturation)[5];
  const bright=colors.slice(100,139).sort((a,b)=>b.saturation-a.saturation)[2];
  const tint=(rgb:number[],strength=1)=>'rgb('+rgb.map(n=>Math.round(n*strength)).join(',')+')';
  return {
    ink:tint(vivid.rgb,Math.min(.82,75/Math.max(vivid.light,1))),
    strip:[tint(colors[12].rgb),tint(bright.rgb),tint(colors[133].rgb)]
  };
}
export function editorial(g:Context,img:HTMLImageElement,out:Size,entry:Entry) {
  const p=pagePlan(out,img.naturalWidth/img.naturalHeight);
  const title=normalize(entry.piece.title),idea=normalize(entry.piece.idea);
  if(!p||!title||title.length>180)return;
  const {side,tx,ty,tw,th}=p;
  const bodySize=Math.max(14,Math.round(Math.min(tw/19,th/18)));
  let headSize=Math.round(Math.min(tw/Math.max(5.8,Math.min(Array.from(title).length+.08,8.6)),th*.115));
  let heading;
  for(;headSize>=Math.max(21,bodySize*1.45);headSize--){
    g.font='600 '+headSize+'px '+headingFace;
    heading=fit(g,title,tw,2);
    if(heading)break;
  }
  if(!heading)return;
  g.font='400 '+bodySize+'px '+textFace;
  let body=idea&&idea!==title&&idea.length<=400?fit(g,idea,tw,4):undefined;
  const marker=Math.round(Math.min(tw*.114,th*.105));
  const tag=Math.max(12,Math.round(Math.min(tw*.035,th*.04)));
  const code=entry.n;
  const category=entry.round.target==='packaging'?'包装设计':'主视觉';
  g.font='italic '+marker+'px Georgia, serif';
  const rule=tx+g.measureText(code).width+tag;
  g.font='500 '+tag+'px '+textFace;
  const end=tx+tw-g.measureText(category).width;
  if(end-rule<tag*2)return;
  const leading=1.25*headSize;
  const titleHeight=heading.length*leading;
  const separation=bodySize*1.05;
  const bottom=th*(side?.80:.85);
  const maxHeight=bottom-th*(side?.31:.28);
  let textHeight=titleHeight+((body?.length||0)*1.68+1.05)*bodySize;
  if(textHeight>maxHeight){body=undefined;textHeight=titleHeight}
  if(textHeight>maxHeight)return;
  const {ink,strip}=palette(img);
  const {width:w,height:h}=out;
  g.fillStyle='#f8f7f2';
  g.fillRect(0,0,w,h);
  g.drawImage(img,p.left,p.top,p.artW,p.height);
  const top=ty+th*(side?.15:.14);
  g.textBaseline='middle';
  g.fillStyle=ink;
  g.font='italic '+marker+'px Georgia, serif';
  g.fillText(code,tx,top);
  g.font='500 '+tag+'px '+textFace;
  g.fillText(category,end,top);
  g.fillStyle='#c9c8bf';
  g.fillRect(rule,top,end-rule-tag,Math.max(1,h/1080));
  let y=ty+th*(side?.52:.56)-textHeight/2;
  g.fillStyle='#1c201e';g.font='600 '+headSize+'px '+headingFace;
  for(const line of heading){g.fillText(line,tx,y+leading*.5);y+=leading}
  g.fillStyle='#504f49';g.font='400 '+bodySize+'px '+textFace;
  y+=separation;
  if(body)for(const line of body){g.fillText(line,tx,y+bodySize*.84);y+=bodySize*1.68}
  const unit=tag*.77;
  strip.forEach((color,i)=>{
    g.fillStyle=color;g.fillRect(tx+unit*1.4*i,ty+th*(side?.887:.898),unit,unit);
  });
  return body?'提案排版':'提案排版（标题版）';
}
