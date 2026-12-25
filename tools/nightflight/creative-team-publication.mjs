import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {pythonBinary} from './runtime-dependencies.mjs';
import {buildTeamDeck} from './creative-team-deck.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const inspect=fileURLToPath(new URL('./final-edition.py',import.meta.url));
const requireMatch=(ok,message)=>{if(!ok)throw Error(message)};
const compact=s=>s.normalize('NFKC').replace(/\s/gu,'');
const slug=s=>s.replace(/[^\p{L}\p{N}·-]+/gu,'').slice(0,22)||'提案';
export const originalName=id=>'创意原稿-'+id+'.png';
export const fusionName='主案融合.png';

export function evidence(brief,summary){
  const {brand,product,insight,strategy,concepts}=summary;
  return [
    ['brief','项目简报.md',brief],
    ['research','简报依据.md',brand+'　'+product+'\n\n'+insight+'\n\n依据本次简报推断，未做外部市场调查。'],
    ['strategy','策略主张.md',strategy],
    ['copy','十个方向.md',concepts.map(c=>c.id+'　'+c.title+'\n'+c.idea).join('\n\n')],
  ].map(([stage,name,text])=>({stage,name,kind:'text',bytes:Buffer.from(text)}));
}
export async function matchPptx(deck,route,visual,signal,full=false){
  const {stdout}=await promisify(execFile)(await pythonBinary(),['-I','-B',inspect,'inspect',deck.pptx],
    {timeout:45000,signal,maxBuffer:4*1024*1024});
  const pages=JSON.parse(stdout);
  const count=full&&route.direction?.design?route.slides.length:full?20:7;
  requireMatch(pages.length===count && route.slides.length===count && deck.previews.length===count,'正文、讲稿或预览不齐');
  for (const [i,page] of pages.entries()){
    const {title,body,notes}=route.slides[i];
    const native=compact(page.text.join(''));
    requireMatch(native.includes(compact(title)) && native.includes(compact(body)) &&
      notes.trim() && compact(page.notes.join('')).includes(compact(notes)),
      route.key+' 版第 '+(i+1)+' 页正文或讲稿与定稿不符');
    if((full?[11,15,16]:[3,5]).includes(full&&route.slides[i].slot?route.slides[i].slot-1:i))requireMatch(page.images.some(a=>a.sha256===visual.sha256),route.key+' 版主视觉和应用页没有保留同一原件');
  }
}

export async function publishTeam({brief,dir,signal,onEvent},result){
  const {brand,product,insight,strategy,concepts,votes,decision,fusion,reviews,scenes,routes,receipts}=result;
  const files=evidence(brief,result);
  for(const f of files)f.sha256=hash(f.bytes);
  const originals=new Map(concepts.map(c=>[c.id,c]));
  const finalKv=reviews.every(r=>r.pick==='fusion')?'fusion':decision.main;
  requireMatch(votes.length===2 && reviews.length===2 && originals.size===10 && originals.has(decision.main) &&
    originals.has(decision.borrow) && decision.borrow!==decision.main && routes.length===3 &&
    new Set(routes.map(r=>r.kv)).size===3 && routes.every((r,i)=>r.key==='ABC'[i] &&
      r.kv===[finalKv,...decision.backups][i]),'主案、备选或复核依据不完整');
  const candidates=concepts.map(({id,title,idea,path,sha256})=>{
    const file=originalName(id);
    files.push({name:file,stage:'visual',kind:'image',path,sha256});
    return {id,title,idea,file};
  });
  for(const [name,image] of [[fusionName,fusion],['使用场景.png',scenes.user],['产品细节.png',scenes.product],['媒介底图.png',scenes.board]]){
    files.push({name,stage:'visual',kind:'image',path:image.path,sha256:image.sha256});
  }
  const finished=[];
  for(const route of routes){
    signal.throwIfAborted();
    const {key,theme,why,kv}=route;
    const visual=kv==='fusion'?fusion:originals.get(kv);
    requireMatch(visual && theme?.trim(),'提案与原稿对应失败');
    onEvent({stageId:'layout',text:'正在排版 '+key+'「'+theme+'」，核对每页正文、备注与原图。'});
    const deck=await buildTeamDeck({dir,signal,key,brand,product,theme,slides:route.slides,focus:Number(route.focus)/100,poster:visual.path,
      photos:{scene:scenes.user.path,product:scenes.product.path},background:scenes.board.path});
    await matchPptx(deck,route,visual,signal);
    const pptx=slug(brand)+'-'+key+'-'+slug(theme)+'.pptx';
    files.push({name:pptx,path:deck.pptx,kind:'pptx',stage:'layout',sha256:hash(await readFile(deck.pptx,{signal}))});
    const slides=[];
    for(const [i,path] of deck.previews.entries()){
      const preview='预览-'+key+'-'+(i+1)+'.png';
      const bytes=await readFile(path,{signal});
      requireMatch(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' && bytes.readUInt32BE(16)*9===bytes.readUInt32BE(20)*16,'预览图不完整');
      files.push({name:preview,path,kind:'image',stage:'layout',sha256:hash(bytes)});
      slides.push({...route.slides[i],preview});
    }
    finished.push({key,theme,why,focus:route.focus,kv:kv==='fusion'?fusionName:originalName(kv),pptx,slides});
  }
  onEvent({stageId:'final',text:'三套提案排版完毕，正在核对文件与选稿记录。'});
  const team={version:1,identity:{brand,product},insight,strategy,candidates,brand:votes[0],shopper:votes[1],
    decision,fusion:fusionName,reviews,routes:finished,
    progress:'主推「'+finished[0].theme+'」和两套备选已生成。'+(finalKv==='fusion'?'两次复核都选了融合稿。':'复核有保留，主案沿用原稿。')+'请审看三套提案。'};
  const bytes=Buffer.from(JSON.stringify({version:1,brief,team,receipts,
    prompts:concepts.map(({id,title,prompt})=>({id,title,prompt})),
    outputs:files.map(({name,sha256})=>({name,sha256}))},null,2));
  files.push({name:'创意团队记录.json',kind:'text',stage:'final',bytes,sha256:hash(bytes)});
  return {files,team};
}
