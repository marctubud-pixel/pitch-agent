import {independentCalls,invalidOutput} from './call-checkpoints.mjs';
import {guardClaims} from './brand-choice.mjs';

const record=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text=maxLength=>({type:'string',maxLength});
const list=(items,n)=>({type:'array',items,minItems:n,maxItems:n});
const choose=values=>({type:'string',enum:values});
const paths={
  A:'从使用者不肯说出口的一点小心思、具体的阻力或意外的受益人出发。产品要直接改变一个人的行动。八条换八个动作和动机，不要排排坐的微笑合影。观察角度可以是关系双方其中一人的眼睛、动作留下的痕迹、没有露面的人。用真实细节和有张力的瞬间。',
  B:'从产品的真实形态、使用动作、材质、空间或物理痕迹发现双关，让人自己看出第二层意思。探索负形、比例、错位、实物雕塑、光影、超现实摄影等不同构思。避免只把产品排成常规符号或用整齐排列展示数量。视觉比喻可以夸张，不能暗示虚假性能。',
  C:'从名字、目标顾客在现场的选择与日常仪式中发明从前没有的一种玩法。八种玩法都得能让人复述它多做了什么。用鲜明幽默、期待、反转、极简图形、剪纸或编辑插画做出广告感。允许风格化角色，但不能靠换主角或表情重复同一情节。'
};
const keys=Object.keys(paths).flatMap(k=>Array.from({length:8},(_,i)=>k+(i+1)));
const draft=record({hook:text(100),use:text(72),form:text(56)});
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
const sameSet=rows=>new Set(rows).size!==rows.length;
function ensure(ok,msg){if(!ok)throw invalidOutput(msg);}

// Strategy can explain a purchase without prescribing a shot. Keep visual anchors
// and previous nominations out of generation and out of the independent sort.
export async function exploreIdeas({request,blind,supplied,upstream,say}){
  const basis=upstream.routes.map(({objective,occasion,tension})=>({objective,occasion,tension}));
  await say('visual','先写 24 个不同的画面构思，再选十个送去试读。');
  const pools=await independentCalls(Object.entries(paths),async ([id,approach])=>{
    const response=await request('pool'+id,[
      '广告创意脑暴。先在心里丢掉第一反应的常见广告。想出八个彼此独立、单张就成立的主视觉。'+approach,
      'hook 用一句话描述第一眼会看到的反常细节、随即会发现的联系；use 写明这个细节给谁什么具体好处，尤其现有替代方案已经够用时为何还想要它；form 是视觉方法、质感与构图。每一条都要看清真实商品，不能靠标题解释。避免套用图标、纯特写、换布景换配色、现成IP、多格拼贴或文字游戏。',
      '给定商业问题仅供理解，剥离其中的旧画面设想，不照着分组。不能臆造新功能、服务、包装赠品或规格。明火等道具须符合真实使用条件，不近手、纸盒或头发。'+JSON.stringify(basis),blind
    ],supplied,record({ideas:list(draft,8)}),r=>ensure(!sameSet(r.ideas.map(x=>normalize(x.hook))),'组内有重复的构思，需要不同的产品动作和发现'));
    return response.ideas;
  });
  const pool=Object.fromEntries(pools.flat().map((idea,i)=>[keys[i],idea]));
  await say('visual','独立比对 24 条创意的核心动作和消费者发现。');
  const judge=record({families:record(Object.fromEntries(keys.map(k=>[k,record({family:choose(keys),risk:text(72)})]))),selected:list(choose(keys),10)});
  const sorted=await request('curate',[
    '你是独立创意编辑。忽略分组来源。先将24个画面按“同一视觉关系和同一发现”聚类。每组用其中一个稿号作 family，组内都填同一编号，代表填自己。risk 说明可能误读或常规之处。人物、地点、机位、形状、色彩、风格有别但一句话仍在讲同一个发现的，必须归并。共用同一件商品不算重复。',
    '从不同家族各取至多一个，选出十个足够不同的编号 selected，按构图差异交叉排，不设来源配额。优先反常第一眼能自然解释真实用途、名字和人的感受，去掉商标仍有购买动机的想法。排除不安全、依赖解释和夸大实物的想法。每张都必须是可以立即画出的一张广告。不要为凑数拆同组，少于十组就如实重复家族，让流程拦住。',
    blind,JSON.stringify(pool)
  ],[],judge,r=>{
    const families=r.selected.map(key=>r.families[key].family);
    ensure(!sameSet(families)&&!sameSet(r.selected.map(k=>normalize(pool[k].hook))),'有重复的构思。每种发现只能选一个，不能用近义词换名。');
    ensure(keys.every(key=>r.families[r.families[key].family].family===r.families[key].family),'归组的代表编号应指向自己');
    for(const k of r.selected)guardClaims(pool[k].use);
  });
  return {pool,...sorted};
}

export function drawingBriefs(search,blind,typeRule){
  const directions=search.selected.map(key=>({...search.pool[key],risk:search.families[key].risk}));
  return [
    '把经过独立归并的十条构思按以下顺序一一落实为十张单幅竖版广告，每条只用自己的画面。brand、product 取自简报。insight、strategy 仅概括用户顾虑与购买假设。',
    '每幅短标题 title 和创意说明 idea 单独保存，prompt 只写可见的制作指令，不写编号、不解释。每条约二百字，交代构图、角色动作、受力、光影、真实产品大小、关键创意、色彩与留白。不要把上一张的人物表情、商品陈列、道具或机位重复到下一张。每幅有独立美术方法，摄影与风格化构图交错。视觉语言要适合媒介，拒绝商品说明图。保留一个清晰焦点，主体占比有张力，辅助信息克制。'+typeRule,
    '同一个商品外观和包装统一，材质、形态、颜色、印刷字形与开合方式一致。包装不可添加卖点、徽章、英文或假文字。简报和操作真实性优先。画面不得示范危险用法。不能为了巧思换成特殊型号。'+blind,
    JSON.stringify(directions)
  ];
}


const ids=Array.from({length:10},(_,i)=>String(i+1).padStart(2,'0'));
const candidate=choose([...ids,'无']);
const keyed=item=>record(Object.fromEntries(ids.map(id=>[id,item])));
const singleRead=record({main:candidate,alts:list(candidate,2),why:text(330),
  notes:keyed(record({detail:text(68),reading:text(92),issue:text(74),verdict:choose(['keep','repair','drop'])}))});
const finalRead=record({main:candidate,backups:list(candidate,2),why:text(360),
  potential:candidate,revision:text(148),families:keyed(choose(ids))});
function validateOrder(order){
 const picks=order.filter(x=>x!=='无');
 ensure(!sameSet(picks)&&picks.every((x,i)=>order[i]===x),'提名必须互异，从首选开始连续填写，空位统一写无');
 return picks;
}
export async function shortlistKV({request,blind,result,say}){
  const files=result.concepts.map(({id,sha256,path,mediaType})=>({id,sha256,path,mediaType}));
  const manifest=imgs=>'本次附件从第一张到最后一张依次对应 '+imgs.map(f=>f.id).join('、')+'。';
  const bar='可全不选。只推荐已经有足够理由进客户讨论的成稿。不看标题能发现什么，真实商品是如何使它成立的，换掉产品或品牌会失去什么？纯说明、通行场景或只有美术质量不能算过关。查文字、事实、产品形态和安全。每个判断给能在图上定位的证据，不推测真实顾客会怎么投票。';
  const votes=await independentCalls([['brand','品牌创意'],['shopper','消费者首读']],async ([step,role])=>{
    const ordered=step==='brand'?files:[...files].reverse();
    const v=await request(step,[
      '独立实图评审，职责为'+role+'。'+bar,
      step==='brand'?'从品牌名、创意稀缺性和购买理由看。':'从目标人群第一眼、现场顾虑与已有替代看。区分愿意多买和只看懂功能。',
      '逐图填写 detail 首眼动作或关系，reading 你实际读到的意思，issue 会误读或需要修的地方。verdict 只用 keep 可提案、repair 值得改或 drop 放弃。main、alts 只填 keep 编号，最多三个且不重复，按顺序填，剩余所有空位填无。若没有 keep，三个位置均写无。why 给理由。',blind,manifest(ordered)
    ],ordered,singleRead,ans=>{
      const picks=validateOrder([ans.main,...ans.alts]);
      ensure(picks.every(id=>ans.notes[id].verdict==='keep'),'只可提名 keep 的图');
    });
    return {role,...v};
  });
  await say('visual','实图已独立看完，按画面重新归组，允许空缺。');
  const shortlist=await request('shortlist',[
    '你是独立创意总监。'+bar,
    '按十张实图归并 families，组内每张填组内相同的一个代表编号，代表填自己。相同核心发现仅换机位、换拍摄对象、装饰或画风仍归一组。不能因为产品相同就合并。',
    '从实图中自由提名 main 与两席 backups，不能照顾数量或来源，每种构思最多占一席。没有合格稿时可全部写无。不要越过前一空位。why 说明可见关系和缺口。potential 另选一张值得改的原稿或无，不得与已推荐的编号重复。revision 一句具体改法或无。拒绝假功能、危险动作及不合简报的稿件。给出你的独立判断，前两份读图只作参考。',
    blind,manifest(files),JSON.stringify(votes)
  ],files,finalRead,row=>{
    const picks=validateOrder([row.main,...row.backups]);
    ensure(ids.every(k=>row.families[row.families[k]]===row.families[k]),'实图同组应指向一个组内代表');
    ensure(!sameSet(picks.map(id=>row.families[id])),'同一发现的不同成稿仅可占一席');
    ensure(!picks.includes(row.potential),'另选需要重做的稿或无');
  });
  return {...result,votes,shortlist};
}
