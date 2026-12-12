import { recommendScenes,sceneProfiles } from '../../../../../shared/nightflight-scenes.mjs';
import { strToU8, Zip, ZipPassThrough } from 'fflate';
import { targets, type Piece, type Round } from './brainstormTypes';
import { renderDesign, sceneNames, type Scene } from './brainstormCanvas';

export type Entry = { piece: Piece; round: Round; n: string };
export type Source = Entry & { blob: Blob; hash: string; ext: string; width: number; height: number };
export type Size = { width: number; height: number };
export const finishes = { tone:'边缘取色', mat:'纸白留边', cover:'居中裁切', proposal:'提案排版' };
export type Finish = keyof typeof finishes;
import type {PhotoProof} from './photoPrint';
export type Photos=Record<string,Partial<Record<Scene,PhotoProof>>>;
// A ZIP covers only the revisions actually written to it. A different scene
// profile or a partially selected batch can hide other attached proofs.
export function pendingPhotos(photos:Photos,saved:WeakSet<PhotoProof>){
  const pending:string[]=[];
  for(const [n,byScene] of Object.entries(photos)){
    for(const [scene,photo] of Object.entries(byScene)){
      if(photo&&!saved.has(photo))pending.push(n+' 号 · '+sceneNames[scene as Scene]);
    }
  }
  return pending;
}
export type Output = Size & { scene?: Scene; photo?:PhotoProof };
export const dimensions = (s:Size) => s.width+'×'+s.height;
export const outputLabel = (s:Output) => s.scene ? (s.photo?'摄影 · ':'')+sceneNames[s.scene] : dimensions(s);
export const presets = [
  ['9:16',1080,1920], ['16:9',1920,1080], ['1:1',1080,1080],
  ['3:4',1080,1440], ['4:5',1080,1350], ['2:3',1024,1536], ['3:2',1536,1024],
] as const;
export const scenes = (Object.keys(sceneNames) as Scene[]).map(scene=>({scene,width:1800,height:1200}));
export type Profile=keyof typeof sceneProfiles;
export type SceneChoice={profile?:Profile;picks?:Scene[]};
export type Choices=Record<string,SceneChoice>;
export const profileOptions={kv:['launch','festival','brand'],packaging:['beverage','youth','present','retail']} as const;
export { sceneProfiles };
const renderable=(key:string):key is Scene=>Object.hasOwn(sceneNames,key);
export function deliveryPlan(entries:Entry[],sizes:Output[],choices:Choices,photos:Photos={}) {
  // Round snapshots survive changes to the live brief. A classification
  // override is scoped to this round and original subgroup only.
  const common=sizes.filter(s=>!s.scene);
  return entries.map(({round,piece,n})=>{
    const target=round.target;
    const terms={target,brief:round.brief,seed:round.seed,title:piece.title,idea:piece.idea};
    const auto=recommendScenes(terms);
    const key=[round.id,target,auto.profile].join('/');
    const choice=choices[key];
    const manual=choice?.profile && profileOptions[target].some(x=>x===choice.profile) ? choice.profile : undefined;
    const picked=manual?recommendScenes({...terms,profile:manual}):auto;
    const available=picked.available.filter(renderable);
    const recommended=picked.recommended.filter(renderable).filter(x=>available.includes(x));
    const attached=photos[n]??{};
    const picks=(choice?.picks??recommended).filter(x=>available.includes(x));
    const selected=[...new Set([...picks,...available.filter(x=>attached[x])])];
    const outputs:Output[]=[...common,...selected.map(scene=>{
      const photo=attached[scene];
      return photo?{scene,photo,width:photo.width,height:photo.height}:{scene,width:1800,height:1200};
    })];
    return {n,key,profile:picked.profile,label:picked.label,autoLabel:auto.label,reason:picked.reason,available,recommended,picks,selected,outputs};
  });
}
export type DeliveryPlan=ReturnType<typeof deliveryPlan>;
export function planError(plan:DeliveryPlan) {
  const issue=validate(plan.length,[]);
  if(issue)return issue;
  let pixels=0;
  for(const item of plan){
    const error=validate(1,item.outputs);
    if(error)return item.n+'　'+error;
    for(const o of item.outputs)pixels+=o.width*o.height;
  }
  return pixels>300_000_000?'总像素过多，请减少作品或规格后分批导出。':'';
}
const MB=1024*1024;
export const zipLimit=240*MB;
export const sourceLimit=96*MB;
export const maxCount=10;
export const formatMB=(bytes:number)=>(bytes/MB).toFixed(1)+' MB';
export const sizeError=(s:Size)=>{
  if(![s.width,s.height].every(v=>Number.isInteger(v)&&v>=1&&v<=8192))return '宽高须为 1 至 8192 的整数。';
  return s.width*s.height>16_000_000?'单张最多 1600 万像素，请减小宽高。':'';
};
export function validate(count:number, outputs:Output[]) {
  if(count<1||count>maxCount)return '每包可选 1 至 '+maxCount+' 张作品。';
  if(outputs.length>12)return '每张最多 12 种输出，请分批打包。';
  const names=new Set<string>();let pixels=0;
  for(const s of outputs){
    const issue=sizeError(s);if(issue)return issue;
    const name=outputLabel(s);
    if(names.has(name))return name+' 已选，请移除重复规格。';
    names.add(name);pixels+=s.width*s.height;
  }
  return pixels*count>300_000_000?'总像素过多，请减少作品或规格后分批导出。':'';
}
export function localAsset(url:string) {
  if(!/^\/api\/brainstorm\/[a-zA-Z0-9_-]+\/files\/[a-zA-Z0-9_-]+$/.test(url))throw Error('只允许读取当前工作台的作品原件。');
  return url;
}
export function duplicates(sources:Pick<Source,'hash'|'n'>[]) {
  const seen=new Map<string,string[]>();
  for(const {hash,n} of sources)seen.set(hash,[...(seen.get(hash)??[]),n]);
  return [...seen.values()].filter(group=>group.length>1);
}
export const digest=async(data:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
export async function withImage<T>(blob:Blob, task:(img:HTMLImageElement)=>Promise<T>|T) {
  const url=URL.createObjectURL(blob);
  try{
    const img=new Image();img.src=url;
    await img.decode().catch(()=>{throw Error('原图无法解码，请重新获取。')});
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>24_000_000)throw Error('原图尺寸异常或超过 2400 万像素。');
    return await task(img);
  }finally{URL.revokeObjectURL(url)}
}
export async function readSources(entries:Entry[],signal:AbortSignal){
  const sources:Source[]=[];
  const issue=validate(entries.length,[]);if(issue)throw Error(issue);
  let total=0;
  for(const entry of entries){
    const {piece,n}=entry;
    if(piece.status!=='done'||!piece.url)throw Error(n+' 尚未出图。');
    const r=await fetch(localAsset(piece.url),{signal,redirect:'error',mode:'same-origin',cache:'no-store'});
    if(!r.ok)throw Error(n+' 原图读取失败，请关闭后重新打开。');
    const blob=await r.blob();
    const ext=({'image/png':'png','image/webp':'webp','image/jpeg':'jpg'} as Record<string,string>)[blob.type];
    if(!ext||!blob.size)throw Error(n+' 原图为空或类型不支持。');
    total+=blob.size;
    if(total>sourceLimit)throw Error('原图合计超过 96 MB，请分批导出。');
    const hash=await digest(await blob.arrayBuffer());
    signal.throwIfAborted();
    const size=await withImage(blob,img=>({width:img.naturalWidth,height:img.naturalHeight}));
    sources.push({...entry,...size,blob,ext,hash});
  }
  return sources;
}

export const disclaimer='原图逐字节保留。尺寸图为本地排版适配。摄影样机可用 AI 生成空白场景，原设计在本机贴合。样机仅供展示，不代表实际材质、尺寸或印刷成品。';
export function filenames(source:Pick<Source,'n'|'ext'>,outputs:Output[]) {
  if(!/^\d+$/.test(source.n)||!['png','jpg','webp'].includes(source.ext))throw Error('原图编号或格式有误。');
  const prefix=source.n+'/';
  return [prefix+'原图.'+source.ext,...outputs.map(item=>prefix+(item.scene?(item.photo?'摄影样机-':'样机-')+sceneNames[item.scene]:'尺寸')+'-'+dimensions(item)+'.png')];
}
const stripControls=(value:string)=>value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g,' ').trim();
export function deliveryText(sources:Source[],plan:DeliveryPlan,finish:Finish) {
  const warnings=duplicates(sources).map(g=>'重复原图　'+g.join(' / '));
  const method=plan.some(item=>item.outputs.some(o=>!o.scene))?'尺寸适配　'+finishes[finish]+(finish==='cover'?'，边缘内容可能被裁去。':finish==='proposal'?'，保留完整画面。版面有限时只排标题或改用纸白留边，详见清单。':'，完整保留画面。'):'';
  return ['夜航　创意说明','',disclaimer,method,...warnings,'',...sources.flatMap((s,i)=>[
    s.n+'　'+stripControls(s.piece.title),'第 '+s.round.number+' 轮　'+targets[s.round.target]+'　原图 '+dimensions(s),
    stripControls(s.piece.idea),
    ...(plan[i].selected.length?['样机　'+plan[i].label+'　'+plan[i].outputs.filter(o=>o.scene).map(outputLabel).join('、')]:[]),''
  ])].join('\r\n');
}
export function zipWriter(){
  const chunks:Blob[]=[];
  const names=new Set<string>();
  let total=0,finished=false;
  const zip=new Zip((err,data,final)=>{
    if(err)throw err;
    total+=data.byteLength;
    if(total>zipLimit)throw Error('交付包超过 240 MB，请减少作品或尺寸后重新生成。');
    chunks.push(new Blob([new Uint8Array(data)]));finished=final;
  });
  return {
    add(path:string,data:Uint8Array) {
      if(!data.length||names.has(path)||/(^\/|\.\.|\\|:)/.test(path))throw Error('文件为空或路径重复，请检查输出规格。');
      names.add(path);
      const file=new ZipPassThrough(path);
      zip.add(file);file.push(data,true);
    },
    finish(){
      if(!names.size)throw Error('没有可下载的作品。');
      zip.end();
      if(!finished)throw Error('打包未完成。');
      return new Blob(chunks,{type:'application/zip'});
    }
  };
}

export async function buildDelivery(sources:Source[],sizes:Output[],finish:Finish,signal:AbortSignal,progress:(n:number)=>void,choices:Choices={},photos:Photos={}){
  const plan=deliveryPlan(sources,sizes,choices,photos);
  const problem=planError(plan);
  if(problem)throw Error(problem);
  const zip=zipWriter(),files=[],packed:PhotoProof[]=[];
  let completed=0;
  const canvas=document.createElement('canvas');
  try{
    for(const [index,s] of sources.entries()){
      const {outputs}=plan[index];
      const [original,...paths]=filenames(s,outputs);
      signal.throwIfAborted();
      zip.add(original,new Uint8Array(await s.blob.arrayBuffer()));
      files.push({path:original,number:s.n,round:s.round.number,role:'原图',width:s.width,height:s.height,sha256:s.hash});
      progress(++completed);
      if(!outputs.length)continue;
      await withImage(s.blob,async img=>{
        for(const [i,out] of outputs.entries()){
          signal.throwIfAborted();
          if(out.photo&&out.scene){
            // Freeze approved bytes. Do not re-render or contact the image service during export.
            const {blob,sha256,record}=out.photo;
            if(record.sourceSha256!==s.hash||record.target!==s.round.target)throw Error(s.n+' 原件已变化，请重新贴合。');
            const data=await blob.arrayBuffer();
            if(await digest(data)!==sha256)throw Error(s.n+' 摄影样机已变化，请重新贴合。');
            signal.throwIfAborted();
            zip.add(paths[i],new Uint8Array(data));
            packed.push(out.photo);
            files.push({path:paths[i],number:s.n,round:s.round.number,role:outputLabel(out),
              width:out.width,height:out.height,sha256,sourceSha256:s.hash,projection:record});
            progress(++completed);
            continue;
          }
          const layout=renderDesign(canvas,img,out,finish,s);
          const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('无法导出，请减小尺寸。')),'image/png'));
          const data=await blob.arrayBuffer();
          signal.throwIfAborted();
          zip.add(paths[i],new Uint8Array(data));
          files.push({path:paths[i],number:s.n,round:s.round.number,role:out.scene?sceneNames[out.scene]:layout||finishes[finish],
            width:out.width,height:out.height,sha256:await digest(data),sourceSha256:s.hash});
          progress(++completed);
        }
      });
    }
    signal.throwIfAborted();
    zip.add('创意说明.txt',strToU8('\ufeff'+deliveryText(sources,plan,finish)));
    zip.add('manifest.json',strToU8(JSON.stringify({version:2,scenes:plan.map(({n,profile,selected})=>({number:n,profile,selected})),notes:disclaimer,duplicates:duplicates(sources),files},null,2)));
    return {blob:zip.finish(),packed};
  }finally{canvas.width=canvas.height=1}
}
