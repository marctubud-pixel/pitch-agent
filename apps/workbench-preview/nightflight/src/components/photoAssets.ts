import { withImage, digest } from './brainstormArchive';
import { detectPlate } from './photoDetect';
import { placePrint, type PlateKind, type PhotoProof, type PrintRecord, type Quad } from './photoPrint';
import type {Target} from './brainstormTypes';
import type {Scene} from './brainstormCanvas';
import rail from './photo/rail.png';
import pouch from './photo/pouch.png';

export type Original={blob:Blob;hash:string;width:number;height:number};
export type Plate=Original & {kind:PlateKind;scene:Scene;initial:Quad};
export const included={kv:'rail',packaging:'carry'} as const;
export const availableScenes:Record<Target,Scene[]>={
  kv:['rail','station','airport','bus','phone','metro','elevator','mall','outdoor','studio'],
  packaging:['carry','use','store','cooler','shelf','gifting','gift'],
};
// Corners are properties of unbranded scene templates, never of customer artwork.
function registration(target:Target):Quad{
  const coords=target==='kv'?[[817,58],[1359,57],[1359,839],[817,839]]:
    [[698,304],[1126,298],[1108,855],[676,827]];
  return coords.map(([x,y])=>[x/1536,y/1024]);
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
export async function loadPlate(target:Target,scene:Scene,kind:PlateKind,custom?:Blob):Promise<Plate>{
  if(!availableScenes[target].includes(scene))throw Error('场景与设计类型不符。');
  if(kind==='included'&&included[target]!==scene)throw Error('请为这个场景生成或导入空白底图。');
  const blob=kind==='included'?await (await fetch(target==='kv'?rail:pouch)).blob():custom;
  if(!blob)throw Error('没有找到底图。');
  const plate=await readFile(blob);
  if(plate.width*plate.height>16e6)throw Error('底图不能超过 1600 万像素。');
  const initial:Quad=kind==='included'?registration(target):
    await withImage(blob,img=>detectPlate(img,target))??[[.31,.1],[.69,.1],[.69,.9],[.31,.9]];
  return {...plate,kind,scene,initial};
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
export async function proof(art:Original,plate:Plate,record:PrintRecord,signal:AbortSignal){
  const pixels=await withImage(art.blob,img=>{
    signal.throwIfAborted();
    const g=draw(img);
    try{return g.getImageData(0,0,art.width,art.height)}finally{g.canvas.width=1}
  });
  return withImage(plate.blob,async img=>{
    signal.throwIfAborted();
    const g=draw(img);
    try{
      const {width,height}=plate,photo=g.getImageData(0,0,width,height);
      const fill=placePrint(pixels,photo,record.source,record.surface,record);
      g.putImageData(photo,0,0);
      const blob=await new Promise<Blob>((ok,fail)=>g.canvas.toBlob(b=>b?ok(b):fail(Error('导出失败，请换更小的底图。')),'image/png'));
      const sha256=await digest(await blob.arrayBuffer());
      const result:PhotoProof={blob,width,height,record,sha256};
      return {result,fill};
    }finally{g.canvas.width=1}
  });
}
