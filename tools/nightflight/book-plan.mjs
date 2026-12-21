import {createHash} from 'node:crypto';
import {ruleId} from './editorial-policy.mjs';
import {baseSlots,eligibleCuts,mayRetake} from './whole-book.mjs';
const frameSlots=[1,3,7,15,20];
const camera=['scene','product','place','before','after'];
// Describe what is actually embedded. Page position or a planned image alone
// never authorizes changing an approved visual.
export function reviewArt(route,slot,images){
 const {origin,frames}=route.plan??{};
 if(!origin||!images.length)return;
 if(images.some(pic=>pic.sha256===origin.images[0]))return '已选海报';
 if(images.length!==1||!mayRetake(route.plan,slot))return;
 const at=camera.indexOf(frames[slot]);
 const expected=route.photographs?.find(pic=>pic.slot===slot)?.sha256??(at>=0?origin.images[1+at]:null);
 if(expected&&images[0].sha256===expected)return '可补拍内页摄影';
}
const opt=values=>({type:typeof values[0]==='string'?'string':'integer',enum:values});
const list=(items,minItems,maxItems)=>({type:'array',items,minItems,maxItems});
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text={type:'string',maxLength:112};
const prompts=['reason','opening','turn','payoff','finish'];
const peaks=[12,16,18];
export const planSchema=obj({include:list(opt(eligibleCuts),1,6),peak:opt(peaks),
 photos:list(opt(camera),5,5),...Object.fromEntries(prompts.map(p=>[p,text]))});
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function assignBook(answer,origin){
 if(!['A','B','C'].includes(origin.key)||!origin.kv||origin.images?.length!==6||
   !origin.images.every(x=>/^[0-9a-f]{64}$/.test(x))||new Set(origin.images).size!==6)
   throw Error('编排需要本案的一张原图和五张独立配图');
 if(origin.cue&&!/^[0-9a-f]{64}$/.test(origin.cueReceipt))throw Error('缺少导演调度回执');
 const plan=planFor(answer,origin.strategyId,digest(answer),origin.cue);
 return {...plan,origin,binding:digest([origin,plan.receipt])};
}
export function assignedPlan(plan,route){
 if(!validPlan(plan,route.copyId))return false;
 const {slots,frames,strategyId,receipt,policy,origin,binding,...answer}=plan;
 if(!origin)return !binding;
 try{
   const actual=assignBook(answer,origin);
   return origin.key===route.key&&origin.kv===route.kv&&origin.strategyId===route.copyId&&
     receipt===actual.receipt&&binding===actual.binding;
 }catch{return false}
}
export function planFor(value,strategyId,receipt,cue){
 const {include,peak,photos}=value;
 const evidence=[4,5,6].filter(n=>include.includes(n));
 if(!evidence.length||evidence.length>2||include.some(n=>!eligibleCuts.includes(n))||
    new Set(include).size!==include.length||include.includes(9)&&include.includes(11))
   throw Error('include 仅选需要另起一页的可选内容。4、5、6 选一至两项，9 和 11 最多一项。');
 if(!peaks.includes(peak)||prompts.some(k=>typeof value[k]!=='string'||!value[k].trim()||value[k].length>112))
   throw Error('选择完整主视觉、场地示意或体验为高潮。写清开场、转折、记忆点、行动及取舍理由。');
 if(photos.length!==5||!camera.every(x=>photos.includes(x)))throw Error('五个镜头各用一次，顺序由你决定');
 if(!strategyId||!/^[a-f0-9]{64}$/.test(receipt))throw Error('编排缺少可核对的策略和模型记录');
 const slots=direct(baseSlots.filter(n=>!eligibleCuts.includes(n)||include.includes(n)),cue,value.story,peak);
 return {...value,slots,frames:Object.fromEntries(frameSlots.map((n,i)=>[n,photos[i]])),strategyId,receipt,policy:ruleId};
}
export function validPlan(plan,id){
 try{
  const expected=planFor(plan,id,plan.receipt,plan.origin?.cue);
  return plan.policy===ruleId&&plan.strategyId===id&&JSON.stringify(plan.frames)===JSON.stringify(expected.frames)&&
    JSON.stringify(plan.slots)===JSON.stringify(expected.slots);
 }catch{return false}
}
export const writeOrder=plan=>plan?.slots??baseSlots;
export function keepSources(slides,facts){
 const target=slides.find(x=>[4,5,6].includes(x.slot));
 for(const [i,f] of facts.entries()){
   if(slides.some(x=>x.slot===4+i))continue;
   target.notes+='　补充依据　'+[f.conclusion,f.source,f.url,f.boundary].filter(Boolean).join('　');
 }
 if(target.notes.length>2800)throw Error('备注资料超出容量，请重新检查来源');
}
export const planPrompt=[
 '作为比稿提案的总编，先看本案唯一一张已选广告和五张摄影，再决定这本要讲多久、节奏与观众最应该记住的一个画面。此刻不要写逐页稿。只用中文讲这一本，不要提案号或内部顺序，按论证需要决定独立篇幅，勿为凑页而写。',
 '内容编号固定。每册已有 1 开场、3 产品、7 顾客矛盾、8 策略、10 主题、12 主视觉全貌、15 使用方法、16 灯箱、17 比例延展、18 活动、19 验证和 20 收束。这些无需写入 include。',
 'include 仅给值得独立展开的内容编号。4 市场、5 公开观察、6 同类参照选一或两项，其余转备注。需要时可加 2 任务、9 构思铺垫、11 视觉引子、13 独特细节、14 使用情境。9 和 11 最多一项。没有不可代替的新信息就跳过。实际篇幅等于十二加 include 长度。',
 'opening 是开场要抓住的矛盾，turn 是如何从证据转向创意，peak 只选 12 完整原件、16 现场应用、18 真实体验设想之一。payoff 指定这一幕看清的动作和利益，finish 交代收束的决定，reason 说明篇幅及取舍。每项一句，给后续写作和排版使用。',
 '第一张为本案采用的海报。其余依次为本案的 scene 生活照、product 产品、place 场所、before 起点、after 完成照。photos 依次指定 1、3、7、15、20 的配图，五个英文键各用一次。请按实图选择，同一本不重放同一摄影。',
].join('\n');

const leads=['顾客','产品','证据'];
const cueShape=obj({lead:opt(leads),reveal:opt([3,4,5,6,7]),peak:opt(peaks)});
export const cueSchema=obj({A:cueShape,B:cueShape,C:cueShape});
export const cuePrompt=[
 '你是提案导演。按 A、B、C 的三张海报和各自商业任务分配放映节奏。仅给调度指令，具体故事留给各案独立完成。',
 '三个 lead 各用一次。顾客从人的困境进入，产品从操作或物性进入，证据从一个打破常识的观察进入。哪一幅先亮相能让客户马上领会，哪一幅需要慢慢积累期待？',
 'reveal 是第一次给客户看完整海报的放映页码。三本选不同页码，3 至 7 页间，最早和最晚至少相隔三页。选择最合适的时机，不按案号排序。',
 'peak 是最有说服力的一幕。12 是海报揭晓当场，16 是进入现场媒介，18 是顾客体验。按各自赢得客户的方式决定，三本合计至少有两类高潮。'
].join('\n');
export function cueDigest(books){
 const cues=Object.fromEntries(books.map(r=>[r.key,r.plan?.origin?.cue]));
 checkCues(cues);
 const result=digest(cues);
 if(!books.every(r=>r.plan.origin.cueReceipt===result))throw Error('导演调度的回执不匹配');
 return result;
}
export function checkCues(cues){
 const books=[...'ABC'].map(k=>cues[k]);
 const page=books.map(c=>c.reveal);
 if(!leads.every(x=>books.some(c=>c.lead===x))||books.some(c=>!peaks.includes(c.peak)||!cueShape.properties.reveal.enum.includes(c.reveal))||
   new Set(page).size!==3||Math.max(...page)-Math.min(...page)<3||new Set(books.map(c=>c.peak)).size<2)
   throw Error('三种开场各用一次，三本揭晓页不同且首尾相差至少三页，至少两类高潮。');
}
export const storySchema=obj({...planSchema.properties,story:obj({question:text,clue:text,hidden:text,answer:text})});
export const suspense='以客户看见的画面安排信息。story.question 是开场让客户想追问的问题，clue 是开场照片里具体看得到的线索，hidden 是在揭晓前绝不点破的创意关系，answer 是在完整海报中如何一眼解开它。各写一句。配图会按原始摄影居中使用，不能指定或假定局部裁切、删除物件。选图之前先核实整张照片，隐藏的关系在该照片中不能已完整出现。第一张照片有悬念，避免选已有完整答案的合影。把能回应开头的镜头留给收尾。7 的摄影与本页洞察相符，别用已经解决的画面来证明痛点。';
function direct(slots,cue,story,peak){
 if(!cue)return slots;
 if(!leads.includes(cue.lead)||!cueShape.properties.reveal.enum.includes(cue.reveal)||cue.peak!==peak||
    ['question','clue','hidden','answer'].some(k=>!story?.[k]?.trim())||story.question===story.answer)
   throw Error('编排须遵循已分配的开场、揭晓与高潮。分别写清悬念、线索、暂留信息和答案。');
 const first={顾客:7,产品:3,证据:slots.find(n=>[4,5,6].includes(n))}[cue.lead];
 const unique=xs=>[...new Set(xs)].filter(n=>slots.includes(n));
 const lead=unique([1,first,2,7,3,4,5,6,15,8]).slice(0,cue.reveal-1);
 const after=peak===18?[16,17,18]:[18,16,17];
 const order=unique([...lead,12,10,13,7,2,3,4,5,6,8,9,11,15,14,...after,19,20]);
 if(order.length!==slots.length||order[cue.reveal-1]!==12)throw Error('请核对实际揭晓页');
 return order;
}
