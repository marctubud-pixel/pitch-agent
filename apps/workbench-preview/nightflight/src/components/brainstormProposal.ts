import { fileIssue } from '../live';
import { readSources, withImage, type Entry, type Source } from './brainstormArchive';
import { code, targets, type Round } from './brainstormTypes';

// The proposal accepts fewer images than the next brainstorm or a download.
export const proposalLimit=4;
export const galleryEntries=(rounds:Round[]):Entry[]=>rounds.flatMap(round=>
  round.images.map((piece,i)=>({piece,round,n:code((round.number-1)*10+i)})));

export function proposalEntries(rounds:Round[],ids:string[]){
  if(!ids.length||ids.length>proposalLimit)throw Error('一份提案可带入 1 至 4 张作品，请调整勾选。');
  const entries=galleryEntries(rounds).filter(({piece})=>ids.includes(piece.id));
  if(entries.length!==ids.length||new Set(entries.map(e=>e.n)).size!==ids.length||
    entries.some(({piece})=>!piece.url||piece.status!=='done')){
    throw Error('勾选的作品不完整，请重新勾选已出图的作品。');
  }
  return entries;
}

async function proposalImage({blob,ext,n}:Source){
  if(ext==='webp'){
    blob=await withImage(blob,async img=>{
      const canvas=document.createElement('canvas');
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      try{
        const ctx=canvas.getContext('2d');
        if(!ctx)throw Error('无法将图片转换为 PNG。');
        ctx.drawImage(img,0,0);
        return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
          b=>b?resolve(b):reject(Error('无法将图片转换为 PNG。')),'image/png'));
      }finally{canvas.width=canvas.height=1}
    });
    ext='png';
  }
  if(blob.size>8*1024*1024)throw Error('作品 '+n+' 超过单张 8 MB 的限制，请更换作品。');
  return new File([blob],'脑暴-'+n+'.'+ext,{type:blob.type});
}

// Link only files we created in this draft, never a similarly named upload.
const directions=new WeakMap<File,string>();
export const originalDirection=(file:File)=>directions.get(file);
export function restoreDirection(file:File,original?:string){
  if(original?.startsWith('「'+file.name+'」脑暴采用方向　'))directions.set(file,original);
}
export function withoutProposalImage(brief:string,file:File){
  const original=directions.get(file);
  if(!original)return {brief,warning:''};
  const block='\n\n'+original+'\n\n';
  if(brief.includes(block) && brief.indexOf(block)===brief.lastIndexOf(block)){
    return {brief:brief.replace(block,'\n\n'),warning:''};
  }
  // Keep edits if the source text no longer matches verbatim.
  return {brief:brief.replace('「'+file.name+'」脑暴采用方向　','构思（仅文字）　'),
    warning:'图片已移除，改过的文字已保留，请核对需求。'};
}

export async function proposalDraft(entries:Entry[],signal:AbortSignal) {
  const images:File[]=[];
  for(const entry of entries){
    signal.throwIfAborted();
    const [source]=await readSources([entry],signal);
    images.push(await proposalImage(source));
  }
  signal.throwIfAborted();
  const rounds=[...new Set(entries.map(e=>e.round))];
  const briefs=[...new Set(rounds.map(r=>r.brief).filter(Boolean))];
  const files=[...images];
  const compose=(attach:boolean)=>{
    const parts:string[]=[];
    const seen=new Map<string,number>();
    for(const round of rounds){
      const {brief,seed,number,target}=round;
      const first=seen.get(brief);
      if(brief&&!first){
        seen.set(brief,number);
        if(attach){
          const name=briefs.length===1?'脑暴原始简报.txt':'脑暴-第'+number+'轮简报.txt';
          files.push(new File([brief],name,{type:'text/plain'}));
          parts.push('完整原始简报见附件「'+name+'」。');
        }else parts.push(brief);
      }
      const shared=first&&briefs.length>1?' · 沿用第 '+first+' 轮简报':'';
      parts.push('第 '+number+' 轮 · '+targets[target]+shared);
      if(seed)parts.push('创意原点　'+seed);
      entries.forEach((entry,i)=>{
        if(entry.round!==round)return;
        const text=('「'+images[i].name+'」脑暴采用方向　'+entry.piece.title+'\n'+entry.piece.idea).replace(/\r\n?/g,'\n');
        directions.set(images[i],text);
        parts.push(text);
      });
    }
    parts.push('请根据以上内容发展一份提案，品牌与产品信息以原始简报为准。');
    return parts.join('\n\n');
  };
  let brief=compose(false);
  if(briefs.some(b=>b.length>60000)||brief.length>64000)brief=compose(true);
  if(brief.length>64000)throw Error('创意说明超过提案字数上限，请减少勾选后重试。');
  const issue=fileIssue(files);
  if(issue)throw Error(issue+' 请调整勾选后重试。');
  return {brief,files};
}
