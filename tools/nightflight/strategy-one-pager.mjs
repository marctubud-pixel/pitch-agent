import {memorySummary,selectedDecision} from './brand-memory.mjs';
import {designSummary,pinDesign} from './brand-design.mjs';
import {brandSummary,guardClaims} from './brand-choice.mjs';
import {readDecision} from './decision-insight.mjs';
import {fullPackageArrangement,specifiedPackageArrangement,unsupportedOpeningClaims} from './packaging-quantity.mjs';
import {taskKind} from './proposal-outline.mjs';

const string = {type:'string'};
const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const list = (items, limits={}) => ({type:'array',items,...limits});
const exactlyThree = {minItems:3,maxItems:3};
const numbered = {type:'integer'};
const faces={front:/正面|正标|\bfront(?: panel| label)?\b/iu,side:/侧面|侧标|\bside(?: panel| label)?\b/iu,back:/背面|背标|\bback(?: panel| label)?\b/iu};
const basis = object({text:string,findingNumbers:list(numbered)});
const touchpointSchema = object({kind:{type:'string',enum:['front','side','back','kv','contact']},name:string,action:string});
const publicFields = {
  coreStrategy:string,insight:string,brandRole:string,proposition:string,
  actions:list(string,exactlyThree),touchpoints:list(touchpointSchema),
};
const schema = object({outcome:object({
    ...publicFields,
    metrics:list(object({name:string,method:string}),exactlyThree),
    constraints:string,opportunity:basis,decision:basis,priority:basis,intersection:string,
  })});
const packageArtworkRule='包装装量和画面摆放分开核对。盒内的总件数可按原 Brief 写成规格或正面标注。客户明确要求展示实物全数时，才把实际摆足件数写成这一轮画面动作或触点要求；仅给整盒装量时可用规格字样和单件取用场景表达分装。';
const packageOpeningRule='独立分装说明可以分次取用。是否需要先开外盒、如何开袋、能否单手开启或回封，须由原始 Brief 或已确认客户补充证明。不要用竞品的结构或便利性替本品许诺。不知道开启结构时，可写一次取一袋，具体开启方式留待确认。';
const priceArtworkRule='价格与上画边界：先核对原始 Brief，金额已给与委托上画是两件事。仅有目标价、拟售价或待确认金额时，保留在项目约束和客户待确认事项中。不要把它写成已选画面价签、观众触点任务、读价指标或既定版面优先级。客户原文明确要求在某载体展示价格时，在指定载体保留原金额与原口径，例如“电商目标价”紧贴其金额；明确要求展示正式售价时，按原确认口径。保留简报已明确委托的载体、规格、配料与其他产品事实。';

export function strategyCarrier(project, inputs) {
  const kinds={'包装':'packaging','KV':'kv','包装与KV':'packaging+kv'};
  const report = (project.artifacts ?? []).filter(a=>a.stage==='research' && a.kind==='text').at(-1);
  const body = inputs.texts.find(t=>t.name===report?.name)?.text ?? '';
  const recorded = body.match(/^## 检索前锚点\s+研究载体：(包装与KV|包装|KV|待明确)\s*$/mu)?.[1];
  const explicit = project.proposalKind;
  if (explicit==='packaging+kv') return explicit;
  if (explicit==='packaging' || explicit==='kv') return explicit;
  if (kinds[recorded]) return kinds[recorded];
  const brief = project.brief ?? '';
  const single = taskKind(brief,false);
  if (single) return single;
  const packaging = taskKind(brief.replace(/\bKV\b|主视觉|海报/giu,''),false);
  const kv = taskKind(brief.replace(/包装|瓶标|盒型|礼盒设计/gu,''),false);
  return packaging==='packaging' && kv==='kv' ? 'packaging+kv' : null;
}

const singleLine = value => typeof value==='string' && !!value.trim() && !/[\r\n]/u.test(value);
const distinct = values => new Set(values.map(s=>s.trim())).size===values.length;
const referenceList = (group,eligible) => {
  const numbers = group?.findingNumbers;
  if (!singleLine(group?.text) || !Array.isArray(numbers) || !numbers.length ||
      !numbers.every(n=>Number.isInteger(n) && eligible.has(n)) || new Set(numbers).size!==numbers.length)
    throw Error('推导依据须逐项引用本版已核研究的有效编号');
  return numbers;
};

// Strip only isolated reference markers; preserve source qualifiers that belong to the claim.
function customerText(value) {
  const clean=value.trim().replace(/[（(【\[]\s*(?:(?:研究(?:发现)?|发现|依据)\s*(?:#?\d+)(?:\s*[、,，/及和或至–—-]\s*(?:发现|研究)?\s*#?\d+)*)\s*[）)】\]]/gu,'').trim();
  if (!clean || /(?:模拟设定|项目设定|简报设定|未经核实|研究发现\s*#?\d+|发现\s*#?\d+|findingNumbers)/iu.test(clean))
    throw Error('客户栏只写可落地的内容，研究编号及模拟设定放在后台约束；不把未核实的利益改写为已证实');
  return clean;
}

function measurementText(value) {
  return customerText(value.replace(/^\s*(?:待测(?:指标|方法|口径)?|待验证)\s*[：:]\s*/u,'')
    .replace(/[（(](?:待测|待验证)[）)]\s*[。.]?$/u,'').trim());
}

// Editorial targets trigger a rewrite of the public fields, never a cut in the middle of a claim.
function compactnessIssue(out, pinned=false) {
  const lead = customerText(out.coreStrategy);
  const touchCopy = out.touchpoints.map(t => t.action);
  const body = [out.insight, out.brandRole, out.proposition, ...out.actions, ...touchCopy].map(customerText);
  const units = text => (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{Script=Latin}\p{N}]+|\p{L}/gu) || []).length;
  const normalized = text => text.replace(/[\p{P}\s]/gu,'').toLowerCase();
  if (units(lead)>36 || /[。！？!?].+\S/u.test(lead))
    return '大字句仍在铺陈，请只留下一个取舍及其用处，移走执行细节。';
  if (body.some((line,i)=>units(line)>(pinned && i===0 ? 68 : 40)))
    return '首页有过长的说明，请把每栏改成能一口气读完的短句。';
  if (!distinct([lead,...body].map(normalized)))
    return '首页重复了相同表述，请把动作与触点各自解决的问题分开。';
  return '';
}

export function strategyPackagingFaces(brief) {
  const all=Object.keys(faces);
  const text=brief ?? '';
  if (/全套包装|完整包装|包装全套|完整盒身|所有包装面|\ball (?:package )?panels\b/iu.test(text)) return all;
  const requested=text.split(/[。；;！？!?，,\n]/u).filter(clause=>
    /包装|外盒|礼盒|瓶标|标签|背标|packag(?:e|ing)|label|box/iu.test(clause) &&
    /做|设计|交付|改版|只|仅|限于|\b(?:design|deliver|only)\b/iu.test(clause) &&
    !/不做|不设计|不交付|不要/u.test(clause));
  const named=all.filter(face=>requested.some(clause=>faces[face].test(clause)));
  return named.length ? named : all;
}

function priceSurfaces(value) {
  const named=Object.keys(faces).filter(name=>faces[name].test(value));
  if (/海报|主视觉|首屏|封面|详情页|\bKV\b/iu.test(value)) named.push('kv');
  if (!named.length && /包装|外盒|盒身|瓶身/u.test(value)) named.push('packaging');
  return named;
}

function pendingPriceCheck(brief,carrier) {
  const normalized=brief.normalize('NFKC').replace(/[^\S\r\n]/gu,'');
  const currency='(\\d+(?:\\.\\d+)?)(?:元|块)';
  const targetLabel='(?:目标价(?:格)?|拟售价(?:格)?)';
  const price=normalized.match(new RegExp(targetLabel+'(?:为|是)?[:：]?[¥￥]?'+currency,'u'))?.[1] ??
    normalized.match(new RegExp(currency+'(?:/[^，。；;\\r\\n]{1,6})?(?:为|是)(?:电商)?'+targetLabel,'u'))?.[1];
  if (!price) return null;
  const amount=new RegExp('(?:^|[^\\d.])'+RegExp.escape(price)+'(?:元|块)','u');
  const confirmed=new RegExp('(?:已确认|已定|最终|正式)(?:零售|电商)?售价(?:为|是)?[:：]?[¥￥]?'+RegExp.escape(price)+'(?:元|块)','u');
  if (confirmed.test(normalized)) return null;
  const show=/(?:请|需要|必须|务必|要求|须|要)[^。；;]{0,24}(?:标价|露价|价签|(?:标出|印出|写出|展示|露出|列出|标注|印上|写上).{0,10}(?:价格|售价|目标价|拟售价|(?:元|块)))/u;
  const requested=normalized.split(/[。；;，,！？!?\r\n]/u).filter(part=>
    show.test(part) && !/不要|无需|不必|不须|不用|不可|不得|禁止|确认后/u.test(part));
  const named=requested.flatMap(priceSurfaces);
  const permitted=surfaces=>{
    if (!surfaces.length || !named.length) return requested.length>0 && carrier!=='packaging+kv';
    return surfaces.every(place=>named.includes(place) || named.includes('packaging') && Object.hasOwn(faces,place));
  };
  const isTarget=clause=>/目标价|拟售价|暂定价|价格示意/u.test(clause);
  const staysPending=/(?:不(?:用|必|要|可|得)?(?:标|印|写|放|展示|露出)|省略|去掉).{0,12}(?:价|\d)|(?:价格|售价|目标价).{0,14}(?:确认|核定)后.{0,10}(?:再|才)/u;
  return out=>{
    const clauses=line=>line.normalize('NFKC').replace(/\s/gu,'').split(/[。；;]/u);
    if (!clauses(out.constraints).some(clause=>amount.test(clause) && isTarget(clause))) {
      throw Error('产品约束须写明原 Brief 的目标价和待确认身份。');
    }
    const artwork=[out.coreStrategy,out.proposition,...out.actions].map(line=>({line}));
    artwork.push(...out.touchpoints.map(({action,kind})=>({line:action,kind})));
    const behavior=[out.intersection,out.priority?.text,...out.metrics.map(({method})=>method)].filter(line=>
      typeof line==='string' && /价签|读价|核对价格|提取价格|标价|露价|看(?:到|清).{0,12}(?:价格|售价|元|块)|(?:首屏|画面).{0,20}(?:标|写|放|看|读|认).{0,10}(?:元|块)/u.test(line));
    const wrong=[...artwork,...behavior.map(line=>({line}))].some(({line,kind})=>clauses(line).some(clause=>
      amount.test(clause) && !staysPending.test(clause) && (!permitted(kind?[kind]:priceSurfaces(clause)) || !isTarget(clause))));
    if (wrong) throw Error('项目只给了目标价。金额放在约束和待确认里；重写动作、触点与指标，把画面优先级落到本轮可展示内容。只有原 Brief 要求露价的载体可以上画，保留目标价限定。');
  };
}

function renderStrategy(out, findings, eligible, carrier, requiredFaces) {
  if (![out.coreStrategy,out.insight,out.brandRole,out.proposition,out.constraints,out.intersection].every(singleLine))
    throw Error('策略正文或事实边界不完整');
  if (!Array.isArray(out.actions) || out.actions.length!==3 || !out.actions.every(singleLine) || !distinct(out.actions))
    throw Error('核心主张需要三项不同的可执行动作');
  const touchpoints = out.touchpoints;
  if (!Array.isArray(touchpoints) || !touchpoints.length || !touchpoints.every(t=>singleLine(t.name) && singleLine(t.action)))
    throw Error('缺少载体触点与任务');
  const kinds = touchpoints.map(t=>t.kind);
  const kv = ['kv','packaging+kv'].includes(carrier);
  if (Object.keys(faces).some(k=>kinds.filter(i=>i===k).length!==(requiredFaces.includes(k)?1:0)) ||
      kinds.includes('kv')!==kv || !kinds.every(k=>carrier==='general' ? k==='contact' : Object.hasOwn(faces,k) || k==='kv') ||
      !distinct(touchpoints.map(t=>t.name))) throw Error('触点须覆盖'+[...requiredFaces,...(kv?['kv']:[]),...(carrier==='general'?['contact']:[])].join('、')+' 所指的委托版面或媒介');
  const metrics=out.metrics;
  if (!Array.isArray(metrics) || metrics.length!==3 || !metrics.every(m=>singleLine(m.name) && singleLine(m.method)) ||
      !distinct(metrics.map(m=>m.name)) || metrics.some(m=>/实测(?:显示|结果)|验证表明|测得|已(?:经)?(?:达到|提升|证实)/u.test(m.name+m.method)))
    throw Error('需给三项不同的待测指标与测量方法，不能填写实测结果');
  const groups=[out.opportunity,out.decision,out.priority];
  const findingNumbers=[...new Set(groups.flatMap(g=>referenceList(g,eligible)))];
  const sections=[
    '# 策略一页纸','## 核心策略',customerText(out.coreStrategy),'## 人群洞察',customerText(out.insight),'## 品牌角色',customerText(out.brandRole),
    '## 核心主张',customerText(out.proposition),out.actions.map(a=>'- '+customerText(a)).join('\n'),
    '## '+({general:'视觉与传播触点',packaging:'视觉与包装触点',kv:'视觉与 KV 触点','packaging+kv':'视觉与包装／KV 触点'}[carrier]),
    touchpoints.map(t=>'- '+customerText(t.name)+'：'+customerText(t.action)).join('\n'),'## 衡量方式',
    metrics.map(m=>'- '+measurementText(m.name)+'：'+measurementText(m.method)+'（待测）').join('\n'),'## 研究结论',
    findingNumbers.map(n=>{
      const f=findings[n-1];
      return '- 研究 '+n+'：'+f.conclusion.replace(/\s+/gu,' ').trim()+'（'+f.source.replace(/\s+/gu,' ').trim()+'）';
    }).join('\n'),
    '## 方向交叉点',out.intersection,'## 推导依据','- 产品与任务约束：'+out.constraints+'\n'+
      groups.map((g,i)=>'- '+['竞品资源与空隙','人群与决策链','触点优先级与取舍'][i]+'：'+g.text+'（研究 '+g.findingNumbers.join('、')+'）').join('\n'),
  ];
  return {body:sections.join('\n\n'),strategy:{findingNumbers,intersection:out.intersection,focus:customerText(out.coreStrategy)}};
}

export function researchFindingForGeneration(finding) {
  if (!Array.isArray(finding.images)) return finding;
  const images=finding.images.map(image=>{
    if (image?.actualPackaging!==true) return image;
    const {firstRead:_firstRead,...verified}=image;
    return verified;
  });
  return {...finding,images};
}

export async function makeStrategyOnePager({call,project,inputs,carrier,rules,onEvent,signal}) {
  const consumerDecision=selectedDecision(readDecision(project.research?.decisionStudy,project));
  const findings=project.research?.findings ?? [];
  const rows=findings.flatMap((f,i)=>f && !f.visualOnly && [f.conclusion,f.source,f.evidence,f.implication].every(v=>typeof v==='string' && v.trim())
    ? [{...researchFindingForGeneration(f),findingNumber:i+1}] : []);
  const eligible=new Set(rows.map(f=>f.findingNumber));
  if (!rows.length) throw Error('当前策略输入缺少可引用的研究记录');
  const requiredFaces=['packaging','packaging+kv'].includes(carrier) ? strategyPackagingFaces(project.brief) : [];
  const instruction='按本次载体完成夜航一页策略。general 表示载体未指定或其他提案，触点 kind 填 contact，按简报写传播任务。渠道未定时写条件性应用，不默认承诺包装或KV。核心策略只留一个简短、能读出选购场景和优先任务的句子；其余四节用客户听得懂的短句。行业上新数量支持设计取舍，不能推出消费者注意或记忆时长。不要将浏览量推成审美偏好或购买原因。约束回到简报和任务卡，明确价格、渠道、配料或功能、禁用与待核声称。机会、用户决策及触点优先级各引用对应研究的一基 findingNumber。给出一个有条件可验证的机会、替代解释/推翻条件和优先级取舍。以本案语言写具体的人、地点、动作、顾虑、真实品牌利益。洞察可描述选购时要解决的问题；未测的动机、关注顺序、是否看配料只作为设计要回答的问题，避免断言该人群已有某一行为。各触点分别承担辨认、确认用法或核对资料等不同任务，同一套信息仅在需要时重复。直接从本案简报、已核研究、产品事实和人群场景推导一句核心策略，说清优先放大什么、对用户有什么用。自由成句。每项视觉动作写元素、位置和阅读任务。包装只按 requiredFaces 填每个委托包装面一次，front 对应正面、side 对应侧面、back 对应背面。KV 每一项用 kv 并以真实媒介命名，联动同时覆盖且说明延续关系。三项指标逐项写测量场景、方法和计量口径。指标均待测，不生成测试成绩、实际因果、虚构阈值或客户批准。仅有依据证明的产品属性可作真实卖点，资料估计、品牌自述、推论与待测假设各自说明身份。禁止从无创作者原文的图倒推品牌意图。先检验本轮研究提出的条件性方向；渠道、执行细节和待测数据缺失，写入约束。直接提出本轮研究可以支撑的策略发力点。【客户卖点与溢价视觉翻译】区分“杜撰未核具体数字（严禁）”与“把客户明确的定位主张和轻溢价意图翻译为设计语言（必须）”：简报若明确给出核心卖点方向（如科学配比、高营养、天然 craft 等）或高于市价的定价意图，未核具体百分比与价签留在 constraints，绝不要把该核心定位从核心策略和正面视觉主轴里整块抹掉，而要将其转化为看得见的包装视觉秩序、超级符号、材质克制感与信息层级，在 3 秒内为溢价建立视觉信任。对客交稿前先提炼：核心策略一句只写本案最重要的取舍及对人的用处，以约30字为写作目标。移走与这项选择无关的条件清单。洞察只讲顾客的一个难题；角色只讲品牌能兑现什么；主张只讲一个产品理由。三个动作各用短句写一个可指认的变化。触点按实际媒介或包装面列，只补该处的阅读条件或任务。一个屏幕或一支短片只算一个媒介，开头、中段、结尾属于动作，勿在触点重写一遍。其他栏目每项一到两句，优先一句；每个事实只在它最有用的一处展开，保留必要限定。属性要紧跟它修饰的具体产品或原料，避免省词后变成另一种产品。未验证的动机保留假设边界。对于提供商业机会的稿件，洞察用带有条件的生活观察讲清矛盾，不反问。其余稿件未验证的用户顾虑用问题表达。详细指标、依据与推导写入原稿。客户栏只呈现事实和设计取舍，不写内部编号、脚注、模拟设定、材料身份复述或待测前后缀。把产品假设和声称边界集中写在 constraints，未经核实的利益不得转写成事实。指标直接命名并说明测量口径；程序统一在每项标注一次待测。一页策略各字段只写单行内容，标题由程序生成。';
  const productJudgments = project.research.sections?.filter(row=>row.chapter==='产品与品牌')
    .map(row=>({recommendation:row.conclusion+' '+row.explanation,findingIndices:row.evidenceIndices}));
  const advice=(productJudgments ?? project.research.strategyAdvice ?? []).flatMap(a=>{
    if (!Array.isArray(a.findingIndices) || !a.findingIndices.length) return [];
    const findingNumbers=a.findingIndices.map(i=>i+1);
    return findingNumbers.every(n=>eligible.has(n)) ? [{recommendation:a.recommendation,findingNumbers}] : [];
  });
  const judgment=consumerDecision ? [
    ...(consumerDecision.brand?[
      '优先服从 brand.decision 的收窄裁定。顾客已经想买这个品类，最接近的品牌在旁边。coreStrategy 直接说争取他因为什么具体顾虑先拿本品。insight 保留原有办法何时麻烦。brandRole 用一句顾客能听懂的话讲清在同品之间本品牌能做的真实承诺，别只讲会记住名字。若仅能解释先试就准确写先试，不得改成优先购买。',
      '分别通过两个检验。先把品牌遮住，仅看动作能否明白这类商品在什么情况下值得多买一件，跟原来能用的办法相比少了哪一步？再把最相似的商品换上，顾客凭什么愿意先试这一家？原有办法熟练使用时也可能管用，要有条件地说人为何考虑换用。不能让品牌活动掩盖品类价值。',
      '同一个画面安排两层信息。远看让人看到完整任务的难度、使用结果与现成做法留下的麻烦。近看再留一个可由顾客亲手验证的细节，让它记得住品牌。不可把检验的小动作当作顾客的全部工作量。若缩成一个微小样本就显得用手解决更方便，必须先交代整项任务的规模和产品处理范围。保持单场景，尊重指定字数与载体。核心策略兼顾原做法的麻烦和本品体验，人群洞察写代价，品牌角色承接，三项动作依次落实整体场景、看得见的结果、可核实的品牌细节。三处不重复。',
      '用 brand.decision.creative 检查或修正原先的主张和动作，主张只供内部理解。若与早先提案相冲突，以 brand.decision.withdraw 为准。绝不凭空把演示条件说成本品独占，把境外对手说成店内有售，或把名字解释当成购买理由。涉及价格、效果、竞品取舍和额外测试须在 constraints 分清已知与缺口。务必在 opportunity 的 findingNumbers 中同时引用 brand.challenge.ref，含其证据和本品简报的边界。'
    ]:[]),
    ...(consumerDecision.opportunity?[
      '本轮验证的是哪一种人会在什么时候改变原来做法。回答顾客为什么要换。insight 用“当……时”之类的具体情形说明原来办法足够的边界和顾客多做的一步。不得反问。coreStrategy 给出改变这个行为的明确理由。优先写完整动作，不能用生造的双字词缩写或有歧义的行业词。别用“让人看懂、吸引尝试”替代商业判断。',
      '保留 consumerDecision.opportunity 的选择逻辑，将 proposition 提炼成一句能想象出画面的内部主张。动作把用户感受、产品事实、品牌记忆合在一个可观察的瞬间，禁止把演示效果放大成保证。约束与检验诚实保留 swap 中的同类共性及最强现有替代。',
      '三项观察须改变同一个选择，分别落实 marketDecision、competitionDecision、audienceDecision。明确现在同类已经做到的共性和仍值得现场验证的一项判断。首页的主张要记得住，勿把创意退回使用说明，顾客不愿意买的情形也要说得通。',
      '优先保留简报中所有能独立判定的目标。第一项指标严格复用 measure 的行为、单位、分子和分母，配对时段仅变一个线索。其他指标分别验证简报中剩余的目标，例如明确要求的品牌无提示记忆、品类或用途辨认。不得把同一指标换措辞重复使用。额外拦访、招募、收费或道具如需安排，标为另行申请。不要用额外调查代替已有条件能核验的目标。',
      '推导的 opportunity 同时引用已用于 market 和 competition 的研究编号，decision 引用 audience 已用编号，沿用 findings 中一开始的数字编号。共同指标须能用简报现有条件观察。'
    ]:[]),
    'consumerDecision 是已核材料上的待验证假说。核心策略必须回应原来做法留下的具体难题，不复述客户目标。商家自述与活动规则只证明做法。消费者尚未验证的动机按待测判断表达。',
    '核对竞争解释，交代为什么此刻值得放弃原做法。opportunity 要用同一标准比较竞品，decision 说清选择发生的时刻、谁决定以及谁受益，priority 留下品牌非做不可的一项动作。测试需能区分反解释。与用户当轮修改意见冲突时以用户意见为准，不添加超出简报的承诺。'
  ].join('\n') : '';
  const design=consumerDecision?.design;
  const memory=consumerDecision?.memory;
  const decisionRule=design?[
    '最终以 design.offer.front 为人群洞察，以 design.offer.invite 为品牌角色，程序会锁住这两句。其余栏不要重复这两句。coreStrategy 讲一个真实行为取舍，proposition 讲创意，actions 落实一个看得懂的视觉动作和品牌体验，必须互相衔接。不给媒介添加文字。绝不默认承诺服务、资源、独占功能或销量。',
    '保留反证的事实限制及竞争对手，取舍以 design.review.delta 为准。advance 必须用 design.offer.scene 中映射真实心理的关键动作，保留旧稿以可见结果呼应品牌名的细节并落实 design.role，主张与画面必须保住这个动作的情感和特征，不可简化成普通功能演示。现场只用 design.offer.action，按 offer.control 检验。review.practice 是幕后验证，绝不让顾客模拟广告里的动作，idea 是未修正草稿，服务未经授权，不用于投放，原品牌动作的自选、核对和可见结果是本轮基础，coreStrategy 与主张保留品牌名、完整的品类用法和能在现场自己判断的细节，别让情绪遮掉商品。额外生活情境只是拟验证的创意。keep 延用原做法，open 只说可检验的最低目标。未选动作不许当作已承诺交付。不要把设想中的服务写进本期主张或执行。',
    ...(memory?['本期画面最终按 memory.scene。原来的提案背景仅供追溯，不把两稿拼接。若 status 为 test，以 memory.line 为内部核心主张，三项动作明确出现 memory.cue 中的视觉关系，禁止让主角为广告摆出不必要的姿势。若 hold 只供核对。保留实物演示，不把远期设想、服务或模型投票当成结论。']:[])
  ].join('\n'):'';
  const context=JSON.stringify({carrier,requiredFaces,brief:project.brief,materials:inputs.texts,findings:rows,consumerDecision,
    handoffScope:project.research?.conditional ? project.research.next : undefined,researchAdvice:advice,gaps:project.research?.gaps ?? [],feedback:project.feedback ?? []});
  let correction='';
  const inputsFromClient=[project.brief,...(project.feedback ?? []).map(item=>item.text)].filter(Boolean).join('\n');
  const checkPrice=pendingPriceCheck(inputsFromClient,carrier);
  const packaging=['packaging','packaging+kv'].includes(carrier);
  const allowedUnits=packaging ? specifiedPackageArrangement(inputsFromClient) : 0;
  const pin=source=>pinDesign(memory?.status==='test'?{...source,proposition:memory.line}:source,design);
  const render = source => {
    const draft=pin(source);
    const result=renderStrategy(draft,findings,eligible,carrier,requiredFaces);
    if(consumerDecision){
      const c=consumerDecision;
      const o=c.opportunity;
      if(o){
        if(/[?？]/u.test(draft.insight))throw Error('人群洞察需说出原做法何时不够用，不能反问或复述客户问题。');
        const cites=(group,item)=>item.refs.some(n=>group.findingNumbers.includes(n));
        if(!cites(draft.opportunity,c.market)||!cites(draft.opportunity,c.competition)||!cites(draft.decision,c.audience))
          throw Error('竞品资源与空隙须引用本轮消费判断已引的市场和竞品各至少一条，人群决策须引用本轮已引人群原件。');
        result.body+=(c.brand?'\n\n## 商业机会（反证前的工作假设）\n':'\n\n## 商业机会（待验证）\n')+[
          '- 要改变的行为　'+o.goal,'- 市场取舍　'+o.marketDecision,'- 同类取舍　'+o.competitionDecision,
          '- 人群取舍　'+o.audienceDecision,'- 综合判断　'+o.inference,'- 优先争取　'+o.change,
          '- 创意主张　'+o.proposition,'- 品牌记忆　'+o.signature,'- 替换检验　'+o.swap,'- 共同比较　'+o.measure
        ].join('\n');
      }
      if(c.brand){
        const opponent=c.brand.challenge.ref;
        if(!draft.opportunity.findingNumbers.includes(opponent)) throw Error('竞品资源与空隙必须引用直接挑战本品的研究 '+opponent+'，连同市场和已引竞品。');
        guardClaims([draft.brandRole,draft.proposition,draft.coreStrategy,draft.insight,...draft.actions,...draft.touchpoints.map(t=>t.action)].join(' '));
        result.body+='\n\n'+brandSummary(c.brand);
        if(design)result.body+='\n\n'+designSummary(design);
        if(memory)result.body+='\n\n'+memorySummary(memory);
      }
      const lines=[['市场样本',c.market],[c.competition.refs.length===1?'同类单例':'竞品对比',c.competition],['人群证据',c.audience]];
      result.body+=(c.brand?'\n\n## 原始消费判断（保留供核对，以同类复核后的取舍为准）\n':'\n\n## 消费判断（待验证）\n')+[
        ...lines.map(([label,item])=>'- '+label+'　'+item.line+'（研究 '+item.refs.join('、')+'）'),
        '- 证据边界　'+c.limit,'- 策略取舍　'+c.tradeoff,
        '- 可能的替代办法　'+c.alternative,'- 选择时的顾虑　'+c.choice,'- 另一种解释　'+c.rival,
        '- 简报原文　'+c.proof,'- 创意建议　'+c.move,'- 先核实顾客原本怎么选　'+c.probe,'- 再比较创意效果　'+c.test
      ].join('\n');
    }
    checkPrice?.(draft);
    if(packaging && [draft.coreStrategy,draft.insight,draft.brandRole,draft.proposition,
      ...draft.actions,...draft.touchpoints.map(t=>t.action)].some(line=>unsupportedOpeningClaims(line,inputsFromClient))) {
      throw Error('独立分装支持分次取用。原始 Brief 未确认具体开启能力，请保留已知的取用动作，把开启方式留待确认。');
    }
    if(packaging && [draft.coreStrategy,draft.proposition,...draft.actions,...draft.touchpoints.map(t=>t.action)]
      .some(line=>{
        const visible=fullPackageArrangement(line,inputsFromClient);
        return visible && visible!==allowedUnits;
      })) {
      throw Error('整盒装量可以写成规格。原 Brief 未确认要排列这些实物件数，请改为用装量标注或单件取用表达分装。');
    }
    return result;
  };
  let out;
  for (let attempt=0;attempt<2;attempt++) {
    const response=await call(instruction+'\n'+(carrier==='general'?'':'把三个动作围绕同一处可见关系组织。人刚做过的事能否从真实痕迹看出来？最有趣的变化本身要显出商品怎样帮到人。遮掉说明和笑脸、换一个同类品牌再看，若只剩装饰就重想。不能为了寓意牺牲用途、顾客原有办法的局限或已确认方向。')+'\n'+judgment+'\n'+decisionRule+'\n'+priceArtworkRule+(packaging?'\n'+packageArtworkRule+'\n'+packageOpeningRule:'')+correction,inputs.images,schema,{rules,context,assignment:'依据本案简报和已核研究制定夜航一页策略。'});
    try {
      out=pin(response.parsedOutput?.outcome ?? {});
      render(out);
      break;
    }
    catch(error) {
      if (attempt===1) throw error;
      correction='上次输出需修正：'+error.message;
    }
  }
  out=await compactStrategy(out,{call,project,carrier,render,onEvent,signal});
  // In auto mode, skip the extra blind-read + rewrite round trips (cuts 4 serial calls -> 1-2 calls).
  if (project.mode==='auto') {
    if(!compactnessIssue(out,!!design))await onEvent?.('自动模式已完成策略一页纸精简定稿');
    return render(out);
  }
  return readStrategyPage(out,{call,render,onEvent,signal,brief:project.brief});
}

async function compactStrategy(out,{call,project,carrier,render,onEvent,signal}) {
  const issue=compactnessIssue(out,!!project.research?.decisionStudy?.design);
  if (!issue) return out;
  await onEvent?.('比稿负责人正在精简策略页标题、动作和触点');
  const draft=Object.fromEntries(Object.keys(publicFields).map(key=>[key,out[key]]));
  try {
    const edit=await call('请作为同一负责人精简这份策略首页。'+issue+
      '保留原有策略取舍和事实限定，精简每个首页字段：核心策略约20–30字；洞察、角色、主张各一句；三个动作每条约15–25字，只保留画面中最重要的一处改变。'+
      '触点的 name 写原媒介或包装面，kind 须沿用原枚举；action 只补现场的一个阅读条件，一句约15–25字。把任何重复的镜头顺序从触点里删去。'+
      '保留已确认给观众看的信息和位置。目标价留在约束，只有 Brief 明确要求露价时才保留价签和目标价原限定。每个属性须保留它修饰的对象，不把原来分属不同原料的属性拼成一个新词。'+(project.research?.decisionStudy?.study?.opportunity?'洞察用有条件的事实或假设，把现有方法和未解决的一步说完整，禁止改成反问。不要让品牌主张变成操作说明。':'尚未实测的购买动机要写成问题。')+(project.research?.decisionStudy?.brand?'精简后保留两项理由。先在画面表现完整任务的范围、原办法的代价和看得见的处理结果，再让人亲手核实品牌细节。小小的体验样本不等于全部问题。品牌角色必须保留在同类中先试本品的理由，不作效果保证。':'')+'来源、机位、字号等可留给底稿。输出 copy，字段结构见 schema。',
      [],object({copy:object(publicFields)}),{editorial:true,rules:[],assignment:'修改既有策略文稿的客户可见文字。',context:JSON.stringify({carrier,brief:project.brief,draft,constraints:out.constraints,品牌取舍:project.research?.decisionStudy?.design ? {品类:out.insight,品牌:out.brandRole,试法:project.research.decisionStudy.design.offer.action} : project.research?.decisionStudy?.brand?.decision})});
    const copy=edit.parsedOutput?.copy;
    if (copy && Object.keys(publicFields).every(key=>Object.hasOwn(copy,key))) {
      const edited={...out,...Object.fromEntries(Object.keys(publicFields).map(key=>[key,copy[key]]))};
      render(edited);
      const pinned=pinDesign(edited,project.research?.decisionStudy?.design);
      if (!compactnessIssue(pinned,!!project.research?.decisionStudy?.design)) return pinned;
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    await onEvent?.('策略精简未完成：'+error.message);
  }
  await onEvent?.('保留精简前已核对的策略稿');
  // A failed editorial edit cannot replace the validated original or its research handoff.
  return out;
}

// Only these strings are visible on the strategy sheet. Keep references, metrics and decisions
// outside the reader packet and outside the set of fields the owner can edit here.
async function readStrategyPage(out,{call,render,onEvent,signal,brief}) {
  const draft={...out,actions:[...out.actions],touchpoints:out.touchpoints.map(t=>({...t}))};
  const fields=[
    ['核心策略',draft,'coreStrategy'],['人群洞察',draft,'insight'],
    ['品牌角色',draft,'brandRole'],['核心主张',draft,'proposition'],
    ...draft.actions.map((_,i)=>['执行动作',draft.actions,i]),
    ...draft.touchpoints.flatMap(t=>[['触点名称',t,'name'],['触点说明',t,'action']]),
  ];
  const page=fields.map(([section,holder,key],i)=>({line:i+1,section,text:customerText(holder[key])}));
  const kinds=['拗口','歧义','不直观'];
  const issue=object({line:numbered,quote:string,kind:{type:'string',enum:kinds},difficulty:string});
  await onEvent?.('独立读者只看策略首页，检查哪些话拗口、容易误读或难以想象');
  const read=await call('第一次读这张策略页，按正常阅读顺序读。只标出真实的表达障碍：哪里念不顺，哪个词指代不清，或哪句话读完仍想象不出它描述的事。'+
    '每处填行号、该行连续原话、问题类型和你读到这里具体卡在哪；通顺就留空。不要评判策略、证据或优先级，不索要补充研究，不写新方案，也不打分。',
    [],object({issues:list(issue)}),{delegate:true,editorial:true,rules:[],assignment:'你是独立读者，只负责策略首页的表达盲读。',context:JSON.stringify({page})});
  const reported=read.parsedOutput?.issues;
  if (!Array.isArray(reported)) throw Error('表达盲读没有返回意见列表，请重试策略');
  const issues=reported.filter(i=>i && Number.isInteger(i.line) && singleLine(i.quote) &&
    page[i.line-1]?.text.includes(i.quote) && kinds.includes(i.kind) && singleLine(i.difficulty));
  if (issues.length<reported.length) await onEvent?.('已略过无法对应首页原句或阅读问题类型的意见');
  if (!issues.length) {
    if (!reported.length) await onEvent?.('独立读者未发现需要改措辞的地方');
    return render(out);
  }
  for (const i of issues) await onEvent?.('表达盲读 · '+page[i.line-1].section+' · “'+i.quote+'”｜'+i.difficulty);
  const changes=await reviseFlaggedLines(page,issues,{brief,constraints:out.constraints},call);
  for (const {line,after} of changes) {
    const [,holder,key]=fields[line-1];
    holder[key]=after;
  }
  signal?.throwIfAborted();
  let result;
  try {
    result=render(draft);
  } catch (error) {
    await onEvent?.('措辞修改与原稿要求不符，保留原稿：'+error.message);
    return render(out);
  }
  for (const {before,after} of changes) await onEvent?.('负责人修改措辞 · “'+before+'” → “'+after+'”');
  if (!changes.length) await onEvent?.('负责人核对盲读意见后保留原措辞');
  return result;
}

export async function reviseFlaggedLines(page,issues,boundaries,call) {
  const edit=object({line:numbered,operation:{type:'string',enum:['改说法','删片段']},original:string,replacement:string});
  const owner=await call('只处理独立读者指出的表达问题。原意明确就用日常语言说直白；讲清楚必须猜时，直接删去含糊的半句，留下原句中明确的判断。'+
    '读者的疑问只用来定位卡点。不要选取疑问里的某种解释当答案，也不要替顾客补动机、产品工艺、执行细节或新卖点。'+
    '先看客户原话和全页已经明确的取舍。仅是术语拗口或动作说得太省的，写成具体的日常动作；已明确的客户要求和信息先后顺序都要保住。只有无法确定原意的部分才删。'+
    '把客户明确要解决的问题与尚未确定的实现方式分开：只要问题本身已写在简报里，就把它照客户原话说清楚。无需选定具体机制，也不能把整个问题当作猜测删除。'+
    '同一个疑问若也出现在其他被指出的行，读整句时一并处理。只要被指出的同一行还有这类无据延伸，就可改整行，保留已有信息。'+
    '逐行返回最小可读修改。改说法：original 为原文中唯一可定位的连续片段，replacement 只改措辞，含义必须能从原句本身读出。'+
    '删片段：original 为应删的连续原文（连同多余的连接词或标点），replacement 必须为空。保留已给条件、数字、否定和待核限定。'+
    '读一遍修改后的整句，确认剩下的话完整自然。每行最多一项；没有合适改法就略过。',
    [],object({edits:list(edit)}),{editorial:true,rules:[],assignment:'你是原比稿负责人，决定哪些措辞值得修改。',
      context:JSON.stringify({page,issues,boundaries})});
  const edits=owner.parsedOutput?.edits;
  if (!Array.isArray(edits)) throw Error('负责人未返回表达修改结果，请重试策略');
  const flagged=new Set(issues.map(i=>i.line));
  const numbers=text=>(text.normalize('NFKC').match(/\d+(?:\.\d+)?/gu) ?? []).sort().join('|');
  const changes=[];
  for (const e of edits) {
    if (!e || !flagged.has(e.line) || !singleLine(e.original)) continue;
    const before=page[e.line-1].text;
    const start=before.indexOf(e.original);
    if (start<0 || before.indexOf(e.original,start+1)>=0) continue;
    const deleting=e.operation==='删片段' && e.replacement==='';
    const rewriting=e.operation==='改说法' && singleLine(e.replacement);
    if (!deleting && !rewriting) continue;
    const after=(before.slice(0,start)+e.replacement+before.slice(start+e.original.length)).trim();
    if (!/[\p{L}\p{N}]/u.test(after) || before===after || numbers(before)!==numbers(after)) continue;
    changes.push({line:e.line,before,after});
    flagged.delete(e.line);
  }
  return changes;
}
