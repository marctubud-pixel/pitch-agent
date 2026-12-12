// Keep the input intact. A display matte is computed only for single-product
// shots with supported edges. White/transparent catalog shots use their silhouette.
const clamp=(v:number,l:number,r:number)=>Math.max(l,Math.min(r,v));
function surface(w:number,h:number) {
  const cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(w));cv.height=Math.max(1,Math.round(h));
  return cv.getContext('2d',{willReadFrequently:true})!;
}

function average(values:number[],i:number,size:number) {
  let sum=0;
  for(let j=i-size;j<=i+size;j++)sum+=values[clamp(j,0,values.length-1)];
  return sum/(2*size+1);
}

// A vertical edge that persists down many rows is more likely to be a package
// seam than a letter. Follow continuous contours rather than thresholding ink.
function trace(length:number,lo:number,hi:number,edge:(x:number,i:number)=>number,
  target:(i:number)=>number,range:number,penalty:number) {
  const w=hi-lo+1,prev=new Float32Array(w),next=new Float32Array(w);
  const history=new Int16Array(length*w);
  for(let y=0;y<length;y++){
    for(let x=0;x<w;x++){
      let best=prev[x],match=x;
      for(let j=Math.max(0,x-4);j<=Math.min(w-1,x+4);j++){
        const value=prev[j]-Math.abs(j-x)*7;
        if(value>best){best=value;match=j}
      }
      history[y*w+x]=match;
      next[x]=best+edge(x+lo,y)-penalty*((x+lo-target(y))/range)**2;
    }
    prev.set(next);
  }
  const path=new Array<number>(length);
  let j=prev.indexOf(Math.max(...prev));
  for(let i=length-1;i>=0;i--){
    path[i]=j+lo;
    j=history[i*w+j];
  }
  return path.map((_,i)=>average(path,i,2));
}
export function packSubject(img:HTMLImageElement) {
  const W=img.naturalWidth,H=img.naturalHeight,ar=W/H;
  const w=Math.max(24,Math.round(460*Math.min(ar,1.35))),h=Math.min(620,Math.max(24,Math.round(w/ar)));
  const sample=surface(w,h);sample.drawImage(img,0,0,w,h);
  const raw=sample.getImageData(0,0,w,h).data;
  const index=(x:number,y:number)=>(clamp(x,0,w-1)+w*clamp(y,0,h-1))*4;
  const colorDist=(a:number,b:number)=>Math.max(
    Math.abs(raw[a]-raw[b]),Math.abs(raw[a+1]-raw[b+1]),Math.abs(raw[a+2]-raw[b+2]),Math.abs(raw[a+3]-raw[b+3]));
  const dx=(x:number,y:number)=>Math.min(26,colorDist(index(x-1,y),index(x,y))*.74+colorDist(index(x-2,y),index(x+1,y))*.26);
  const dy=(x:number,y:number)=>Math.min(26,colorDist(index(x,y-1),index(x,y))*.74+colorDist(index(x,y-2),index(x,y+1))*.26);
  function crop(x:number,y:number,b:number,d:number,matte?:Path2D){
    const ratio=Math.min(W/w,H/h,1250/Math.max(b,d)),g=surface(b*ratio,d*ratio);
    g.scale(ratio,ratio);g.translate(-x,-y);
    if(matte)g.clip(matte);
    g.drawImage(img,0,0,w,h);
    return g.canvas;
  }
  const full=()=>crop(0,0,w,h);
  if(ar<.22||ar>2.3)return full();
  let transparent=0,snow=0,white=0;
  const whiteAt=(i:number)=>Math.min(raw[i],raw[i+1],raw[i+2])>246;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const i=index(x,y);
    if(raw[i+3]<6)transparent++;
    if(whiteAt(i))white++;
    if((x===0||y===0||x===w-1||y===h-1)&&whiteAt(i))snow++;
  }
  const cutWhite=snow>1.74*(w+h)&&white>w*h*.13;
  if(transparent>w*h*.05||cutWhite){
    const g=surface(w*2,h*2);g.drawImage(img,0,0,w*2,h*2);
    const {width:mw,height:mh}=g.canvas,frame=g.getImageData(0,0,mw,mh),pixels=frame.data;
    if(cutWhite){
      // Flood only border-connected white, never interior white marks.
      const stack=new Uint32Array(mw*mh);let n=0;
      const clear=(i:number)=>{
        const p=i*4;
        if(pixels[p+3]>0&&Math.min(pixels[p],pixels[p+1],pixels[p+2])>246) {
          pixels[p+3]=0;stack[n++]=i;
        }
      };
      for(let i=0;i<mw;i++){clear(i);clear(i+mw*(mh-1))}
      for(let i=0;i<mh;i++){clear(i*mw);clear(i*mw+mw-1)}
      while(n){
        const i=stack[--n];
        if(i%mw)clear(i-1);
        if(i%mw<mw-1)clear(i+1);
        if(i>=mw)clear(i-mw);
        if(i<mw*(mh-1))clear(i+mw);
      }
      g.putImageData(frame,0,0);
    }
    let l=mw,r=0,t=mh,b=0;
    for(let i=0;i<mw*mh;i++)if(pixels[i*4+3]>12){
      l=Math.min(l,i%mw);r=Math.max(r,i%mw);
      t=Math.min(t,Math.floor(i/mw));b=Math.max(b,Math.floor(i/mw));
    }
    if(r-l>mw*.1&&b-t>mh*.1){
      const dst=surface(r-l+1,b-t+1);
      dst.drawImage(g.canvas,-l,-t);return dst.canvas;
    }
    return full();
  }
  function peak(length:number,lo:number,hi:number,metric:(i:number)=>number,spread:number) {
    let score=0,at=0;
    const ratings=Array.from({length},(_,x)=>x>=lo&&x<=hi?metric(x):0);
    for(let i=lo;i<=hi;i++){
      const value=average(ratings,i,spread);
      if(value>score){score=value;at=i}
    }
    return {score,at};
  }
  const side=(right:boolean)=>{
    const candidates:{at:number,score:number}[]=[];
    for(let x=Math.ceil(w*(right ? .57 : .08));x<=w*(right ? .92 : .43);x++) {
      let value=0;
      for(let y=Math.floor(.18*h);y<.91*h;y+=2) {
        const v=Math.max(dx(x-2,y),dx(x-1,y),dx(x,y),dx(x+1,y),dx(x+2,y));
        value+=Math.min(v,7);
      }
      candidates.push({at:x,score:value/(.365*h)});
    }
    return candidates;
  }
  const L=side(false),R=side(true);
  let l=L[0],r=R[0],best=-Infinity;
  for(const a of L)for(const b of R){
    const score=a.score+b.score-10*Math.abs((a.at+b.at-w)/w)-40*Math.max(0,.27-(b.at-a.at)/w);
    if(score>best){l=a;r=b;best=score}
  }
  const span=r.at-l.at,c=Math.round((l.at+r.at)/2);
  if(span<w*.19||Math.min(l.score,r.score)<1||Math.abs(c-w/2)>w*.17)return full();
  const half=Math.max(3,Math.floor(.215*span));
  function bound(lower:boolean){
    return peak(h,Math.ceil(h*(lower ? .74 : .014)),Math.floor(h*(lower ? .994 : .28)),y=>{
      let score=0;
      for(let x=c-half;x<c+half;x++)score+=dy(x,y);
      const bias=lower?1:Math.pow(1-y/h,5);
      return bias*score/(2*half);
    },1);
  }
  const top=bound(false),base=bound(true);
  if(top.score<.8||base.score<1)return full();
  // When a narrow bottle is in the foreground of a lifestyle shot, its
  // closure may begin significantly below the top of the original frame.
  let neck=0;
  if(span/h<.39){
    const bands:number[]=[];
    for(let y=1;y<h*.51;y++){
      let strong=0;
      for(let x=c-half;x<c+half;x++)if(dy(x,y)>18)strong++;
      if(strong>half*1.78)bands.push(y);
    }
    const cap=bands.find(i=>i<h*.4&&bands.some(j=>j-i>span*.16&&j-i<span*.38));
    if(cap&&cap>top.at+h*.12){
      top.at=cap;
      neck=bands.find(i=>i>cap+span*.16&&i<cap+span*.38)??0;
    }
  }
  const pad=6,t=Math.max(0,top.at-pad),b=Math.min(h,base.at+pad);
  if(span/(b-t)>1.1 && span/w>.7){
    // An off-centre package plus a second object can span nearly the entire
    // photo. If a much stronger inner edge separates them, use that envelope.
    const mid=(l.at+r.at)*.5;
    const candidates=R.filter(f=>f.at<r.at-.15*w&&f.at>mid+.025*w);
    let bestEdge=-1,second=0;
    for(const k of candidates){
      let hits=0;
      for(let y=t+9;y<b-9;y++){
        if(Math.max(dx(k.at-1,y),dx(k.at,y),dx(k.at+1,y))>6)hits++;
      }
      if(hits>bestEdge){bestEdge=hits;second=k.at}
    }
    if(bestEdge>.34*(b-t))r.at=second;
    else return full();
  }
  const envelope=r.at-l.at;
  const vertical=(right:boolean)=>{
    const sign=right?1:-1,x=right?r.at:l.at;
    const lo=right?Math.round(r.at-.34*envelope):Math.max(0,Math.round(x-.16*envelope));
    const hi=right?Math.min(w-1,Math.round(x+.16*envelope)):Math.round(l.at+.34*envelope);
    const path=trace(b-t,lo,hi,(xx,i)=>dx(xx,t+i),
      i=>neck>0&&i+t<neck+3?c+sign*.31*envelope:x,.12*envelope,5.4).map(a=>a-sign*.6);
    if(neck>0) {
      const edge=average(path,Math.floor(.5*(neck+top.at))-t,5);
      for(let i=0;i+t<neck;i++)path[i]=edge;
    }
    // A straight-edged pouch often has low-contrast seams. Smooth local
    // texture jumps only when both ends indicate a near-vertical straight edge.
    if(envelope/(b-t)>.52&&envelope/(b-t)<1.02){
      const start=average(path,Math.round(path.length*.15),7),end=average(path,Math.round(path.length*.85),7);
      if(Math.abs(start-end)<.12*span){
        return path.map((_,i)=>.28*average(path,i,9)+.72*(start+(end-start)*(i/path.length-.15)/.7));
      }
    }
    return path;
  };
  const left=vertical(false),right=vertical(true);
  const x=Math.max(0,Math.floor(Math.min(...left))),X=Math.min(w,Math.ceil(Math.max(...right)));
  const outline=new Path2D();
  left.forEach((v,i)=>outline.lineTo(v,t+i));
  for(let i=b-t-1;i>=0;i--)outline.lineTo(right[i],t+i);
  outline.closePath();
  const cut=crop(x,t,X-x,b-t,outline);
  const limit=new Path2D();
  for(const lower of [false,true]){
    const y=lower?base.at:top.at;
    const curve=trace(X-x,Math.max(t,y-15),Math.min(b,y+16),(j,i)=>dy(x+i,j),()=>y,8,4.6);
    for(let i=0;i<X-x;i++){
      const j=lower?X-x-i-1:i;
      limit.lineTo(j*cut.width/(X-x-1),(curve[j]-t+(lower?-.5:.5))*cut.height/(b-t));
    }
  }
  limit.closePath();
  const out=surface(cut.width,cut.height);
  out.clip(limit);
  out.drawImage(cut,0,0);
  return out.canvas;
}
