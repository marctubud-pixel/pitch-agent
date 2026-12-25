// Planning is deliberately separated from judging. The panel never receives
// this shortlist, discarded concepts, planning notes or drawing instructions.
const object = properties => ({type:'object', additionalProperties:false, properties, required:Object.keys(properties)});
const list = (items,minItems,maxItems=minItems) => ({type:'array',items,minItems,maxItems});
const string = {type:'string'};
function line(s,max=360) {
  if (typeof s!=='string' || !/[^\s\p{Cc}\p{Cf}]/u.test(s) || s.length>max)
    throw Error('创意总监未给出完整、简明的选稿依据，请重试。');
  return s.trim();
}
function rows(data,n) {
  if (!Array.isArray(data) || data.length!==n) throw Error('候选或入围数量不符，请重新筛选。');
  return data;
}
function clean(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]+/gu,'');
}
export async function directConcepts({ask, rules, context, fields, validate, refs, parents}) {
  const candidate = object({title:string, idea:string, mechanism:string,
    parentIds:fields.parentIds, refIds:fields.refIds});
  const proposal = await ask([
    '你是广告创意负责人。只做图前构思。按 JSON 返回十四个候选，暂不排名。简报红线优先，seed 作为用户方向，含糊时给出多种解释。',
    ...rules,
    '先明确受众在什么时刻需要什么改变。benefit 用一句常人能懂的话提炼核心利益，不虚构效果。features 提炼 1 到 5 个能看见的动作、产品结构、使用结果或文字形态。若信息不足标出假设。',
    refs.length
      ? '逐张读本轮图库图。conventions 概括选中样本的具体做法、重复点和可避开的惯例。只能描述这些样本，不推断市场稀缺性。'
      : '没有图库样本。conventions 只给可能的常规做法，标为假设，禁止声称已检索或断言市场稀缺。',
    '发散到不同的画面关系。试用产品的动作、受众体验、时间尺度、字形、材质转译等。人物和场景按需出现。避免只换颜色、字体或场景。同一焦点要能抢眼并解释好处。',
    '每项 title 是方向名，idea 说明先看到什么、怎样读出产品利益。mechanism 写一个具体关系，并说明换掉这个特征后哪部分必须重画。每项各不超过 120 字。',
    'parentIds 只用母图编号，refIds 只用图库编号。按规定每案选取，须能用十案覆盖所有母图和图库图。用户供图贯穿整轮。',
    JSON.stringify(context),
  ],object({benefit:string,features:list(string,1,5),conventions:string,candidates:list(candidate,14)}));
  const benefit=line(proposal?.benefit);
  if (!Array.isArray(proposal.features) || !proposal.features.length || proposal.features.length>5)
    throw Error('缺少能转化为画面的产品特征。');
  const features=proposal.features.map(f=>line(f,200));
  const conventions=(refs.length?'本轮参考观察 · ':'未选图库参考，以下为推测 · ')+line(proposal.conventions,600);
  const pool=rows(proposal.candidates,14).map((c,i)=>({
    id:'C'+(i+1), title:line(c?.title,100), idea:line(c.idea,600), mechanism:line(c.mechanism),
    parentIds:c.parentIds, refIds:c.refIds,
  }));
  for (const key of ['title','idea','mechanism']) {
    const distinct=new Set(pool.map(c=>clean(c[key])));
    if (distinct.has('') || distinct.size!==14) throw Error('十四个候选有重复，请重新发散。');
  }
  for (const [sources,field] of [[parents,'parentIds'],[refs,'refIds']]) {
    const {minItems,maxItems}=fields[field];
    const allowed=new Set(sources.map(f=>f.id));
    for (const c of pool) {
      const ids=c[field];
      if (!Array.isArray(ids) || ids.length<minItems || ids.length>maxItems ||
          new Set(ids).size!==ids.length || ids.some(id=>!allowed.has(id)))
        throw Error('候选使用了错误的参考或母图，请重试。');
    }
    if (sources.some(source=>!pool.some(c=>c[field].includes(source.id))))
      throw Error('候选未覆盖本轮选定的母图或参考，请重新构思。');
  }

  // Let an independent call remove weak alternatives and turn only the
  // selected hypotheses into executable briefs. No invented candidate IDs.
  const decision={id:{type:'string',enum:pool.map(c=>c.id)},reason:string};
  const result=await ask([
    '独立审视这批广告构思。只选十案出图，另四案淘汰。每个编号恰用一次。入围按呈现节奏排列，不预定成稿名次。仅返回指定 JSON。',
    ...rules,
    '先排除违反简报或纯靠文案解释的方案。核对第一眼最抓人的形状、字形、动作或细节，是否同时解释了具体利益。字形自身能承载创意，情绪要找得到产品带来的原因。允许不用人像。',
    '分别试换同类品牌和核心利益，指出哪些关系会消失。根据简报权衡，不能只奖励品牌双关。几案均能传达卖点时，优先不落俗套且能记住的一案。稀缺性仅按所见样本推断。',
    '保留多种解法，淘汰换皮重复，各写一句具体的 reason，描述画面、用户可感知的好处和取舍，不引用候选代号。入围必须沿用各自的母图和图库编号并整体覆盖每一张。若不足十案能遵守硬性要求，shortlist 与 rejected 均返回空数组，不能凑数。',
    '每个入围项 prompt 是完整单张执行稿，约 120 到 220 字。保留该构思的关键关系，给出视觉焦点、产品动作、画面留白与字级、材料光线、允许上画的确切字样及禁忌。把参考的具体借法和避让写进执行稿。不得引用编号或其他方案。',
    JSON.stringify({...context,benefit,features,conventions,candidates:pool}),
  ],object({shortlist:list(object({...decision,prompt:string}),0,10), rejected:list(object(decision),0,4)}));
  if (result?.shortlist?.length===0 && result?.rejected?.length===0)
    throw Error('符合简报硬性要求的构思不足十个，已暂停出图。请检查简报或重新构思。');
  const selected=rows(result?.shortlist,10), rejected=rows(result.rejected,4);
  const remaining=new Map(pool.map(c=>[c.id,c]));
  function take(row) {
    const c=remaining.get(row?.id);
    if (!c) throw Error('候选编号重复或不存在，请重新筛选。');
    remaining.delete(c.id);
    return {...c,reason:line(row.reason,500)};
  }
  const kept=selected.map(take);
  const discarded=rejected.map(take);
  // Apply the ordinary engine's checks (including near duplicates, all
  // reference and parent coverage) to exactly what will be drawn.
  const concepts=validate(kept.map((c,i)=>({...c,prompt:selected[i].prompt})));
  const note=({id,title,idea,mechanism,reason})=>({candidate:id,title,idea,mechanism,reason});
  return {concepts,plan:{benefit,features,conventions,referenceCount:refs.length,
    shortlist:kept.map(note),rejected:discarded.map(note)}};
}
