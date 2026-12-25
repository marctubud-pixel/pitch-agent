// Use native text and the original image window, including in slide previews.
export function composeCreative({page,d,profile:P,assets,heading:H,text:T,image:I,detailCrop:crop,tag,number,source}){
  const {title,points,editorial:e,role}=page;
  const layout=e.layout==='sourceChart'?'voice':e.layout;
  if(!['moment','voice','portrait','panorama','spread','feature','roster'].includes(layout))return;
  const film=P.style==='film', press=P.style==='press', lead=role==='cover'||role==='close';
  const night=film && (layout==='moment' || lead || layout==='portrait' ||
    (layout==='voice' && role!=='brief') || (layout==='panorama' && role==='work'));
  const vivid=press && (lead || layout==='moment' || layout==='portrait');
  const bg=night?'#101610':vivid?'#D8FD46':P.paper, fg=night?'#FBF6EA':P.ink, tint=night?'#F0C68D':P.accent;
  const hero=assets[0], size=t=>Array.from(t||'').length;
  const small=(s,x,y,w,h=50,z=18,c=tint)=>T(s,x,y,w,h,z,{color:c,min:Math.min(16,z),lead:1.42});
  const head=(s,x,y,w,h,z,o={})=>H(s,x,y,w,h,z,{middle:true,color:fg,lead:1.2,weight:press?700:600,min:25,...o});
  const num=String(page.number).padStart(2,'0');
  const fit=(a,x,y,w,h)=>{
    const s=Math.min(w/a.width,h/a.height);
    I(a,x+(w-s*a.width)/2,y+(h-s*a.height)/2,s*a.width,s*a.height);
  };
  const running=()=>{tag(64,47,tint,page.label);number(1104,tint)};
  const anchor=x=>{small(page.label,x,53,406,46,18);small(num,x,640,79,44,16)};
  const note=(x,w)=>{if(source && size(source)<58)small(source,x,621,w,79,14,fg)};
  if(page.archive?.notice && !['voice'].includes(e.layout) && ['portrait','panorama'].includes(layout)){
    // The gutter is reserved for a source status line.
    const w=layout==='panorama'?(!points.length && size(title)<22?921:801):hero.width/hero.height<.8?536:642;
    const onLeft=page.imageSide?page.imageSide==='左':role==='work' || (page.number%2===0 && role!=='cover');
    small(page.archive.notice,onLeft?w+102:122,632,1280-w-152,66,14,fg);
  }else if(page.archive?.notice && layout!=='moment' && layout!=='feature' && !source){
    small(page.archive.notice,64,665,1090,39,14,fg);
  }
  if(layout==='moment' && hero){
    const width=hero.band?687:hero.width/hero.height>1.3?712:566;
    const left=page.imageSide?page.imageSide==='左':!press;
    const x=left?width+51:62, w=1280-width-110, px=left?0:1280-width;
    const round=P.style==='moon' && hero.band;
    if(hero.band){
      const box=round?603:width;
      I(hero,round?px+42:px,round?59:0,box,round?box:720,
        {...crop(hero,round?1:box/720,...(e.detail||[.82,.5,.57])),...(round?{mask:'round'}:{})});
    }else fit(hero,px+12,12,width-24,696);
    anchor(x);head(title,x-4,145,w+10,238,size(title)<7?93:68);
    if(points.length)small(points.join('　'),x,418,w,167,size(points[0])<14?33:24,night?'#F0C68D':fg);
    if(page.archive?.notice)small(page.archive.notice,x+61,620,w-61,73,14,fg);
    else note(x+74,w-74);
    return bg;
  }
  if(layout==='voice'){
    if(!lead)running();else small(page.label,73,54,588);
    const two=points.length>0, center=!lead && role!=='brief' && size(title)<=15 && !press;
    const align=center?'center':'left';
    head(title,60,two?127:144,1152,two?273:384,size(title)<12?106:75,{align});
    if(two)T(points.join('　'),71,439,1116,157,size(points[0])<24?37:25,{color:tint,lead:1.47,align,min:17});
    note(70,1136);
    return bg;
  }
  if((layout==='portrait'||layout==='panorama') && hero){
    const aspect=hero.width/hero.height;
    const wide=aspect>1.28, full=!points.length && size(title)<22;
    const imgW=wide?(full?921:801):aspect<.8?536:642;
    const left=page.imageSide?page.imageSide==='左':role==='work' || (page.number%2===0 && role!=='cover');
    const x=left?imgW+45:63, w=1280-imgW-101;
    const ix=left?0:1280-imgW;
    const pad=wide?0:21;
    fit(hero,ix+pad,pad,imgW-2*pad,720-2*pad);
    anchor(x);
    const text=points.join('　');
    const fs=Math.min(wide?58:85,Math.floor(w/Math.max(4,Math.ceil(size(title)/3))));
    head(title,x-2,text?124:138,w+10,text?211:365,Math.max(28,fs));
    if(text)small(text,x,374,w,218,size(text)>40?20:25,night?tint:fg);
    return bg;
  }
  if(layout==='feature' && assets.length===2 && [0,1].includes(e.hero)){
    fit(assets[e.hero],0,0,802,720);
    small(page.label,846,44,381,43);
    head(title,841,106,377,172,54);
    fit(assets[1-e.hero],844,306,372,194);
    if(points.length)small(points.join('　'),845,538,374,134,21,fg);
    return bg;
  }
  if(layout==='spread' && assets.length>=2){
    running();head(title,58,96,1162,108,55);
    const weights=assets.map(a=>Math.max(.72,Math.min(1.45,a.width/a.height)));
    const captions=points.length===assets.length && points.every(s=>size(s)<=22);
    const unit=(1156-(assets.length-1)*23)/weights.reduce((v,x)=>v+x,0);
    let x=62;
    assets.forEach((a,i)=>{
      const w=weights[i]*unit;
      fit(a,x,222,w,points.length?310:412);
      if(captions)T(points[i],x,558,w,124,23,{color:fg,align:'center',lead:1.45,min:16});
      x+=w+23;
    });
    if(points.length && !captions)small(points.join('　'),65,550,1150,103,23,fg);
    return bg;
  }
  if(layout==='roster' && points.length){
    running();
    head(title,57,106,423,445,72);
    const step=514/points.length;
    points.forEach((s,i)=>{
      const mid=118+(i+.5)*step;
      small(String(i+1).padStart(2,'0'),525,mid-13,58,40,17);
      head(s,605,mid-step*.47,608,step*.94,points.length>4?29:35,{group:'sequence',weight:500,min:17});
    });
    return bg;
  }
}
