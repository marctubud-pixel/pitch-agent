// Two optical scales for a talk: one focal line, then its supporting evidence.
// Preserve the artwork rectangle. All typography remains a native slide object.
export function composeTalk({page,d,profile:P,assets,heading:H,text:T,image:I,tag,number}) {
  const edit=page.editorial;
  if(!edit?.task || ['compat','reflow'].includes(d.variant)) return;
  const {title,points,role}=page;
  const {ink,accent,paper,brand,style}=P;
  const press=style==='press',film=style==='film',moon=style==='moon';
  const light='#FFF9EF', dark=film?'#121512':P.dark, glow=press?'#D8FD46':film?'#F0C68D':'#EDD8AD';
  const n=String(page.number).padStart(2,'0');
  const len=s=>Array.from(s).length;
  const pin=(color=accent,label=page.label)=>{tag(68,45,color,label);number(1100,color);};
  const small=(s,x,y,w,color=ink,sz=21,h=77,align='left')=>T(s,x,y,w,h,sz,{min:Math.min(sz,17),color,lead:1.5,align});
  const head=(s,x,y,w,h,z,color=ink,o={})=>H(s,x,y,w,h,z,
    {lead:1.19,weight:press?700:600,middle:true,color,...o});
  const center=(s,y,h,z,color)=>head(s,70,y,1140,h,z,color,{align:'center'});
  const fit=(f,x,y,w,h)=>{
    const width=Math.min(w,f.width*h/f.height), height=width*f.height/f.width;
    I(f,x+(w-width)/2,y+(h-height)/2,width,height);
  };
  const layout=edit.layout;
  const photo=assets[0];
  const folio=(x=70,c=accent)=>T(n,x,643,90,42,16,{font:'mono',color:c});
  if(layout==='priceQuestion') {
    const pair=title.match(/^(.*?(?:高出|高|贵))((?:大约|约)?\d.+)$/u);
    if(!pair || points.length!==2) return;
    const fg=film?light:ink, tint=film?glow:accent;
    pin(tint);
    head(pair[1],66,166,692,82,49,fg,{weight:500});
    head(pair[2],54,242,708,258,171,tint,{lead:1.12});
    head(points[0],826,253,345,210,52,fg,{weight:500});
    small(points[1],73,604,1090,fg,20,69);
    return film?dark:press?glow:paper;
  }
  if(layout==='measure') {
    pin();
    const match=title.match(/^(\d+(?:\.\d+)?)(.+)$/u);
    if(!match) return;
    const z=Math.min(216,Math.floor(890/len(match[1])));
    const width=Math.min(747,Math.ceil(z*len(match[1])*(press ? .64 : .535)+16));
    small(points[0],72,163,1084,ink,34,68);
    head(match[1],51,244,width,256,z,ink,{weight:press?700:500,lead:1.1});
    head(match[2],width+45,367,322,98,62,ink);
    if(points[1])small(points[1],73,521,1088,accent,27,60);
    if(points[2])small(points[2],73,632,1110,ink,17,65);
    return paper;
  }
  if(layout==='ledger') {
    const foot=edit.footer || 0;
    const rows=points.slice(0,points.length-foot);
    if(!rows.length || rows.length>3) return;
    pin();
    const long=rows.some(s=>len(s)>28), stacked=rows.length===2 && !long && role==='peers';
    if(stacked) {
      head(title,63,121,1148,124,76);
      rows.forEach((s,i)=>{
        const [k,v]=s.split('　'), x=68+i*582;
        small(k,x,359,540,accent,22,49);
        head(v,x-2,417,533,113,38,ink,{middle:false,group:'evidence'});
      });
    } else {
      const hi=rows.length===2?177:141;
      head(title,60,139,485,337,75);
      rows.forEach((s,i)=>{
        const [k,v]=s.split('　'),y=346-hi*rows.length/2+i*hi;
        if(v) {
          head(k,593,y+7,608,74,38,ink,{group:'list'});
          small(v,600,y+89,588,accent,21,hi-87);
        } else {
          T(String(i+1).padStart(2,'0'),566,y+47,55,38,18,{font:'mono',color:accent});
          head(k,633,y+14,561,110,32,ink,{group:'list'});
        }
      });
    }
    if(foot) small(points.at(-1),69,634,1140,accent,17,67);
    return paper;
  }
  if(layout==='sequence') {
    const headings=title.split(' ');
    if(!headings || headings.length!==points.length-(edit.footer || 0)) return;
    pin();
    const step=457/headings.length;
    // Keep the title runs consecutive for native export and accessibility.
    headings.forEach((s,i)=>head(s,62,116+i*step,467,step-3,57,ink,{group:'action'}));
    points.slice(0,headings.length).forEach((s,i)=>
      small(s,548,Math.round(118+(i+.5)*step-(len(s)>24?37:20)),651,ink,25,95));
    if(edit.footer) small(points.at(-1),69,634,1135,accent,17,56);
    return paper;
  }
  if(layout==='thesis') {
    const split=title.match(/^(.+?[：:])(.+)$/u);
    if(!split) return;
    pin(glow);
    T(split[1],76,217,1128,80,30,{align:'center',color:light,weight:500,lead:1.3});
    center(split[2],299,170,99,glow);
    return dark;
  }
  if(layout==='campaign' && photo) {
    const inverted=press || (film && photo.width>=photo.height);
    const bg=press?glow:film?dark:paper;
    const fg=film?light:ink, tint=film?glow:accent;
    const caption=brand ? brand+'　 /　 '+(d.letter?'方案 '+d.letter:page.label) : page.label;
    const lead=title.match(/^(.{2,10}?[，。！？])(.{2,11})$/u);
    const x=64, col=633;
    small(caption,x+6,53,641,tint,18,46);
    if(lead) {
      const fs=Math.min(inverted?99:94,Math.floor((col-6)/Math.max(len(lead[1]),len(lead[2]))));
      head(lead[1],x,321-fs*1.23,col,fs*1.22,fs,fg);
      head(lead[2],x,330,col,fs*1.22,fs,fg);
    } else head(title,x,162,col,274,79,fg);
    if(points[0])small(points[0],x+5,494,607,tint,22,116);
    folio(70,tint);
    fit(photo,727,86,488,548);
    return bg;
  }
  if(layout==='plate' && photo) {
    const wide=photo.width/photo.height>1.12;
    const bg=press?dark:photo.paper || paper;
    const fg=press?light:ink, tint=press?glow:accent;
    const context=d.letter?'方案 '+d.letter:brand;
    const split=wide?942:732, x=split+27;
    fit(photo,22,23,split-23,674);
    small(context,x,61,1220-x,tint,18,47);
    head(title,x-3,189,1230-x,270,wide?43:59,fg);
    small(page.label,x,599,1222-x,tint,18,72);
    return bg;
  }
  if(layout==='verdict' && photo && !photo.band && points.length===1){
    const split=title.match(/^(.+?，)(.+)$/u);
    if(!split) return;
    const fg=press?ink:light, tint=press?accent:glow;
    tag(68,51,tint,page.label);
    head(split[1],65,162,574,110,46,fg,{weight:500});
    head(split[2],60,264,587,141,89,press?ink:glow);
    small(points[0],68,478,492,fg,23,120);
    fit(photo,642,65,578,590);
    folio(68,tint);
    return press?glow:dark;
  }
  if(layout==='placement') {
    const scene=assets.find(a=>a.role==='mockup'), other=assets.find(a=>a.role==='extension');
    if(!scene || !other) return;
    const bg=film?dark:press?glow:paper, fg=film?light:ink, tint=film?glow:accent;
    fit(scene,0,0,928,720);
    small(d.letter?'方案 '+d.letter:page.label,972,53,265,tint,17);
    head(title,970,123,267,146,42,fg);
    fit(other,972,311,238,274);
    small(other.label,968,618,251,tint,18);
    return bg;
  }
  if(layout==='compareUses' && assets.length===points.length) {
    pin();
    head(title,64,100,1141,91,55);
    const weights=assets.map(a=>Math.min(1.28,Math.max(.75,a.width/a.height)));
    const factor=(1146-26*(assets.length-1))/weights.reduce((a,b)=>a+b,0);
    let x=67;
    assets.forEach((a,i)=>{
      const w=weights[i]*factor;
      fit(a,x,228,w,318);
      small(points[i],x,586,w,ink,23,91,'center');
      x+=w+26;
    });
    return paper;
  }
}
