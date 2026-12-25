import {invalidOutput} from './call-checkpoints.mjs';
import {guardClaims} from './brand-choice.mjs';
import {lane} from './route-strategy.mjs';

const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text=maxLength=>({type:'string',maxLength});
export const conceptSchema=object({title:text(60),idea:text(320),prompt:text(1800)});
const reading=object({
  detail:text(50),effect:text(88),feeling:text(88),brand:text(88),risk:text(90),
  verdict:{type:'string',enum:['clear','limited','revise']},
});
const keyed=(items,fn)=>Object.fromEntries(items.map(c=>[c.id,fn(c)]));
export const creativeRule=[
  '各案 visualIdea 是要检验的创意假设，三组都要尝试让同一处关系既有趣、又体现商品如何起作用、让人想到一个生活片段并联系到品牌。不要把人物、产品和标志分三块陈列。不要为巧思牺牲实际操作和产品事实。',
  '每组首稿按原定画面落实细节。其余稿保留同一个商业选择和真实作用，但必须探索不同的视觉发现。至少一次尝试让受作用的物件本身暗示不在场的人、过去的动作或未来想做的事，至少一次挑战最常见的品类画法。可用轮廓、负形、比例、动作或反差创造第二层含义，不能仅换角度。艺术想象不可伪装成产品实测，不硬套同一比喻。',
  'idea 简明说明构思和可能的误读。prompt 只描述实际能画的单幅现场与准许印字，不解释寓意、预期感受、创作动机或策略，不泄露稿号。每稿约一百八十字。'
].join('\n');

// The reader sees only executable descriptions. Never show the story the
// writer hoped to tell. This predicts misreads, it is not a verdict on pixels.
async function readFrames(request,blind,items,step){
  return request(step,[
    '你只拿到画面文字草案，没有看成图。逐张判断画出来可能读到什么，简报只用来核实条件。忽略作者加入的形容词和解释，不把简报写的愿望当成画面证据。',
    '每稿 detail 从该稿制图描述中逐字摘一处可见的动作或形态，连续四至二十四字，不改标点。effect 从这个细节怎么读出实际用途或结果。feeling 不依赖笑脸，能从哪些动作或痕迹联想到谁刚做过什么、能继续做什么。brand 遮住文字、换同品还损失什么联想。读不到就明确说看不出。risk 写最值得警惕的误读。各用一句话，不打总分。',
    'verdict 只按实质问题判断。clear 表示细节能兼顾真实功能和人的处境并能联想到品牌。limited 表示用途能读出但情绪或品牌仍弱，保留作对照。revise 只用于用途无法辨认、违背简报、动作不成立、夸大承诺或必须听解释才懂的画面。不能要求每稿都有消费者肖像或虚构产品差异。',
    blind,JSON.stringify(keyed(items,c=>c.prompt))
  ],[],object(keyed(items,()=>reading)),rows=>{
    for(const {id,prompt} of items){
      const quote=rows[id].detail;
      if(quote.length<4||!prompt.includes(quote))
        throw invalidOutput(id+' 的画面依据须从同编号制图描述逐字摘录连续四至二十四字，不能补写。');
    }
  });
}

const choice=(...values)=>({type:'string',enum:values});
const match=object({link:choice('shared','separate'),value:choice('visible','missing'),
  feeling:choice('matched','evoked','missed'),experience:text(80),brand:choice('linked','generic'),reason:text(108)});

// Only after the independent reading may another call see the intended meaning.
// The first account is immutable, even if the reviewer can now explain the idea.
async function compareIntent(request,items,routes,reads,step){
  return request(step,[
    '对照每张的原定构思和不看解释的独立读法。评的是独立读法实际说出了什么，不评价作者文笔，禁止替读者补全意思。仅在读法里有具体依据时承认读到了。读者自己的 verdict 不是依据。',
    'link 看第一眼有趣的变化和产品解决问题是否来自同一处可见关系，shared 同一处，separate 只能分开讲或缺乏趣味。value 看实际用处或结果是否被读出来，visible 读出，missing 缺失或误解。',
    'feeling 区分三种程度。matched 指读者已经说出原定情感取舍，意思相同即可。evoked 指即使没说出主张或态度，读者已自发从一个痕迹、动作或具体关系想起原案珍视的个人经历，超出产品操作本身。只有地点、使用步骤、处理完可以离开，或需要看作者说明才能补出经历，都选 missed。绝不推断购买意愿。',
    '只有评为 evoked 时，experience 必须逐字摘录该编号独立读法中 feeling 一栏能证明这段经历的连续原话，四至四十字，不加引号。其余填无。',
    'brand 在独立读法里，有与这个品牌名字或可辨识做法的具体双关或关系才选 linked。只复述品类用途或印字选 generic。reason 具体对照最关键的误差，未兑现的意思不能当成现有效果。每项只写一句。',
    JSON.stringify(keyed(items,c=>{
      const {verdict,...read}=reads[c.id];
      return {原定构思:(routes.byShot?.[c.id]??routes[lane(c.id)]).visualIdea,初稿用意:c.idea,独立读法:read};
    }))
  ],[],object(keyed(items,()=>match)),out=>{
    for(const {id} of items){
      const {feeling,experience}=out[id];
      if(feeling==='evoked'&&(experience.length<4||!reads[id].feeling.includes(experience)))
        throw invalidOutput(id+' 的生活联想需逐字摘自本稿盲读 feeling，无法定位就填 missed 和无。');
    }
  });
}
function expression(read,check){
  if(read.verdict!=='clear'||check.link!=='shared'||check.value!=='visible'||check.brand!=='linked')return 'control';
  if(check.feeling==='matched')return 'aligned';
  return check.feeling==='evoked'?'echo':'control';
}
const blocked=(read,check)=>read.verdict==='revise'||check.value==='missing';
export async function reviewFrames({request,blind,items,routes,say,validate,search}){
  if(search){
    // Independent proposals are compared with their own promises, not a
    // prescribed first shot from the previous three-deck workflow.
    const byShot=keyed(items,c=>{
      const proposal=search.pool[search.selected[Number(c.id)-1]];
      return {visualIdea:{detail:proposal.hook,effect:proposal.use},form:proposal.form};
    });
    routes=Object.assign([], {byShot});
  }
  await say('visual','先遮住构思说明，核对十个画面的产品作用、生活感受和品牌联想。');
  const before=await readFrames(request,blind,items,'readFrames');
  await say('visual','对照原意，区分看懂用法和读到用户感受。');
  const intent=await compareIntent(request,items,routes,before,'compareIntent');
  const choices=keyed(items,c=>expression(before[c.id],intent[c.id]));
  const mandatory=items.filter(c=>blocked(before[c.id],intent[c.id]));
  // Preserve useful direct demonstrations. Rework at most one additional
  // interpretation per route, prioritising a missed human experience.
  const failed=[...mandatory];
  for(const i of routes.keys()){
    const group=items.filter(c=>lane(c.id)===i);
    const optional=group.filter(c=>!mandatory.includes(c)&&choices[c.id]==='control');
    const candidate=optional.find(c=>intent[c.id].feeling==='missed'&&intent[c.id].brand==='linked')
      ??optional.find(c=>intent[c.id].feeling==='missed')
      ??(group.every(c=>choices[c.id]==='control')?optional[0]:null);
    if(candidate)failed.push(candidate);
  }
  const record={before,intent,choices};
  if(!failed.length)return {items,record};
  const originals=keyed(failed,c=>c);
  await say('visual','只修订有误读或遗漏关键感受的构思 '+failed.map(c=>c.id).join('、')+'，其余保留。');
  const patched=await request('fixFrames',[
    '只重写下列有问题的画面。按同编号策略、简报和问题逐一修正，保住原来有价值的构思。用一处明确的可见改变排除误读，不增添说明文字或虚构效果。给出完整 title、idea、prompt。',
    '如果已经看懂功能却读不到生活感受，就停止微调产品演示。原定画法是失败样本，保住商业取舍、被读懂的利益、实际用法和用户明确锁定的内容，其余道具、机位、造型都可重想。把最容易丢掉的那段经历放大到第一眼，功能恰好发生在最吸引人的地方。',
    '在两种不同思路里择优。一种是让人舍不得放下的具体人、物或活动，在产品作用的材料、轮廓或空间里形成一眼能认出的第二层形象，让产品动作恰好改变它。另一种让使用者在同一个瞬间自然做出只有顾虑解除才会做的下一步。可保留真实的起因作呼应，让观众不看标题也能认出谁经历了什么。不同稿选不同构思，桌上添一个道具、换一根线或多一张笑脸都不够。',
    '刻意造型要读成广告比喻，不能冒充实测效果。不能编造产品结构、顾客评价、同类优势或新服务。别遗漏本案名字和画面动作的具体联系。若原图有事实或操作错误先纠正。prompt 只写看得见的单幅内容、授权文字及画面限制，不写意图，严守简报。',
    ...(search?['只改出错的动作，保留本稿独有的关系、形式和真实用途。不要退回其他稿的人物与场景。']:[]),
    blind,JSON.stringify(keyed(failed,c=>({当前稿:c,问题:before[c.id],差距:intent[c.id],本案策略:routes.byShot?.[c.id]??routes[lane(c.id)]})))
  ],[],object(keyed(failed,()=>conceptSchema)),changes=>{
    for(const {id,prompt} of failed){
      if(prompt===changes[id].prompt)throw invalidOutput(id+' 的制图描述未改，需修正导致误读的部分。');
      guardClaims(changes[id].idea);
    }
    validate(items.map(c=>changes[c.id]??c));
  });
  const revised=items.map(c=>patched[c.id]?{...patched[c.id],id:c.id}:c);
  const changed=revised.filter(c=>patched[c.id]);
  const after=await readFrames(request,blind,changed,'recheckFrames');
  const recheck=await compareIntent(request,failed,routes,after,'recheckIntent');
  for(const {id} of failed){
    const necessary=blocked(before[id],intent[id]);
    if(necessary&&blocked(after[id],recheck[id]))
      throw Error('第'+id+'稿修订后仍有实质问题，未生图。'+after[id].risk+' '+recheck[id].reason+' 请补充视觉意见后重试。');
    const result=expression(after[id],recheck[id]);
    if(result==='aligned')choices[id]='repaired';
    else if(result==='echo'&&(necessary||intent[id].feeling!=='matched'))choices[id]='repairedEcho';
    else if(necessary)choices[id]='repairedControl';
  }
  const selected=items.map((c,i)=>choices[c.id].startsWith('repaired')?revised[i]:c);
  validate(selected);
  return {items:selected,record:{...record,originals,patched,after,recheck}};
}
