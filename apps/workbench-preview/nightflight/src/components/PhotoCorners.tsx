import {useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import './PhotoCorners.css';

type Point = [number, number];
interface Props {
  url: string;
  label: string;
  points: Point[];
  onChange: (points: Point[]) => void;
}

const names = ['左上', '右上', '右下', '左下'];
const arrows: Record<string, Point> = {
  ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1],
};
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// Clockwise on screen, without crossed edges or an upside-down print.
function usable(points: Point[]) {
  const [tl,tr,br,bl] = points;
  if (tl[0] >= tr[0] || bl[0] >= br[0] || tl[1] >= bl[1] || tr[1] >= br[1]) return false;
  return points.every(([x,y],i) => {
    const [a,b] = points[(i+1)%4], [c,d] = points[(i+3)%4];
    return (a-x)*(d-y) - (b-y)*(c-x) > .0004 && Math.hypot(a-x,b-y) > .008;
  });
}

export function PhotoCorners(props: Props) {
  return <Editor key={props.url} {...props}/>;
}

function Editor({url, label, points, onChange}: Props) {
  const [size, setSize] = useState<Point>();
  const [lens, setLens] = useState<number>();
  const grip = useRef<{id:number; dx:number; dy:number} | null>(null);
  const frame = useRef<HTMLDivElement>(null);

  function move(i:number, x:number, y:number) {
    const next = points.slice();
    next[i] = [clamp(x),clamp(y)];
    if (usable(next)) onChange(next);
  }

  function start(e:PointerEvent<HTMLButtonElement>, i:number) {
    if (!e.isPrimary || e.button !== 0 || grip.current) return;
    const rect = frame.current!.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = {
      id:e.pointerId,
      dx:(e.clientX-rect.left)/rect.width-points[i][0],
      dy:(e.clientY-rect.top)/rect.height-points[i][1],
    };
    setLens(i);
  }

  function drag(e:PointerEvent<HTMLButtonElement>, i:number) {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    const rect = frame.current!.getBoundingClientRect();
    move(i, (e.clientX-rect.left)/rect.width-g.dx, (e.clientY-rect.top)/rect.height-g.dy);
  }

  function stop(e:PointerEvent<HTMLButtonElement>) {
    if (grip.current?.id !== e.pointerId) return;
    grip.current = null;
    setLens(undefined);
  }

  function nudge(e:KeyboardEvent<HTMLButtonElement>, i:number) {
    if (!size || !Object.hasOwn(arrows,e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const [dx,dy] = arrows[e.key], step = e.shiftKey ? 10 : 1;
    setLens(i);
    move(i, points[i][0]+step*dx/size[0], points[i][1]+step*dy/size[1]);
  }

  const path = 'M'+points.map(p=>p.join(',')).join(' L')+' Z';
  const zoom = lens === undefined ? undefined : points[lens];
  const ratio = size ? size[0]/size[1] : 1.5;
  return <div className="pf-corners" role="group" aria-label={label}>
    <div className="pf-corners-frame" ref={frame} style={{width:'min(100%, '+52*ratio+'svh)',aspectRatio:ratio}}>
      <img src={url} alt={label} draggable={false}
        onLoad={({currentTarget:img})=>setSize([img.naturalWidth,img.naturalHeight])}/>
      {size && <>
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <path d={'M0,0 H1 V1 H0 Z '+path} fill="#0f120e" fillOpacity=".36" fillRule="evenodd"/>
          <path d={path} fill="none" stroke="#181911" strokeOpacity=".65" strokeWidth={3} vectorEffect="non-scaling-stroke"/>
          <path d={path} fill="none" stroke="white" strokeWidth={1.4} vectorEffect="non-scaling-stroke"/>
        </svg>
        {points.map(([x,y],i)=><button type="button" key={names[i]} className="pf-corners-point"
          aria-label={label+' · '+names[i]+'角'} aria-description="拖动或按方向键移动，按住 Shift 每次移动 10 像素"
          style={{left:x*100+'%',top:y*100+'%'}}
          onPointerDown={e=>start(e,i)} onPointerMove={e=>drag(e,i)}
          onLostPointerCapture={stop} onPointerCancel={stop} onPointerUp={stop}
          onKeyDown={e=>nudge(e,i)} onBlur={()=>{if(!grip.current)setLens(undefined)}}/>)}
        {zoom && <div className="pf-corners-lens" aria-hidden="true"
          style={{[zoom[0]<.5?'right':'left']:0,[zoom[1]<.5?'bottom':'top']:0}}>
          <img src={url} draggable={false} alt="" style={{
            width:Math.min(5000,Math.max(1700,size[0]*2)),
            transform:'translate('+-zoom[0]*100+'%,'+-zoom[1]*100+'%)',
          }}/>
        </div>}
      </>}
    </div>
  </div>;
}
