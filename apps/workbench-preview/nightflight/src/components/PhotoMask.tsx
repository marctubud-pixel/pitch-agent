import {useLayoutEffect, useRef, useState, type PointerEvent} from 'react';
import './PhotoMask.css';

type Point = [number,number];
export type Stroke = {erase:boolean; radius:number; points:Point[]};
type Props = {
  url:string;
  initial?:Uint8ClampedArray;
  strokes:Stroke[];
  onChange:(strokes:Stroke[])=>void;
};

// A capsule in photo pixels keeps the brush round on non-square photos and
// covers the gaps between pointer events, including taps and rapid drags.
function segment(alpha:Uint8ClampedArray, w:number, h:number, stroke:Stroke, a:Point, b:Point) {
  const x0=a[0]*w, y0=a[1]*h, x1=b[0]*w, y1=b[1]*h;
  const dx=x1-x0, dy=y1-y0, length=dx*dx+dy*dy, r=stroke.radius*w;
  const left=Math.max(0,Math.floor(Math.min(x0,x1)-r)), right=Math.min(w,Math.ceil(Math.max(x0,x1)+r));
  const top=Math.max(0,Math.floor(Math.min(y0,y1)-r)), bottom=Math.min(h,Math.ceil(Math.max(y0,y1)+r));
  for(let y=top;y<bottom;y++) for(let x=left;x<right;x++) {
    const u=x+.5-x0, v=y+.5-y0;
    const t=length ? Math.min(1,Math.max(0,(u*dx+v*dy)/length)) : 0;
    const coverage=Math.max(0,Math.min(1,r+.5-Math.hypot(u-t*dx,v-t*dy)))*255;
    const i=y*w+x;
    alpha[i]=stroke.erase ? Math.min(alpha[i],255-coverage) : Math.max(alpha[i],coverage);
  }
  return {left,top,right,bottom};
}

export function maskAlpha(width:number,height:number,strokes:Stroke[],initial?:Uint8ClampedArray):Uint8ClampedArray {
  const alpha=initial?.length===width*height ? initial.slice() : new Uint8ClampedArray(width*height);
  for(const s of strokes) {
    if(s.erase && s.radius===0 && !s.points.length) alpha.fill(0); // undoable clear
    s.points.forEach((point,i)=>segment(alpha,width,height,s,s.points[i-1]??point,point));
  }
  return alpha;
}

export function PhotoMask(props:Props) {
  return <Editor key={props.url} {...props}/>;
}

function Editor({url,initial,strokes,onChange}:Props) {
  const [size,setSize]=useState<Point>();
  const [erase,setErase]=useState(false);
  const [diameter,setDiameter]=useState(28);
  const canvas=useRef<HTMLCanvasElement>(null);
  const cursor=useRef<HTMLSpanElement>(null);
  const drag=useRef<{id:number;stroke:Stroke} | null>(null);
  const layer=useRef<{alpha:Uint8ClampedArray;image:ImageData;ctx:CanvasRenderingContext2D} | null>(null);

  // Use the same rasterizer as the final composite. During a drag update
  // only the affected pixels and commit a single undo step on release.
  function display({left,top,right,bottom}:{left:number;top:number;right:number;bottom:number}) {
    if(!layer.current) return;
    const {alpha,image,ctx}=layer.current;
    for(let y=top;y<bottom;y++) for(let x=left;x<right;x++) {
      const i=y*image.width+x, offset=4*i;
      image.data[offset]=255;
      image.data[offset+1]=85;
      image.data[offset+2]=18;
      image.data[offset+3]=alpha[i];
    }
    ctx.putImageData(image,0,0,left,top,right-left,bottom-top);
  }

  useLayoutEffect(()=>{
    const ctx=canvas.current?.getContext('2d');
    if(!size || !ctx) return;
    const [w,h]=size;
    drag.current=null;
    layer.current={alpha:maskAlpha(w,h,strokes,initial),image:ctx.createImageData(w,h),ctx};
    display({left:0,top:0,right:w,bottom:h});
  },[size,initial,strokes]);

  function paint(e:PointerEvent<HTMLCanvasElement>) {
    if(!e.isPrimary || !layer.current || !size) return;
    const rect=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width, y=(e.clientY-rect.top)/rect.height;
    if(cursor.current) {
      cursor.current.style.left=x*100+'%';
      cursor.current.style.top=y*100+'%';
    }
    if(drag.current?.id!==e.pointerId) return;
    const {stroke}=drag.current;
    const p:Point=[Math.max(0,Math.min(1,x)),Math.max(0,Math.min(1,y))];
    const prev=stroke.points.at(-1);
    if(prev && prev[0]===p[0] && prev[1]===p[1]) return;
    stroke.points.push(p);
    display(segment(layer.current.alpha,...size,stroke,prev??p,p));
  }

  function start(e:PointerEvent<HTMLCanvasElement>) {
    if(!size || !e.isPrimary || e.button!==0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,stroke:{erase,radius:diameter/(2*size[0]),points:[]}};
    paint(e);
  }

  function stop(e:PointerEvent<HTMLCanvasElement>) {
    if(drag.current?.id!==e.pointerId) return;
    if(e.type==='pointerup') paint(e);
    const {stroke}=drag.current;
    drag.current=null;
    if(stroke.points.length) onChange([...strokes,stroke]);
  }

  const ratio=size ? size[0]/size[1] : 1.5;
  return <div className="pf-mask" role="group" aria-label="前景遮挡">
    <div className="pf-mask-frame" style={{width:'min(100%, '+ratio*48+'svh)',aspectRatio:ratio}}>
      <img src={url} draggable={false} alt="摄影底图" onLoad={({currentTarget:img})=>setSize([img.naturalWidth,img.naturalHeight])}/>
      {size && <>
        <canvas ref={canvas} width={size[0]} height={size[1]} aria-label="涂抹橙色区域，保留原照片前景"
          onPointerDown={start} onPointerMove={paint} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}/>
        <span ref={cursor} style={{width:100*diameter/size[0]+'%'}} aria-hidden="true"/>
      </>}
    </div>
    <div className="pf-mask-bar">
      <div className="bs-toggle">{[false,true].map(flag=>
        <button type="button" key={String(flag)} aria-pressed={flag===erase} onClick={()=>setErase(flag)}>{flag?'擦除':'涂抹保留'}</button>
      )}</div>
      <label>笔刷<input type="range" min={2} max={size?Math.max(64,Math.round(size[0]/8)):192}
        value={diameter} onChange={e=>setDiameter(Number(e.target.value))}/><output>{diameter} px</output></label>
      <div>
        <button type="button" disabled={!strokes.length} onClick={()=>onChange(strokes.slice(0,-1))}>撤销</button>
        <button type="button" disabled={!(strokes.length || initial) || strokes.at(-1)?.radius===0}
          onClick={()=>onChange([...strokes,{erase:true,radius:0,points:[]}])}>清空</button>
      </div>
    </div>
  </div>;
}
