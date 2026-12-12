// A photo is only a light field and a destination. All printed RGB samples
// come from the local artwork. No text extraction, re-typesetting or inpainting.
export type Quad=[number,number][];
export type Pixels={width:number;height:number;data:Uint8ClampedArray};
export const fullFrame=():Quad=>[[0,0],[1,0],[1,1],[0,1]];
export type PlateKind='included'|'generated'|'imported';
export type PrintRecord={
  target:'kv'|'packaging'; source:Quad; surface:Quad; plate:PlateKind;
  sourceSha256:string; plateSha256:string; light:boolean; curved:boolean;
};
export type PhotoProof={blob:Blob; width:number;height:number; sha256:string;record:PrintRecord};

function pixels(q:Quad,r:Pixels):Quad{
  if(q.length!==4||q.some(p=>p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('四角超出了图像边缘。');
  const points:Quad=q.map(([x,y])=>[x*r.width,y*r.height]);
  points.forEach(([x,y],i)=>{
    const [a,b]=points[(i+1)%4],[c,d]=points[(i+2)%4];
    if((a-x)*(d-y)-(c-x)*(b-y)<4)throw Error('四角过近或交叉，请重新定位。');
  });
  return points;
}
function ratio(q:Quad){
  const length=(a:number,b:number)=>Math.hypot(q[a][0]-q[b][0],q[a][1]-q[b][1]);
  return (length(1,0)+length(2,3))/(length(2,1)+length(3,0));
}
// Unit square to quadrilateral, in homogeneous coordinates.
function mapping([[x,y],[a,b],[c,d],[e,f]]:Quad){
  const dx=a-c,dy=b-d,ex=e-c,ey=f-d,u=x-a+c-e,v=y-b+d-f;
  const det=dx*ey-dy*ex,g=(u*ey-v*ex)/det,h=(dx*v-dy*u)/det;
  return [a-x+g*a,e-x+h*e,x,b-y+g*b,f-y+h*f,y,g,h,1];
}
function inverse([a,b,c,d,e,f,g,h,i]:number[]){
  return [e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d];
}
const clamp=(x:number,l:number,h:number)=>Math.max(l,Math.min(h,x));
function luma(d:Uint8ClampedArray,i:number){return (d[i]*54+d[i+1]*183+d[i+2]*19)/256}
function substrate(scene:Pixels,m:number[]){
  const values=[];
  for(let y=.24;y<=.76;y+=.04)for(let x=.24;x<=.76;x+=.04){
    const s=1/(m[6]*x+m[7]*y+1);
    const i=Math.floor((m[0]*x+m[1]*y+m[2])*s),j=Math.floor((m[3]*x+m[4]*y+m[5])*s);
    values.push(luma(scene.data,4*(i+j*scene.width)));
  }
  return Math.max(1,values.sort((a,b)=>a-b)[Math.floor(values.length/2)]);
}

// Scanline controls on the unprinted pouch template (y, left seam, right seam).
// All other scenes use the four corners indicated by the user.
const seams=[[298,700,1126],[310,695,1125],[390,682,1120],[412,680,1119],
  [456,679,1116],[493,677,1115],[562,677,1114],[610,676,1114],[785,676,1114],
  [812,674,1115],[827,678,1114],[842,680,1113],[856,682,1108]];
function pouchRow(y:number,inv:number[]){
  const i=Math.max(1,seams.findIndex(p=>p[0]>=y)),a=seams[i-1],b=seams[i];
  const t=clamp((y-a[0])/(b[0]-a[0]),0,1);
  const u=(j:number)=>{
    const x=a[j]+(b[j]-a[j])*t;
    return (inv[0]*x+inv[1]*y+inv[2])/(inv[6]*x+inv[7]*y+inv[8]);
  };
  return [u(1),u(2)];
}

export function placePrint(art:Pixels,scene:Pixels,source:Quad,surface:Quad,
  {light=false,curved=false}:{light?:boolean;curved?:boolean}){
  const from=pixels(source,art),to=pixels(surface,scene);
  const src=mapping(from),dst=mapping(to),inv=inverse(dst);
  const base=light?substrate(scene,dst):1;
  const xs=to.map(p=>p[0]),ys=to.map(p=>p[1]);
  const left=Math.max(0,Math.floor(Math.min(...xs))-(curved?Math.ceil(scene.width*.02):0));
  const top=Math.floor(Math.min(...ys)),right=Math.ceil(Math.max(...xs)),bottom=Math.ceil(Math.max(...ys));
  // Fit the whole design inside the face. For small differences extend only
  // the edge colour. For very different formats leave the bare substrate.
  const rel=ratio(from)/ratio(to),su=Math.min(1,rel),sv=Math.min(1,1/rel);
  const artW=art.width,d=art.data,p=scene.data;
  const aa=Math.min(3,Math.max(1,Math.ceil((Math.max(...from.map(t=>t[0]))-Math.min(...from.map(t=>t[0])))/(right-left)-.001)));
  const samples=aa*aa;
  // Keep the resampling kernel inside the selected print face at its edges.
  const edgeX=.5/Math.min(Math.hypot(src[0],src[3]),Math.hypot(from[2][0]-from[3][0],from[2][1]-from[3][1]));
  const edgeY=.5/Math.min(Math.hypot(src[1],src[4]),Math.hypot(from[2][0]-from[1][0],from[2][1]-from[1][1]));
  for(let y=top;y<bottom;y++){
    const [lo,hi]=curved?pouchRow(y+.5,inv):[0,1];
    for(let x=left;x<right;x++){
      const idx=4*(y*scene.width+x);
      let r=0,g=0,b=0,opacity=0;
      for(let a=0;a<aa;a++)for(let k=0;k<aa;k++){
        const px=x+(a+.5)/aa,py=y+(k+.5)/aa;
        const w=1/(inv[6]*px+inv[7]*py+inv[8]);
        let u=(inv[0]*px+inv[1]*py+inv[2])*w;
        const v=(inv[3]*px+inv[4]*py+inv[5])*w;
        if(!(v>=0&&v<=1))continue;
        if(curved){
          // Calibrated silhouette of the included pouch, below its zipper.
          // Apply easing only to seam margins, protecting the central type.
          if(u<lo||u>hi)continue;
          if(u<.15)u=.15*(u-lo)/(.15-lo);
          if(u>.85)u=.85+.15*(u-.85)/(hi-.85);
        }
        if(!(u>=0&&u<=1))continue;
        const s=(u-.5)/su+.5,t=(v-.5)/sv+.5;
        if((su<.94&&(s<0||s>1))||(sv<.94&&(t<0||t>1)))continue;
        const A=clamp(s,edgeX,1-edgeX),B=clamp(t,edgeY,1-edgeY);
        const z=1/(src[6]*A+src[7]*B+1);
        const ax=clamp((src[0]*A+src[1]*B+src[2])*z-.5,0,artW-1);
        const ay=clamp((src[3]*A+src[4]*B+src[5])*z-.5,0,art.height-1);
        const i=Math.floor(ax),j=Math.floor(ay),fx=ax-i,fy=ay-j;
        const feather=curved?clamp(Math.min(u,1-u,v,1-v)*134,0,1):1;
        for(let tap=0;tap<4;tap++){
          const m=tap&1,n=tap>>1;
          const l=4*(Math.min(i+m,artW-1)+artW*Math.min(j+n,art.height-1));
          const weight=feather*(m?fx:1-fx)*(n?fy:1-fy)*d[l+3]/(255*samples);
          r+=weight*d[l];g+=weight*d[l+1];b+=weight*d[l+2];opacity+=weight;
        }
      }
      if(opacity<=0)continue;
      const shade=light?clamp(luma(p,idx)/base,.62,1.32):1;
      const shine=light?Math.max(0,shade-1.08)*.58:0;
      const ink=shade*(1-shine),mix=255*shine*opacity;
      p[idx]=p[idx]*(1-opacity)+r*ink+mix;p[idx+1]=p[idx+1]*(1-opacity)+g*ink+mix;
      p[idx+2]=p[idx+2]*(1-opacity)+b*ink+mix;p[idx+3]=255;
    }
  }
  return Math.min(su,sv);
}
