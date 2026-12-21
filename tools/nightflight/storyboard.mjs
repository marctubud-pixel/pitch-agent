import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {readWithReceipt} from './book-director.mjs';
import {cuePrompt,cueSchema,checkCues,storySchema,planPrompt,planFor,assignBook} from './book-plan.mjs';
import {independentCalls} from './call-checkpoints.mjs';
import {makePhotos,shotList,activationPhotos,retakePhotos,retakeOrder} from './full-photos.mjs';

const keys=[...'ABC'];
const slots=[1,3,7,15,20];
const ids=['scene','product','place','before','after'];
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text={type:'string',maxLength:130};
const shot=obj({show:text,hide:text});
const by=(names,fn)=>Object.fromEntries(names.map((n,i)=>[n,fn(n,i)]));
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const image=f=>({...f,mediaType:'image/png'});
function requireThat(ok,msg){if(!ok)throw Error(msg)}
function nonempty(s){return typeof s==='string'&&s.trim().length>1}
const schema=cue=>obj({script:obj({...storySchema.properties,peak:{type:'integer',enum:[cue.peak]}}),
 frames:obj(by(slots,()=>shot)),activity:shot});

function prepare(value,route,cue){
 const {script,frames,activity}=value;
 const plan=planFor(script,route.id,digest(script),cue);
 const entries=[...Object.values(frames),activity];
 requireThat(entries.every(x=>nonempty(x.show)&&nonempty(x.hide)&&x.show.trim()!==x.hide.trim())&&
   new Set(entries.map(x=>x.show.trim())).size===entries.length,'每个镜头须分别写明看得见的动作和不该出现的事物，六个画面不要重复');
 return by(script.photos,(id,i)=>{
   const slot=slots[i],page=plan.slots.indexOf(slot)+1;
   const before=page<cue.reveal;
   return {slot,page,...frames[slot],phase:before?'揭晓前，只留线索':'揭晓后，兑现利益',
     ...(before?{withhold:script.story.hidden}:{})};
 });
}

export async function planShoot(job,images,strategies,art){
 const brief=job.project.brief;
 job.onEvent('导演先看三张采用海报，再定开场、揭晓和每个镜头的取舍。');
 const direct=await readWithReceipt(job,'directBooks',[cuePrompt,JSON.stringify({简报:brief,三案:strategies})].join('\n'),images.map(image),cueSchema,v=>{
   checkCues(v);return by(keys,k=>v[k]);
 });
 const books=await independentCalls(keys,async(key,i)=>{
   const cue=direct.result[key],route=strategies[i];
   const prompt=['你是提案分镜导演。所附只有本案已经采用的海报。先决定讲述篇幅和顺序，再编写拍摄单。不得更换海报、改变策略或承诺书外服务。',
     ...planPrompt.split('\n').slice(1,4),
     '镜头要支持本页承担的任务。15 的操作摄影要能看清全套必要的操作部件，但只需表现一个真实动作。揭晓后的使用图不能隐藏说明操作所需的物件。把握好产品造型和操作者的连续性，避免同一产品的外观在各张图之间变化。',
     'script.photos 按内容编号 1 封面、3 产品、7 顾客矛盾、15 使用、20 收束分配五个不同摄影键。scene 人物生活照、product 实物细节、place 环境、before 起点、after 完成，每键恰好一次。frames 按上述五个内容编号分别填写实际拍摄内容，activity 是揭晓后现场体验建议的预案，须呼应策略。每幅 show 只指定一个一眼可见的动作或线索，hide 指出本镜头不要拍的干扰物、错误状态或提前泄露的结果。单张真实横幅生活摄影，无字，无对比拼贴。不要要求精确计数、无关布景或细小标识。',
     'story.question 开场悬念、clue 第一张可见的线索、hidden 直到揭晓才看到的独有组合、answer 海报如何解答。每项一句。按实页判断，1开场后先放 lead 指向的内容，再按入选的 2、7、3、4、5、6、15、8 排至揭晓前，已放过的跳过。所有前段照片都只给线索，绝不完整呈现隐藏关系。7 要拍尚未解决的情境，20 给行动和情绪回应。创意在完整海报里揭晓，不需要在每张照片重演它。',
     JSON.stringify({简报:brief,本案策略:route,调度:cue,摄影:art[i].lens})].join('\n');
   const r=await readWithReceipt(job,'shotPlan-'+key,prompt,[image(images[i])],schema(cue),v=>{prepare(v,route,cue);return v});
   job.onEvent(key+' 案先定镜头 · 第 '+cue.reveal+' 页揭晓 · '+r.result.script.story.question);
   return {key,cue,routeId:route.id,plan:r.result,trace:r.trace};
 });
 return {cues:direct.result,direct:direct.trace,books};
}

// An adverse read is an instruction to change its image, never a reason to
// reroll the vote. Re-read the sequence with the replacement in position.
export async function shootUntilClear(orders,draw,check,onEvent,max=3){
 let pending=orders;
 const latest={},attempts=[],seen=new Set();
 for(let attempt=1;attempt<=max;attempt++){
   const fresh=await draw(pending,attempt,{...latest});
   requireThat(fresh.length===Object.keys(pending).length&&new Set(fresh.map(x=>x.id)).size===fresh.length,'定向重拍数量不符');
   for(const f of fresh){
     requireThat(pending[f.id]&&f.sha256&&!seen.has(f.sha256),'镜头缺失或使用了旧图');
     latest[f.id]=f;seen.add(f.sha256);
   }
   const photos=Object.keys(orders).map(id=>latest[id]);
   const readout=await check(photos,attempt);
   const redo=Object.keys(orders).filter(id=>readout.result[id].repair.trim());
   attempts.push({attempt,changed:fresh.map(f=>({id:f.id,sha256:f.sha256,receipt:f.receipt})),...readout});
   if(!redo.length)return {photos,attempts};
   pending=by(redo,id=>({...orders[id],retry:attempt,correction:readout.result[id].repair}));
   onEvent('镜头未通过 · '+redo.map(id=>id+' '+pending[id].correction).join('、'));
 }
 throw Object.assign(Error('叙事验图未通过，保留原回执并暂停排版。'+Object.values(pending).map(x=>x.correction).join('、')),{attempts});
}

async function firstLook(job,key,photos){
 const fields=obj(by(photos.map(p=>p.id),()=>text));
 return readWithReceipt(job,'shotBlind-'+key,'你是第一次看到这些照片的人。按附件顺序 '+photos.map(p=>p.id).join('、')+
   '，各写一句实眼可见的人、物、动作、情绪及已经发生的结果。只说图上确实有的，认不出就明确写出，勿猜品牌与创意意图。',photos.map(image),fields,v=>{
    requireThat(Object.values(v).every(nonempty),'逐张描述画面');return v;
 });
}
async function inspect(job,key,ref,photos,orders,story,blind){
 const names=photos.map(p=>p.id);
 const fields=obj(by(names,()=>obj({seen:text,repair:text})));
 const prompt=['你负责排版前验图。第一张为确定的广告，仅用来理解谜底，其余按下列次序对应摄影原图。实际像素优先。先看线索能否成立，逐张核对该阶段能看到什么、不能看到什么，再检查前后顺序是否自相矛盾、海报能否回答开头。不要把完整海报算成提前泄露。出现品类本身不等于泄底，必须有完整的隐藏关系。短句写出 seen 作为证据。标为仅供对照的原镜头只用于判断衔接，已验镜头不能重审，问题只定位到本次新镜头。',
   '只在主要动作缺失、关键事实或物理关系错误、不能支撑本页任务、关键关系提前揭晓时，给该张 repair 写一句能执行的重拍指令，原片合格必须填空字符串。若序列不成立，明确归到须改变的那一张。无关细节、合理取景变化和审美偏好不返修。不能以之后改文案或裁图补救。不要要求内页照片显示广告文字。',
   JSON.stringify({简报:job.project.brief,叙事:story,镜头顺序:names.map(id=>({id,...orders[id]})),前段盲读:blind?.result})].join('\n');
 const r=await readWithReceipt(job,'shotCheck-'+key,prompt,[image(ref),...photos.map(image)],fields,v=>{
   requireThat(names.every(n=>nonempty(v[n].seen)&&(!v[n].repair.trim()||nonempty(v[n].repair))),'请对每个镜头提供实图证据');return v;
 });
 return {result:r.result,trace:r.trace,...(blind?{blind:{result:blind.result,trace:blind.trace}}:{})};
}
// A linked repair uses its own rejected photograph as the edit source. Supply
// neighbouring frames from the same side of the reveal. The director can
// shoot the action first, independently of presentation order.
// Never use another rejected frame as an anchor before it has been replaced.
export async function redrawSequence(orders,pending,latest,shoot,lead){
 const sequence=Object.keys(orders).sort((a,b)=>orders[a].page-orders[b].page);
 const active=new Set(Object.keys(pending)),current={...latest},result=[];
 if(lead)requireThat(active.has(lead),'主镜头必须来自被退回的画面');
 for(const id of lead?[lead,...sequence.filter(x=>x!==lead)]:sequence){
   const index=sequence.indexOf(id);
   if(!active.has(id))continue;
   const eligible=k=>!active.has(k)&&current[k]&&orders[id].phase===orders[k].phase;
   const ids=[id,sequence.slice(0,index).reverse().find(eligible),sequence.slice(index+1).find(eligible)].filter(Boolean);
   const samples=ids.map(k=>({...current[k],position:orders[k].page}));
   const batch=await shoot({[id]:pending[id]},samples);
   requireThat(batch.length===1&&batch[0].id===id&&batch[0].sha256!==current[id].sha256,'补拍镜头未更新');
   active.delete(id);current[id]=batch[0];result.push(batch[0]);
 }
 return result;
}
export function pickupSchema(names){
 return obj({lead:{type:'string',enum:names},cause:text,setup:{type:'string',maxLength:320},
   shots:obj(by(names,()=>obj({camera:{type:'string',maxLength:290},useAdjacent:{type:'string',enum:['yes','no']}})))});
}
async function directPickup(job,book,pending,latest,orders){
 const names=Object.keys(pending);
 const spec=pickupSchema(names);
 const prompt=['你是负责实景连戏的摄影导演。附件依次为被退回的现场照片。先找出重拍指令和实际画面之间的空间矛盾。选择最难拍、最能决定其他镜头的动作做 lead，先拍这张。需要时从动作完成的画面往回拍一刻，放映次序不变。',
 '说明原因 cause。setup 给出能成立的具体空间尺寸比例、道具占画幅比例、位置、机位。用与旧图有显著区别且可执行的摄影指令，让原本要传达的物理关系真的发生。不要仅复述返修意见，不能假设后期裁图。线索如涉及空间占用或相对大小，要通过边界、比例或接触关系明白表达。只描述实际布景，不写广告。不可改产品事实、原镜头任务、隐藏要求或设计。',
 'shots 按指定键各给完整 camera。相同空间的跟拍画面用 useAdjacent=yes，锁住刚拍好的同场主镜头，只加减这一刻的动作或物件。完全不同的场景或特写可独立拍，lead 无须依赖未重拍的照片。优先让观众不读文字就看懂因果。不得要求图中添加文字、尺寸标记或拼图。',
 JSON.stringify({简报:job.project.brief,问题:book.plan.script.story,附件顺序:names,被退回:pending,其他镜头:orders})].join('\n');
 const plan=await readWithReceipt(job,'directPickup-'+book.key,prompt,names.map(n=>image(latest[n])),spec,v=>{
    requireThat(names.includes(v.lead)&&nonempty(v.cause)&&nonempty(v.setup)&&names.every(n=>nonempty(v.shots[n]?.camera)),'请给每张待补照片写清机位');
    return v;
 });
 return plan;
}
export async function shootBook(job,book,ref,strategies,art){
 const {key,cue,plan}=book;
 const orders=prepare(plan,strategies[keys.indexOf(key)],cue);
 const shoot=(subset,continuity)=>makePhotos({...job,book:key,orders:subset,continuity,ref,strategies,art,brief:job.project.brief});
 const draw=async(pending,attempt,latest)=>{
   if(attempt===1||attempt===2&&Object.keys(pending).length===1)return shoot(pending);
   job.onEvent(key+' 案 · 摄影导演对照退回原图安排机位和补拍次序。');
   const {trace,result}=await directPickup(job,book,pending,latest,orders);
   (book.pickups??=[]).push({attempt,result,trace});
   job.onEvent(key+' 案 · 先补拍第 '+orders[result.lead].page+' 页。'+result.cause);
   return redrawSequence(orders,pending,latest,(part,refs)=>{
     const [id]=Object.keys(part),camera=result.shots[id];
     const linked=refs.slice(1).filter(f=>pending[f.id]||Object.keys(pending).length===1);
     linked.sort((a,b)=>Number(b.id===result.lead)-Number(a.id===result.lead));
     const guide={setup:result.setup,camera:camera.camera,director:trace.sha256};
     return shoot({[id]:{...part[id],guide}},camera.useAdjacent==='yes'&&linked.length?[refs[0],linked[0]]:[refs[0]]);
   },result.lead);
 };
 const check=async photos=>{
   const ordered=[...photos].sort((a,b)=>orders[a.id].page-orders[b.id].page);
   const blind=await firstLook(job,key,ordered.filter(f=>orders[f.id].page<cue.reveal));
   return inspect(job,key,ref,ordered,orders,plan.script.story,blind);
 };
 const {photos,attempts}=await shootUntilClear(orders,draw,check,s=>job.onEvent(key+' 案 · '+s));
 book.attempts=attempts;
 job.onEvent(key+' 案 · 五个镜头的叙事已核对，第 '+attempts.length+' 次通过。');
 return photos;
}

function matches(trace,step,answer,inputs){
 return trace?.step===step&&trace.calls?.[0]?.requestId&&trace.calls[0].inputPacketHash&&trace.calls[0].model&&trace.sha256===digest(answer)&&
   JSON.stringify(trace.inputs)===JSON.stringify(inputs);
}
export function verifiedPlan(storyboard,origin,route){
 const {key,cue,images}=origin;
 const book=storyboard.books[keys.indexOf(key)];
 requireThat(book?.key===key&&book.routeId===route.id&&digest(book.cue)===digest(cue)&&
   matches(book.trace,'shotPlan-'+key,book.plan,[images[0]]),'分镜与采用图或商业策略不符');
 const orders=prepare(book.plan,route,cue);
 const sorted=Object.keys(orders).sort((a,b)=>orders[a].page-orders[b].page);
 const hashes=sorted.map(id=>images[ids.indexOf(id)+1]);
 const last=book.attempts.at(-1),blind=last?.blind;
 const first=sorted.filter(id=>orders[id].page<cue.reveal);
 requireThat(first.length&&matches(blind?.trace,'shotBlind-'+key,blind?.result,hashes.slice(0,first.length))&&
    first.every(id=>nonempty(blind.result[id]))&&matches(last?.trace,'shotCheck-'+key,last?.result,[images[0],...hashes])&&
    ids.every(id=>nonempty(last.result[id]?.seen)&&last.result[id].repair.trim()===''),'镜头未通过叙事验图，或当前原图与验图记录不符');
 const {frames,activity,script}=book.plan;
 return assignBook(script,{...origin,camera:{frames,activity,check:last.trace.sha256,blind:blind.trace.sha256,plan:book.trace.sha256}});
}

// Include the unchanged neighbouring photographs in actual page order.
// Only the newly requested slots can receive a repair or spend another draw.
async function revisionSequence(job,route,files){
 const {frames,origin}=route.plan;
 const originals=shotList(route.key,true);
 const old=async(name,expected)=>{
   const f=job.project.artifacts.find(a=>a.name===name);
   const sha256=createHash('sha256').update(await readFile(f.path,{signal:job.signal})).digest('hex');
   requireThat(!expected||sha256===expected,'精修摄影依据发生变化');
   return {...f,sha256};
 };
 const poster=await old(route.kv,origin.images[0]);
 const orders={},photos=[],changed=[];
 for(const slide of route.slides){
   const slot=slide.slot,id='view'+slot;
   const fresh=files.find(f=>(f.slot??18)===slot);
   const prior=route.photographs.find(pic=>pic.slot===slot);
   if(!frames[slot]&&slot!==18&&!fresh&&!prior)continue;
   const f=fresh??(prior?await old(prior.name,prior.sha256):slot===18?
     await old('活动示意-'+route.key+'.png'):await old(originals[frames[slot]],origin.images[ids.indexOf(frames[slot])+1]));
   const request=route.history.at(-1).retakes.find(x=>x.slot===slot);
   const task=slot===18?'按最终活动建议核对，建议优先于拍摄预案':request?.prompt;
   orders[id]={...(slot===18?origin.camera.activity:request?retakeOrder(route,request):origin.camera.frames[slot]),title:slide.title,body:slide.body,
     task:fresh?task:'仅供对照',...(route.plan.slots.indexOf(slot)<origin.cue.reveal-1?{withhold:route.plan.story.hidden}:{})};
   if(fresh)changed.push(slot);
   photos.push({...f,id,slot});
 }
 requireThat(changed.length===files.length,'重拍镜头未落到指定内容');
 const opening=photos.filter(f=>orders[f.id].withhold);
 const blind=opening.some(f=>changed.includes(f.slot))?await firstLook(job,route.key,opening):null;
 const verdict=await inspect(job,route.key,poster,photos,orders,route.plan.story,blind);
 return {changed,...verdict};
}
export async function refineShots(job,route,d,redraw,round){
 const orders=d.retakes.map(request=>({route,request}));
 const activation=correction=>activationPhotos({...job,correction,project:{...job.project,creativeTeam:{...job.project.creativeTeam,routes:[route]}}});
 let fresh=redraw?await activation():[];
 let replacements=await retakePhotos(job,orders,round);
 const reads=[];
 if(!route.plan?.origin?.camera||!fresh.length&&!replacements.length)return {fresh,replacements,reads};
 const seen=new Set();
 const available=Math.max(1,4-round);
 for(let pass=1;pass<=available;pass++){
   const files=[...fresh,...replacements];
   const verdict=await revisionSequence(job,route,files);
   const rejected=verdict.changed.filter(n=>verdict.result['view'+n].repair.trim());
   reads.push({...verdict,images:files.map(f=>f.receipt)});
   if(!rejected.length)return {fresh,replacements,reads};
   const fix=n=>verdict.result['view'+n].repair;
   const reason=rejected.map(n=>'第 '+(route.slides.findIndex(s=>s.slot===n)+1)+' 页 '+fix(n)).join('、');
   job.onEvent(route.key+' 案 · 定向补拍未通过 · '+reason);
   if(pass===available||files.some(f=>seen.has(f.sha256)&&rejected.includes(f.slot??18)))return {failed:{reason,reads}};
   files.forEach(f=>seen.add(f.sha256));
   if(rejected.includes(18))fresh=await activation({pass,reason:fix(18)});
   const redo=orders.filter(o=>rejected.includes(o.request.slot)).map(({request})=>({route,
     request:{...request,prompt:request.prompt+'。针对上次画面修正 '+fix(request.slot)}}));
   replacements=[...replacements.filter(f=>!rejected.includes(f.slot)),...await retakePhotos(job,redo,round)];
 }
 throw Error('超出本案返修范围');
}
