import { withImage, digest } from './brainstormArchive';
import { detectPlate } from './photoDetect';
import { placePrint, surfaceLight, type Form, type Panel, type PlateKind, type PhotoProof, type PrintRecord, type Quad } from './photoPrint';
import type {Target} from './brainstormTypes';
import type {Scene} from './brainstormCanvas';
import rail from './photo/rail.png';
import bottle from './photo/bottle.png';
import box from './photo/box.png';
import pouch from './photo/pouch.png';

export type Original={blob:Blob;hash:string;width:number;height:number};
export type Plate=Original & {kind:PlateKind;scene:Scene;initial:Quad;grip?:Uint8ClampedArray};
export function included(t:Target,form:Form):Scene{
  return t==='kv'?'rail':form==='bottle'?'use':form==='box'?'gift':'carry';
}
export type FaceArt={art:Original;source:Quad};
export type Panels=Partial<Record<Panel,FaceArt>>;
export const panelNames={front:'正面',right:'右侧',top:'顶面'};
const normalized=(coords:Quad):Quad=>coords.map(([x,y])=>[x/1536,y/1024]);
// Seven vertices define all three planes. Neighbouring faces share an edge.
export const lid=(builtIn:boolean):Quad=>builtIn?normalized([[698,68.9],[1161.7,92.8],[1149.2,832]]):
  [[.41,.07],[.79,.07],[.79,.81]];
export function boxFaces([a,b,d]:Quad,[tl,tr,br]:Quad):Record<Panel,Quad>{
  return {right:[tr,b,d,br],top:[a,b,tr,tl]};
}

export const availableScenes:Record<Target,Scene[]>={
  kv:['rail','station','airport','bus','phone','metro','elevator','mall','outdoor','highway','studio'],
  packaging:['carry','use','store','cooler','shelf','gifting','gift'],
};
// Corners are properties of unbranded scene templates, never of customer artwork.
function registration(target:Target,form:Form):Quad{
  if(target==='kv')return normalized([[817,58],[1359,57],[1359,839],[817,839]]);
  if(form==='box')return normalized([[558,116.5],[1063,146],[1058.5,935.5],[560.5,865]]);
  if(form==='bottle')return normalized([[704,310],[1001,310],[1004,930],[704,930]]);
  return normalized([[698,304],[1126,298],[1108,855],[676,827]]);
}
// Template-specific rotoscoping: foreground fingers only. No colour classifier
// is ever applied to a user photo or a new generated scene.
function bottleGrip(){
  const c=document.createElement('canvas');c.width=1536;c.height=1024;
  const g=c.getContext('2d');
  if(!g)throw Error('画布资源不足。');
  const fingers=new Path2D('M1009 437 C989 437 982 466 984 487 C987 522 991 543 1012 564 L1034 524 Z '+
    'M685 566 Q711 567 705 626 Q704 650 682 641 Z M680 658 Q710 652 707 700 Q707 733 682 729 Z '+
    'M680 731 Q711 728 706 772 Q708 804 685 802 Z M691 803 Q706 798 705 838 L702 859 Z');
  g.fill(fingers);
  const rgba=g.getImageData(0,0,c.width,c.height).data;
  const alpha=new Uint8ClampedArray(c.width*c.height);
  for(let i=0;i<alpha.length;i++)alpha[i]=rgba[4*i+3];
  c.width=1;return alpha;
}
export async function readFile(blob:Blob):Promise<Original>{
  if(!blob.size||blob.size>24*1024*1024||!/^image\/(png|jpeg|webp)$/.test(blob.type))throw Error('请选择 24 MB 内的 PNG、JPEG 或 WebP。');
  const bytes=await blob.arrayBuffer(),b=new Uint8Array(bytes);
  const magic=String.fromCharCode(...b.subarray(0,12));
  if(!magic.startsWith('\x89PNG\r\n\x1a\n')&&!magic.startsWith('\xff\xd8\xff')&&!/^RIFF[\s\S]{4}WEBP/.test(magic))throw Error('图像格式有误，请重新导入。');
  const hash=await digest(bytes);
  return withImage(blob,img=>{
    const {naturalWidth:width,naturalHeight:height}=img;
    if(width<24||height<24||Math.max(width,height)>8192)throw Error('每边需在 24 到 8192 像素之间。');
    return {blob,width,height,hash};
  });
}
export async function loadPlate(target:Target,scene:Scene,kind:PlateKind,custom?:Blob,form:Form="pouch"):Promise<Plate>{
  if(!availableScenes[target].includes(scene))throw Error('场景与设计类型不符。');
  if(kind==='included'&&included(target,form)!==scene)throw Error('请为这个场景生成或导入空白底图。');
  const blob=kind==='included'?await (await fetch(target==='kv'?rail:{bottle,box,pouch}[form])).blob():custom;
  if(!blob)throw Error('没有找到底图。');
  const plate=await readFile(blob);
  if(plate.width*plate.height>16e6)throw Error('底图不能超过 1600 万像素。');
  const initial:Quad=kind==='included'?registration(target,form):
    target==='packaging'&&form==='box'?[[.31,.14],[.69,.16],[.69,.91],[.31,.88]]:
    await withImage(blob,img=>detectPlate(img,target))??[[.31,.1],[.69,.1],[.69,.9],[.31,.9]];
  const grip=kind==='included'&&target==='packaging'&&form==='bottle'?bottleGrip():undefined;
  return {...plate,kind,scene,initial,grip};
}

export function generatedBlob(data:string){
  const parsed=typeof data==='string'&&/^data:(image\/(?:png|jpeg|webp));base64,/.exec(data);
  if(!parsed||data.length>34e6)throw Error('底图返回格式有误。');
  const text=atob(data.slice(parsed[0].length)),buf=new Uint8Array(text.length);
  for(let i=0;i<buf.length;i++)buf[i]=text.charCodeAt(i);
  return new Blob([buf],{type:parsed[1]});
}
function draw(img:HTMLImageElement){
  const c=document.createElement('canvas');
  c.width=img.naturalWidth;c.height=img.naturalHeight;
  const g=c.getContext('2d',{willReadFrequently:true});
  if(!g)throw Error('画布资源不足。');
  g.drawImage(img,0,0);return g;
}
function pixelsOf(art:Original,signal:AbortSignal){
  return withImage(art.blob,img=>{
    signal.throwIfAborted();
    const g=draw(img);
    try{return g.getImageData(0,0,art.width,art.height)}finally{g.canvas.width=1}
  });
}
export async function proof(art:Original,plate:Plate,record:PrintRecord,signal:AbortSignal,panels:Panels={},mask?:Uint8ClampedArray){
  if(record.sourceSha256!==art.hash||record.plateSha256!==plate.hash)throw Error('底图或原稿已变化，请重新贴合。');
  const pixels=await pixelsOf(art,signal);
  return withImage(plate.blob,async img=>{
    signal.throwIfAborted();
    const g=draw(img);
    try{
      const {width,height}=plate,photo=g.getImageData(0,0,width,height);
      const face=record.form==='box';
      const reference=face&&record.light?surfaceLight(photo,record.surface):undefined;
      const outline=record.form==='bottle'&&plate.kind==='included';
      const fill=placePrint(pixels,photo,record.source,record.surface,{...record,mask,face,reference,outline});
      for(const extra of record.panels??[]){
        const panel=panels[extra.face];
        if(!face||!panel||panel.art.hash!==extra.sourceSha256)throw Error('盒面原稿已变化，请重新贴合。');
        const ink=panel.art.hash===art.hash?pixels:await pixelsOf(panel.art,signal);
        placePrint(ink,photo,extra.source,extra.surface,{mask,face,light:record.light,reference});
      }
      signal.throwIfAborted();
      g.putImageData(photo,0,0);
      const blob=await new Promise<Blob>((ok,fail)=>g.canvas.toBlob(b=>b?ok(b):fail(Error('导出失败，请换更小的底图。')),'image/png'));
      const sha256=await digest(await blob.arrayBuffer());
      const result:PhotoProof={blob,width,height,record,sha256};
      return {result,fill};
    }finally{g.canvas.width=1}
  });
}
