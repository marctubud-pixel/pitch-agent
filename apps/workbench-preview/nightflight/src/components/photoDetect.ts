// Optional starting points for the corner editor. Never substitute a guessed
// frame for user confirmation. Work on a bounded thumbnail only.
type Target='kv'|'packaging';
type Point=[number,number];
type Pixels=Pick<ImageData,'width'|'height'|'data'>;
const median=(a:number[])=>a.sort((x,y)=>x-y)[a.length>>1];

// Median slopes make reflections, small folds and local occlusion outliers.
function edge(lo:number,hi:number,extrema:Int32Array,offset:number){
  const xs=Array.from({length:23},(_,i)=>Math.round(lo+(hi-lo)*(.18+.64*i/22)));
  const slopes:number[]=[];
  for(let i=0;i<xs.length;i++)for(let j=i+6;j<xs.length;j++){
    const a=xs[i],b=xs[j];
    slopes.push((extrema[b]-extrema[a])/(b-a));
  }
  const slope=median(slopes),intercept=median(xs.map(x=>extrema[x]-slope*x))+offset;
  const error=median(xs.map(x=>Math.abs(extrema[x]+offset-slope*x-intercept)));
  return {slope,intercept,error};
}

function crossing(side:ReturnType<typeof edge>,base:ReturnType<typeof edge>):Point {
  const x=(side.intercept+base.intercept*side.slope)/(1-side.slope*base.slope);
  return [x,base.slope*x+base.intercept];
}

export function plateFromPixels({width:w,height:h,data}:Pixels,target:Target):Point[]|null{
  const pack=target==='packaging',size=w*h;
  const mask=new Uint8Array(size),queue=new Int32Array(size);
  const left=new Int32Array(h),right=new Int32Array(h),top=new Int32Array(w),bottom=new Int32Array(w);
  const candidates:{score:number;cx:number;cy:number;points:Point[]}[]=[];
  // A second pass admits shaded warm film and darker screens.
  for(const pass of pack?[0,1,2]:[0,1]){
    const smooth=pass===2;
    if(smooth&&candidates.length)break;
    for(let i=0;i<size;i++){
      const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
      const min=Math.min(r,g,b),spread=Math.max(r,g,b)-min;
      // A bright background may join the package. The last pass looks for
      // a flat interior bounded by seams or an abrupt change in shading.
      if(smooth && (Math.abs(g-data[i*4-7])>9||Math.abs(g-data[i*4+9])>9||
         Math.abs(g-data[(i-2*w)*4+1])>9||Math.abs(g-data[(i+2*w)*4+1])>9)){mask[i]=0;continue}
      mask[i]=+(data[i*4+3]>245 && min>=(pack?143:158)-Math.min(pass,1)*32 &&
        spread<(pack?62:29)+Math.min(pass,1)*16 && r-g<(pack?36:25)+Math.min(pass,1)*5);
    }
    for(let seed=0;seed<size;seed++){
      if(!mask[seed])continue;
      let count=1,x0=w,x1=0,y0=h,y1=0;
      queue[0]=seed;mask[seed]=0;
      function add(p:number){if(mask[p]){mask[p]=0;queue[count++]=p}}
      for(let i=0;i<count;i++){
        const p=queue[i],x=p%w,y=Math.floor(p/w);
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        if(x)add(p-1);
        if(x<w-1)add(p+1);
        if(y)add(p-w);
        if(y<h-1)add(p+w);
      }
      const dx=x1-x0+1,dy=y1-y0+1,fill=count/(dx*dy);
      if(count<size*.043||count>size*.84||dx<24||dy<24||fill<(pack ? .64 : .72)||
         x0<1||x1>=w-1||y0<1||y1>=h-1||dx/dy<.26||dx/dy>(pack?1.7:3.5))continue;
      left.fill(w);right.fill(0);top.fill(h);bottom.fill(0);
      let sum=0,squares=0;
      for(let i=0;i<count;i++){
        const p=queue[i],x=p%w,y=Math.floor(p/w),value=data[p*4+1];
        sum+=value;squares+=value*value;
        left[y]=Math.min(left[y],x);right[y]=Math.max(right[y],x);
        top[x]=Math.min(top[x],y);bottom[x]=Math.max(bottom[x],y);
      }
      const deviation=Math.sqrt(Math.max(0,squares/count-(sum/count)**2));
      if(deviation>(pack?34:20))continue;
      const l=edge(y0,y1,left,0),r=edge(y0,y1,right,1),t=edge(x0,x1,top,0),b=edge(x0,x1,bottom,1);
      if([l,r,t,b].some(e=>Math.abs(e.slope)>.45||e.error>1+Math.min(dx,dy)*(pack ? .048 : .024)))continue;
      // A pinch or a visible gusset can bias one side of a pouch. Dampen
      // divergent side slopes about their centres rather than extrapolating
      // the distorted edge all the way up to the grip.
      if(pack && Math.abs(l.slope-r.slope)>.05){
        const common=Math.abs(l.slope)<Math.abs(r.slope)?l.slope:r.slope;
        for(const side of [l,r]){
          const adjustment=(side.slope-common)*.8;
          side.intercept+=adjustment*(y0+y1)/2;
          side.slope-=adjustment;
        }
      }
      const corners=[crossing(l,t),crossing(r,t),crossing(r,b),crossing(l,b)];
      if(corners.some(([x,y])=>x<0||x>w||y<0||y>h))continue;
      const [tl,tr,br,bl]=corners;
      if(Math.min(tr[0]-tl[0],br[0]-bl[0])<dx*.58||Math.min(bl[1]-tl[1],br[1]-tr[1])<dy*.58)continue;
      // Leave the top seal / grip and bottom fold on the photograph.
      const points=corners.map(([x,y],i):Point=>{
        if(pack){
          const across=corners[i^1],along=corners[3-i];
          const inset=smooth ? .012 : i<2 ? .16 : .035, margin=smooth ? .03 : .038;
          x+=(across[0]-x)*margin+(along[0]-x)*inset;
          y+=(across[1]-y)*margin+(along[1]-y)*inset;
        }
        return [x/w,y/h];
      });
      const cx=(x0+x1)/2/w,cy=(y0+y1)/2/h;
      const score=count*fill*(1-deviation/78)*(1-.32*Math.abs(cx-.59)-.46*Math.abs(cy-.5));
      candidates.push({score,cx,cy,points});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  const best=candidates[0];
  // Multiple similarly prominent surfaces require manual placement.
  if(!best||candidates.some(c=>c.score>best.score*.8&&Math.hypot(c.cx-best.cx,c.cy-best.cy)>.11))return null;
  return best.points;
}

export function detectPlate(image:HTMLImageElement,target:Target):Point[]|null{
  const scale=Math.min(1,512/Math.max(image.naturalWidth,image.naturalHeight));
  if(!image.naturalWidth||!image.naturalHeight)return null;
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
  const ctx=canvas.getContext('2d');
  if(!ctx||Math.min(canvas.width,canvas.height)<24)return null;
  try{
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return plateFromPixels(ctx.getImageData(0,0,canvas.width,canvas.height),target);
  }catch{return null}
}
