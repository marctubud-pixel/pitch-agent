import {createHash} from 'node:crypto';
import {guardClaims} from './brand-choice.mjs';
import {invalidOutput} from './call-checkpoints.mjs';
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text=maxLength=>({type:'string',maxLength});
const axes={trial:'首次尝试',switch:'从替代品转向本品',repeat:'重复使用',recognition:'记住并找对品牌',
  understanding:'消除关键误解',occasion:'建立新的使用时机',preference:'在同类中优先考虑',participation:'主动参与或分享'};
const fields=['name','occasion','tension','choice','proof','tradeoff','scene','arc','action','metric','test'];
const dimensions=['market','audience','competitor'];
const clean=x=>String(x||'').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
const need=(ok,reason)=>{if(!ok)throw invalidOutput(reason)};
function differentiated(values,label){
  const norm=values.map(clean);
  need(norm.every(Boolean)&&new Set(norm).size===3,label+'重复，须用三个不同的具体判断。');
  const pairs=norm.map(s=>new Set(Array.from(s.slice(1),(_,i)=>s.slice(i,i+2))));
  for(let i=0;i<2;i++)for(let j=i+1;j<3;j++){
    const common=[...pairs[i]].filter(k=>pairs[j].has(k)).length;
    need(Math.min(pairs[i].size,pairs[j].size)<8 || common*2/(pairs[i].size+pairs[j].size)<.82,label+'仅有同义改写，需要换一个决策障碍和解决方式。');
  }
}
// Write a concrete image first. The rest is the author's hypothesis, never
// evidence of what a viewer actually saw. Older proposals lack this field.
const ideaLimits={detail:36,discovery:84,effect:96,feeling:96,brand:110};
const ideaSchema=object(Object.fromEntries(Object.entries(ideaLimits).map(([k,n])=>[k,text(n)])));
const ideaRule=[
  '每案只选一处看得见的关系承担创意。先写 scene，再把其中连续的四至二十个字逐字摘到 visualIdea.detail，写出两个元素怎样发生关系。不能只摘品名、口号或形容词。',
  '围绕这同一处细节各写一句。discovery 第一眼看见什么，第二眼发现了什么有趣的联系。effect 产品实际怎样改变眼前的问题、比原办法少哪一步。feeling 从什么痕迹推测用户刚经历什么、可以放心继续做什么。可以不画人，别用额外笑脸或另一个故事代替感受。',
  'brand 遮住字、换成同等好用的别家，具体损失哪层联想。名字、用法或真实场景都可切入，若缺少专属性要承认，不能硬凑谐音。每项约三十字。遮掉这个细节仍不影响表达时重想。现有服务与产品事实优先，待验证的情绪和联想不能当成效果。'
].join('\n');
const routeHash=routes=>createHash('sha256').update(JSON.stringify(routes)).digest('hex');
function checkIdeas(routes){
  const details=new Set();
  for(const {scene,visualIdea:idea} of routes){
    const values=Object.entries(ideaLimits).map(([k,max])=>{
      const v=idea?.[k];
      need(typeof v==='string'&&clean(v).length>=4&&[...v].length<=max&&!/[，、：；,;:…]$/u.test(v.trim()),'画面构思 '+k+' 要写出该细节的具体作用，不能空缺或截断。');
      return v;
    });
    need(new Set(values.map(clean)).size===values.length,'画面构思不能用同一句话代替不同的判断。');
    need(scene.includes(idea.detail)&&!details.has(clean(idea.detail)),'画面细节须从本案 scene 连续摘取，三案用不同的关系。');
    details.add(clean(idea.detail));
    guardClaims(values.join(' '));
  }
}
export function validateHandoff({strategicRoutes:routes,strategyChecks},facts,opportunity){
  validateRoutes(routes,facts,opportunity);
  const stamp=strategyChecks?.[1]?.routesHash;
  if(stamp!==undefined || routes.some(r=>Object.hasOwn(r,'visualIdea'))){
    need(stamp===routeHash(routes)&&routes.every((r,i)=>r.id==='ABC'[i]),'三案构思与策略交接并非同版，请回到策略重新确认。');
    checkIdeas(routes);
  }
  return routes;
}
export function validateRoutes(plans,facts,opportunity){
  need(plans?.length===3,'需要三个商业方向');
  for(const plan of plans){
    if(opportunity)need(plan.commonMeasure===opportunity.measure,'三案的共同比较口径已改变，须重新交接。');
    need(Object.hasOwn(axes,plan.objective) && fields.every(k=>typeof plan[k]==='string' && plan[k].trim()),'缺少策略要素');
    for(const subject of dimensions) {
      const fact=facts[Number(plan[subject])-1];
      need(fact?.subject===subject && fact.url && !fact.visualOnly,'引用的研究编号与维度不符');
    }
  }
  for(const key of ['name','objective','tension','choice','action','metric','arc','test','scene']) differentiated(plans.map(r=>r[key]),key);
  return plans;
}
export const lane=id=>/^0[1-3]$/.test(id)?0:/^0[4-6]$/.test(id)?1:/^(0[7-9]|10)$/.test(id)?2:-1;
export function bindRoutes(team,plans){
  const ids=[team.decision.main,...team.decision.backups].map(lane);
  need(ids.length===3 && !ids.includes(-1) && new Set(ids).size===3 && plans.length===3,'01 到 03、04 到 06、07 到 10 各选一稿，主备顺序不限。');
  return ids.map(i=>plans[i]);
}
export function assertNarratives(books){
  for (const page of [7,8,18,19]) differentiated(books.map(b=>(b.slides.find(s=>s?.slot===page)??b.slides[page-1]).body),'第'+page+'页');
}
export function selectedFacts(plan,findings){
  return dimensions.map(k=>{
    const f=findings[Number(plan[k])-1];
    need(f?.subject===k && f.url,'三案的研究指针已失效，请重新确认策略');
    const {subject,source,conclusion,implication,boundary,year,url}=f;
    return {subject,source,conclusion,implication,boundary,year,url};
  });
}
// These are planning constraints. The director still picks from actual artwork.
export const focalPoints=['使用者的反应','真实的使用动作','产品的物理特征','品牌专属意象','环境里的变化','使用结果','障碍和转折'];
export const arrangements=['极近特写','环境全景','主观视角','斜向动势','轮廓与负空间','以小见大的比例反差','同一场景的前后反差','透视引导','单一物件的视觉双关'];
export function validateFraming(rows){
  for(const [key,choices] of [['focalPoint',focalPoints],['arrangement',arrangements]]){
    const values=rows.map(r=>r[key]);
    need(values.every(x=>choices.includes(x)) && new Set(values).size===3,'三案须选三个不同的视觉主角和构图关系，缩小并遮掉文案后仍能区分。');
  }
}
export function artBrief(plan){
  return plan.focalPoint && plan.arrangement ?
    '本案以「'+plan.focalPoint+'」抓住第一眼，构图采用「'+plan.arrangement+'」。让这个焦点亲自证明购买理由，别让它和商品成为两个上下分开的物件。客户指定的构图、印字及真实产品结构优先。'+
    (plan.visualIdea?'围绕「'+plan.visualIdea.detail+'」重现产品起作用的那一处关系。把情绪留在动作或痕迹里。只画可见内容，策略解释不得上画。':'') : '';
}
// Use a generous schema limit. A constrained decoder can otherwise end a phrase mid-sentence.
const limits={occasion:80,tension:90,choice:100,proof:95,tradeoff:85,scene:115,arc:150,action:64,test:224};
export function validateStrategyDraft(rows,findings){
  need(Array.isArray(rows),'请提交三条完整策略');
  validateRoutes(rows,findings);
  validateFraming(rows);
  for(const row of rows) {
    need(/[。！？.!?]$/u.test(row.test.trim()),'验证方法须以完整句子说明如何计数，写完分母并以句号结束。');
    for(const [key,limit] of Object.entries(limits)) {
      const value=row[key].trim();
      need([...value].length<limit && !/[，、：；,;:…]$/u.test(value),key+' 可能截断，请缩短并写完这句话。');
    }
  }
}
export async function createStrategies({project,call,body,onEvent}){
  const findings=project.research.findings;
  const opportunity=project.research.decisionStudy?.study?.opportunity;
  const brand=project.research.decisionStudy?.brand;
  const refs=Object.fromEntries(dimensions.map(k=>{
    const choices=findings.flatMap((f,i)=>f.subject===k && !f.visualOnly && f.url?[String(i+1)]:[]);
    if(!choices.length)throw Error('未取得策略对应的公开证据 '+k);
    return [k,{type:'string',enum:choices}];
  }));
  const linked=project.fullProposal===true;
  const row=object({name:text(12),objective:{type:'string',enum:Object.keys(axes)},
    focalPoint:{type:'string',enum:focalPoints},arrangement:{type:'string',enum:arrangements},
    ...Object.fromEntries(Object.entries(limits).map(([k,n])=>[k,text(n)])),metric:text(24),...refs,...(linked?{visualIdea:ideaSchema}:{})});
  const schema=object({routes:{type:'array',minItems:3,maxItems:3,items:row}});
  const context=JSON.stringify({brief:project.brief,共同任务和约束:body,...(linked?{本轮意见:(project.feedback??[]).filter(x=>!x.source||x.source==='user').map(x=>x.text)}:{}),opportunity,objective说明:axes,已核材料:findings.map(({subject,conclusion,boundary,source},i)=>({编号:String(i+1),subject,source,conclusion,boundary}))});
  await onEvent('分别推导三种购买理由和对应的验证方法');
  const prompt=[
    '以创意总监和品牌经理的视角，针对同一客户任务制定三条确实可互相替代、可以分别立项的商业策略。客户目标、产品事实、媒介及受众大范围不变。不要为了分开而挪成三个彼此依赖的漏斗阶段。每一条都能独立实现客户目标。',
    ...(project.research.decisionStudy?['消费判断是有根据的工作假说。用至少一条方向解决原做法留下的具体代价，另一条可以验证相反解释，其余方向仍需独立成立。每条用不同的画面核心动作解释为什么值得从原办法转来，不许把推测写成已知购买动机。竞争建议不是产品事实。']:[]),
    '先想像同一个人最终不选它的三种不同原因。每案主打不同的可观察行为 objective、真实障碍 tension、决策时机 occasion、明确放弃的做法 tradeoff。name 是顾客听得懂的简短策略名。choice 一句话说清商业取舍，proof 是由本品真实属性支持的理由。scene 用一个冲突动作讲清利益。arc 写出开头、转折、收束，三案分别用不同叙事逻辑。不要只写画面风格与口号。',
    '每案各挑一种最合适的首要视觉信息 focalPoint 和构图关系 arrangement，两列都各不相同。请在 scene 和 arc 具体说明谁或什么先吸引注意、发生什么、如何看懂利益。用一句话描述每案的无字缩略图，若主体位置与大小关系仍相同，换一个构思。除非客户指定，不要给三案套用统一的商品和背景布局。策略里的 choice 说清改变谁的何种行为及如何改变，构图细节放在 scene。',
    ...(opportunity?[
      '把 marketDecision、competitionDecision、audienceDecision 体现到三案的商业取舍，说明下一步为什么值得顾客去做。每案把同类也具备的功能和能让人认出这个品牌的创意明确分开。现场条件有限时，优先从现有可记的动作取数。额外观察必须标明另行安排。中文写实际动作，不把两个动作合成有别义的缩写。',
      '第一条演绎 opportunity.proposition 和 signature，说明原来办法在哪个条件下不够用了。第二条挑战第一条最脆弱的假设，第三条从不同的替代做法或人群顾虑出发。别把同一段操作拆成三案。每一条都要用一个画面回答为什么值得改变。顾客能从一个看得见的细节，同时认出品牌或名字的关系和产品带来的好处。共性是共性，不虚构独家功能。',
      '三案按 opportunity.measure 比较实际结果，由程序统一附上。各案 metric 仅诊断自己的创意机制，禁止把它与共同结果混用。提出额外观察要写清需要另行安排，若简报未允许就不要假设现场已有。只选能改变本案取舍的原始依据，允许各案共用。'
    ]:[]),
    ...(brand?[
      '同类之中为什么选它一节具有优先权。每案面对一个已经愿意买本品类、却也有理由选别家的人。choice 回答哪项具体的不确定、如何被本品牌在真实触点的举动化解。要讲人愿意先选或先试这一件的理由，不能全部回到品类用法。',
      '不可牺牲购买品类的理由来强化品牌记忆。每条策略的 scene 在一个动作里显出整项工作和处理结果，再让人看清属于本品的细节。只给一个小样本会让消费者觉得随手即可解决时，说明现成办法仍能解决什么、哪里开始不方便。第一案同时通过这两道检验，其他两案也不能只剩普通人的做法和品类比较。初步洞察里已撤回的断言不得重新启用。',
      '三案分别用不同的线索争取顾客，第一案落实复核后的品牌动作，第二案测试直接对手可能胜出的顾虑，第三案换一个能复现的提案。都遵守收窄裁定，不许把对手特征、门店资源或假设当成本品独有优势。没有本品直接证据时不争优劣。成交验证另行安排，不取代简报的原目标。'
    ]:[]),
    ...(project.research.decisionStudy?.design?[
      '最后以创造品牌差异中的取舍为准，保留原来顾客可以自己挑选和判断的主动权。第一案保持最终画面中的生活冲突和产品证明，现场务必落实现场核对的动作，保住原样本的数量、判断标准与品牌名的呼应，禁止将后台验证、扮演广告人物或复杂演示当成现场试法。第二案检验其最强反例，第三案另创一个同样具体的动作，三案都以已核产品利益对上生活里的情绪。每案 tension 写现成替代具体多哪一步，proof 对应到本品类如何省事，choice 体现本品牌在同类之上的主动提案。不得把需增配的服务和资源带入任何一案，不增加媒介文字。'
    ]:[]),
    ...(project.research.decisionStudy?.memory?['以品牌记忆与本期取舍所列的本期画面为第一案的唯一主画面，保持其中的具体识别细节，原有提案被替代的动作不要混回。另两案是独立商业策略，不可写成同一画面的续集。']:[]),
    ...(linked?[ideaRule]:[]),
    'action 是顾客在现场要做的具体事，metric 写该案的'+(opportunity?'辅助指标':'首要指标')+'，test 给出观察方法、分子和分母，没有测试结果。验证方法用一至两句完整话，讲清如何计数和分母，控制在一百字内，句号收尾。其余各项尽量三十字以内，叙事不超过七十字。三项指标和三种动作不能互换。market、audience、competitor 各选一条最支持本案判断的资料编号。口径保持原样。假说不要当作事实。所有中文精简，不要分号、冒号、稿号。'
  ].join('\n');
  const check=rows=>{
    validateStrategyDraft(rows,findings);
    if(linked)checkIdeas(rows);
    if(brand)for(const r of rows)guardClaims([r.name,r.choice,r.proof,r.arc,r.action,r.scene].join(' '));
  };
  const req=(instruction,packet)=>call(instruction,[],schema,{delegate:true,rules:[],editorial:true,
    assignment:'输出三条可分别执行的商业策略。',context:packet,
    validateResponse:value=>check(value?.routes)});
  const first=await req(prompt,context);
  if(linked)await onEvent('逐案核对同一个细节如何体现产品作用、用户感受和品牌');
  const second=await req(prompt+(linked?'\n先只看初稿的 scene，分别遮掉文字、配角和品牌名，判断能否读出它声称的效果和生活感受。若解释比画面多，改画面再改 visualIdea。没有证据的品牌联想明说限制，不能削弱品类购买理由或试用动作。':'')+'\n作为另一名提案负责人审查初稿。尝试互换各案的顾虑、动作和指标，互换仍成立时改掉较弱的一案。确保每条都能靠商品事实支持，并能独立带来目标行为。返回修订后的完整三案。',JSON.stringify({任务:JSON.parse(context),初稿:first.parsedOutput.routes}));
  const rows=second.parsedOutput.routes;
  check(rows);
  const routes=rows.map((r,i)=>({...r,id:'ABC'[i],goal:axes[r.objective],...(opportunity?{commonMeasure:opportunity.measure}:{})}));
  validateRoutes(routes,findings,opportunity);
  const summary=routes.map(r=>['### '+r.name,r.tension,r.choice,r.proof,r.tradeoff,r.arc,
    '行动建议　'+r.action,'验证方式　'+r.metric+'。'+r.test,'研究依据　'+dimensions.map(k=>r[k]).join('、')].join('\n')).join('\n\n');
  const common=opportunity?'共同比较　'+opportunity.measure+'\n\n各案另记自己的辅助指标。\n\n':'';
  const checks=[first,second].map(({threadId,model,inputPacketHash})=>({threadId,model,inputPacketHash}));
  if(linked)checks[1].routesHash=routeHash(routes);
  return {body:body.trimEnd()+'\n\n## 三条商业策略\n\n'+common+summary,strategicRoutes:routes,
    strategyChecks:checks};
}
