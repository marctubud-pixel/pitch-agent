import {createDesk,directEntry} from './creative-director.mjs';
// Compile the speaking order from the whole manuscript before choosing a visual style.
// This module has no file access, model calls, example text, page offsets or project overrides.
const size=s=>Array.from(s || '').length;
const unique=xs=>[...new Set(xs.filter(Boolean))];
const plain=s=>s?.replace(/[。；;，,]+$/u,'').trim() || '';
const key=s=>(s || '').normalize('NFKC').replace(/[\p{P}\s]/gu,'');
const guarded=s=>/仅当|如果|只要|若|除非|才可|不得|禁止|至少|至多|不超过|有待|未必|暂不|需要先|前提|不适合|不适用/u.test(s);
const scope=s=>/口径|统计范围|调查对象|样本|未披露|未见|仅核|未取得|不含|不代表|待核/u.test(s);
const sourceCount=p=>[p.title,...p.points].reduce((n,t)=>n+keyLength(t),0);
const keyLength=s=>size(s.replace(/\s/gu,''));
const safeParts=(xs,max)=>xs.length>0 && xs.every(s=>s && size(s)<=max);
const exactNumber=(text,value)=>Boolean(text && new RegExp('(?<![0-9.,])'+value.replaceAll('.','\\.')+'(?![0-9])','u').test(text));
const facts=s=>s.match(/(?:[+−-]?\d+(?:[.,]\d+)*)(?:%|％|万亿|亿|万|元|年|个月|天|秒|克|kg)?/giu) || [];
const tasks={brief:'界定任务',trend:'读懂数据',audience:'理解受众',peers:'看同类做法',strategy:'记住策略',
  execution:'说明做法',overview:'区分方向',direction:'读主张',work:'看完整作品',application:'看实际应用',
  breakdown:'解释细节',compare:'比较方案',decision:'确定下一步',cover:'开场',contents:'预告顺序',close:'收束',insight:'提出判断'};
const stripLabel=s=>s.replace(/^(?:主标|副标)\s*·\s*/u,'');
function uniqueNotes(lines) {
  const seen=new Set();
  return lines.map(s=>s?.trim()).filter(s=>{
    const id=key(s);
    if(!id || seen.has(id)) return false;
    seen.add(id); return true;
  });
}

export function buildTalkContext(plan) {
  const pages=plan.pages;
  const images=[...(plan.figures || []),...(plan.derivatives || [])];
  const byId=new Map(images.map(f=>[f.id,f]));
  const find=role=>pages.filter(p=>p.role===role);
  const strategy=find('strategy').map(p=>p.title).join(' ');
  const limits=find('strategy').flatMap(p=>p.points).some(s=>guarded(s) || /不|排除|放弃|禁止|避免|待定/u.test(s));
  const full=new Map(find('work').filter(p=>p.figures?.length===1).map(p=>[p.figures[0],p]));
  const order=unique((plan.figures || []).filter(f=>full.has(f.id)).map(f=>f.direction));
  const letter=id=>{
    const direction=byId.get(id)?.direction;
    const index=direction?order.indexOf(direction):[...full.keys()].indexOf(id);
    if(index>=0 && index<26) return String.fromCharCode(65+index);
  };
  const observations=new Map();
  for(const p of find('compare')) {
    (p.figures || []).forEach((id,i)=>{
      const text=p.points[i]?.split(/[。；](?=适合|适用于|更适合|可用于)/u);
      if(text?.length===2 && !guarded(text[0])) observations.set(id,plain(text[0]));
    });
  }
  const decisions=find('decision').flatMap(p=>p.points);
  const desk=createDesk(plan,{full});
  return {desk,byId,full,limits,letter,observations,strategy,decisions,packaging:plan.project?.carriers?.includes('packaging')};
}

// A short span is promoted only when its denominator, year and scope can still be read.
// Do not pick the first value out of a range, growth rate or multiple-choice series.
function leadFact(p) {
  if(p.figures?.length || !p.points.length || p.points.some(guarded)) return;
  const candidates=[];
  for(const [index,line] of p.points.entries()){
    const first=line.split(/[，；。]/u)[0].replace(/^[^：]{1,17}：/u,'');
    const m=first.match(/^((?:19|20)\d{2}年(?:度)?)([^\d]{2,19}?)(?:达到|达|约为|为)?(\d+(?:\.\d+)?(?:万亿|亿|万)?(?:元|件|家|人|吨|台|辆|次|户|人次|套|张))$/u);
    if(!m || /约为|高达|预计|接近|大于|低于|超过|不及|至少|至多|多于|少于|不含|将达|下降到/u.test(first) || /范围|上下|不足|超过|[约近最低高至～~—<>+-]$|[约近]|预计|测算|预测|估算/u.test(m[2]) || size(m[3])>10) continue;
    if(!p.sources?.some(s=>[s.evidence,s.conclusion].some(t=>exactNumber(t,m[3]) && t.includes(m[1])))) continue;
    const rate=line.split('，')[1]?.match(/^((?:同比|环比)(?:上升|增长|下降|增|降|减少)\s*\d+(?:\.\d+)?%)(?:[。；]|$)/u)?.[1];
    if(rate && !p.sources.some(s=>[s.evidence,s.conclusion].some(t=>exactNumber(t,m[3]) && exactNumber(t,rate.match(/\d+(?:\.\d+)?%/u)[0])))) continue;
    const limit=p.points.find(scope);
    const qualifier=limit && plain(limit).replace(/^统计口径为[^，；。]+，(?=非)/u,'');
    if(p.points.filter(scope).length>1) continue;
    if(qualifier && size(qualifier)>42) continue;
    candidates.push({title:m[3],points:[m[1]+m[2],rate,qualifier].filter(Boolean),
      score:(rate?3:0)+(qualifier?1:0)-index});
  }
  const top=candidates.sort((a,b)=>b.score-a.score)[0];
  if(top && top.points.length>1) return {title:top.title,points:top.points,layout:'measure',
    reason:'把一个有出处的绝对量和统计范围排在一起，其他口径留在讲述中。'};
}

function peerLines(p) {
  const caveats=p.points.filter(scope);
  const examples=p.points.filter(s=>!scope(s));
  if(examples.length<2 || examples.length>3 || p.figures?.length || caveats.length>1 ||
    !safeParts(caveats.length?caveats:['无'],45) || examples.some(guarded)) return;
  const rows=examples.map(s=>{
    const pair=plain(s).match(/^(.{2,18}?(?:官方网站|官网|官方商城|旗舰店|品牌店|主页|官微|门店))(.+)$/u)
      || plain(s).match(/^([^：:]{2,14})[：:](.+)$/u);
    if(!pair) return;
    const statement=pair[2].replace(/^(?:强调|突出|主打|显示|介绍|采用|：)/u,'');
    const clauses=statement.split(/[，；]/u);
    const tail=clauses.at(-1);
    const lead=clauses[0];
    const claim=size(statement)<=17?statement:
      (/^[\p{L}]{1,9}(?:单列|独立展示|单独展示|单独列出|放在首位|排在首位)$/u.test(tail)?tail:
       size(lead)<=18 && !/而|但|不|仍|例外|除|未/u.test(clauses.slice(1).join('')) ? lead:statement);
    if(!claim || size(claim)>22 || facts(s).some(n=>!claim.includes(n))) return;
    return pair[1]+'　'+claim;
  });
  if(rows.every(Boolean) && rows.every(s=>!s.slice(0,s.indexOf('　')).includes('　'))) return {layout:'ledger',title:p.title,points:[...rows,...caveats.map(s=>/^仅核到.+[，,]未见/u.test(s)?plain(s.split(/[，,]/u)[0]):s)],footer:caveats.length,
    reason:'并排对照各家的公开说法，小字说明材料边界。'};
}

// Decision items are often split across a brief, the strategy, and the last page.
const proofWords=/数据|报告|依据|佐证|证明|检测|检验|认证|口径|背书|对标|凭证|价差|实测/u;
function actionRows(p) {
  if(p.points.length<3 || p.points.length>6 || p.figures?.length || p.points.some(s=>guarded(s) || /推荐|主推|首选/u.test(s))) return;
  const items=p.points.map(s=>{
    const task=plain(s).replace(/^(?:请|需要|先)?(?:确认|核对|明确|确定|核实|补充)/u,'');
    if(task===plain(s)) return;
    if(task.includes('　')) return;
    const [main,...more]=task.split(/[，；]/u);
    const proof=main.match(/^(.{2,18}?)的(?:具体)?((?:对标|对照|配方|检测|营养|技术|测试|价格|采样|调研|数据|市场|用户|成本|合同|授权|生产|报告|认证).{1,24})$/u);
    const foot=more.find(q=>/未|暂|仅|限|只留|不可/u.test(q));
    const caption=proof && proofWords.test(proof[2]) ? proof[1]+'　'+proof[2] : main;
    if(!caption || size(caption)>43 || (foot && size(foot)>32) || facts(s).some(f=>!(caption+(foot || '')).includes(f))) return;
    return {caption,foot,proof:Boolean(proof && proofWords.test(proof[2])),s};
  });
  if(!items.every(Boolean)) return;
  const checks=items.filter(x=>x.proof), steps=items.filter(x=>!x.proof);
  const group=(title,rows,label)=>({
    title,label,points:rows.map(r=>r.caption+(r.foot?'，'+r.foot:'')),layout:'ledger',cues:rows.map(r=>r.s),
    reason:'把执行选择与需要依据的说法分开，保留限定和确认动作。'});
  if(checks.length && steps.length && checks.length<=3 && steps.length<=3)
    return [group('先确认执行条件',steps,'执行条件'),group('哪些说法需要依据？',checks,'待核实')];
  if(!checks.length && items.length<=3) return [group(p.title,steps,p.label)];
}

// Pair parts of a design with the information assigned to them. No automatic
// movement of a front-of-pack claim to a different panel.
function stepsFor(p) {
  const parts=p.title.split(/[，、；]/u);
  if(parts.some(x=>/\s/u.test(x)) || !safeParts(parts,10) || parts.length<2 || parts.length>4 || p.figures?.length || p.points.length<parts.length) return;
  const labels=parts.map(s=>s.match(/^(.{1,4}?(?:面|页|区|屏|端|侧|段|期|场|层|步|版|栏))/u)?.[1]);
  if(!labels.every(Boolean) || new Set(labels).size!==parts.length) return;
  const rows=labels.map(k=>p.points.filter(t=>t.includes(k)));
  if(rows.some(r=>r.length!==1) || new Set(rows.flat()).size!==parts.length) return;
  const extra=p.points.filter(x=>!rows.flat().includes(x));
  if(extra.length>1 || extra.some(s=>size(s)>36 || guarded(s))) return;
  const texts=rows.flat().map((s,i)=>{
    if(guarded(s)) return;
    const first=plain(s).split('，')[0];
    const list=first.match(/(?:只放|展示|分栏列出?|分别列出?|标明|注明|列明|重点放|突出)(.{2,25})$/u);
    if(list && !/不|禁止|避免|不宜|[仅需限]可/u.test(first) && facts(s).every(n=>list[1].includes(n))) return list[1];
    return plain(s);
  });
  if(p.points.some(guarded) || !safeParts(texts,35)) return;
  return {layout:'sequence',title:parts.join(' '),points:[...texts,...extra.map(s=>s.includes('未定，')?s.split('，')[0]:s)],footer:extra.length,
    reason:'按阅读顺序安排各位置的任务，把待定项单独标出。'};
}

function showCase(p,ctx) {
  const ids=p.figures || [];
  if(ids.length<2 || ids.length>4 || p.points.length<ids.length || p.points.length>ids.length+1 || !ids.every(id=>ctx.full.has(id))) return;
  // Keep expressed conditions verbatim. Never decide a winner by order.
  const cases=p.points.slice(0,ids.length).map(s=>{
    if(guarded(s) || scope(s) || /主推|首选|优先选|不宜|未必|不适|尚未|禁止|不推荐|不建议|未获/u.test(s)) return;
    const aim=plain(s).split(/[。；](?=适合|适用于|更适合|可用于)/u).at(-1).replace(/^(?:适合|适用于|更适合|可用于)/u,'');
    if(size(aim)<=18) return aim;
    const goal=aim.match(/(?:形成|呈现|建立|表现|强调|塑造|突出|营造)(?:更|一种|鲜明的|沉稳的|强烈的)*([^，。；]{2,13}(?:感|氛围|印象|调性))$/u);
    if(goal) return goal[1];
    const purpose=aim.match(/(?:最适合|更适合|适合在)(.{2,22}?)(?:[，。；]|$)/u);
    if(purpose) return purpose[1];
    const use=aim.match(/^(?:在)?(.{2,14}?)(?:第一眼|场景|完成|用于|展示|讲清|呈现|表达|塑造|建立|强调|突出|形成|传达|带动|强化|吸引|推动|触达|提高|为主|投放|传播)/u);
    if(use && !/[以用为与和或及的]$/u.test(use[1])) return use[1]+(aim.startsWith(use[1]+'场景')?'场景':aim.startsWith(use[1]+'第一眼')?'第一眼':'');
  });
  if(!safeParts(cases,20) || new Set(cases).size!==cases.length) return;
  const letters=ids.map(ctx.letter);
  if(!letters.every(Boolean) || new Set(letters).size!==ids.length) return;
  const labels=cases.map((s,i)=>letters[i]+'　'+s);
  const lead={title:/并排|横向|多维/u.test(p.title)?'各方案侧重什么？':p.title,points:labels,layout:'compareUses',cues:p.points.slice(0,ids.length),
    reason:'把作品介绍缩成适用情境，保留原图顺序。'};
  const explicit=p.points[ids.length];
  if(explicit) return /建议|优先|首选|主推/u.test(explicit) && size(explicit)<=70 ?
    [lead,{role:'decision',label:'选择依据',title:'推荐方案',points:[explicit],layout:'opening',cues:[explicit],
      reason:'推荐条件原句另起一页，避免只看到方案编号。'}] : undefined;
  // A soft recommendation requires a unique stated goal AND a matching observed cue.
  // No ranking is inferred if goals are absent, negative, or shared.
  const goals=/货架|陈列|社交媒体|详情页|手机开屏|电商|商场|户外|门店|地铁|直播|短视频|社交传播|送礼|礼赠|通勤|品牌识别|线下|线上/gu;
  const strategyGoals=unique(ctx.strategy.match(goals) || []);
  const hits=cases.map((s,i)=>({i,terms:(s.match(goals)||[]).filter(t=>ctx.strategy.includes(t))})).filter(x=>x.terms.length);
  if(!ctx.limits && strategyGoals.length===1 && hits.length===1 && hits[0].terms.length===1 && !/不|非|避免|放弃|暂缓|排除|尚未|待定|若|如果|而是|除外/u.test(ctx.strategy)) {
    const {i,terms:[goal]}=hits[0], id=ids[i], cue=ctx.observations.get(id);
    if(cue && size(cue)<=40 && !scope(cue) && !/并非|没有|不适|不能/u.test(cue) &&
       p.points.filter(t=>t.includes(goal)).length===1 && ctx.strategy.length<=80) {
      return [lead,{role:'decision',label:'按策略推演',title:'若以'+goal+'为主，先看方案 '+letters[i],
        points:[cue],focus:id,layout:'verdict',cues:[ctx.strategy,p.points[i]],
        reason:'策略与一套方案明确指向相同场景。单列条件与画面依据，供现场讨论。'}];
    }
  }
  return [lead];
}


function editorialLead(p,ctx) {
  if(p.figures?.length || p.points.some(guarded)) return;
  // A stated relative price is a question to justify, never a verified benefit.
  for(const s of p.points) {
    const price=s.match(/(?:价格|定价|售价)(比[^，。；]{1,12}?(?:高出|高|贵)(?:约|大约)?\d+(?:\.\d+)?(?:元|%)(?:上下|左右)?)(?:[，。；]|$)/u)?.[1];
    const check=price && ctx.decisions.find(d=>/^(?:确认|核对|核实)/u.test(d) && d.includes(price+'的') && proofWords.test(d));
    const evidence=check?.split(price+'的')[1]?.split(/[，。；]/u)[0];
    if(evidence && size(evidence)<=25 && !/不比|未定|不高|假设|暂不|不可|禁止/u.test(s+check))
      return {title:price,points:['顾客为什么愿意多付？',evidence+'待确认'],label:'定价设想',layout:'priceQuestion',
        reason:'从简报中的价差提出问题，把对标口径和证明留在后面的决策页。',cues:[p.title,...p.points]};
  }
  // Rank intact sentences by novelty and how closely they serve the brief.
  const anchored=p.points.map((s,i)=>{
    const tokens=Array.from(new Intl.Segmenter('zh',{granularity:'word'}).segment(s),v=>v.segment)
      .filter(t=>size(t)>1 && /[\p{L}\d]/u.test(t));
    const fresh=tokens.filter(x=>!p.title.includes(x));
    return {s,score:(fresh.length/(tokens.length || 1))*6+fresh.filter(t=>ctx.strategy.includes(t)).length*2-i*.2};
  });
  const choice=anchored.filter(a=>size(a.s)<=43 && !scope(a.s)).sort((a,b)=>b.score-a.score)[0];
  if(choice && size(p.title)<=22 && !p.points.some(s=>/待确认|暂定|必须|仅限|未定/u.test(s)))
    return {title:p.title,points:choice.score>1?[choice.s]:[],layout:'opening',
      reason:'保留与策略相关、能补充标题的一句，其他说明交给演讲者。'};
}

function audienceBeats(p) {
  // Keep the source's full time window and population. Only a complete
  // percentage clause can become the focal number, not a band or an estimate.
  const lines=p.points.map(t=>t.match(/^([^：:]{2,18})[：:](.+)$/u));
  if(!lines.every(Boolean) || lines.length<3 || p.points.some(guarded)) return;
  const metric=lines[0][2].match(/^((?:过去|最近|近)\d+(?:个)?(?:月|年|周)|\d{4}年)(\d+(?:\.\d+)?%)([^，。；：%]{4,22})[，；。]/u);
  if(!metric || parseFloat(metric[2])>100 || /^(?:至|到|以上|以下|上下|左右|[-—～~])/u.test(metric[3]) ||
     /增幅|涨幅|下降|增长|百分点|提高|降低/u.test(lines[0][1]+metric[3])) return;
  const scene=lines.findIndex((m,i)=>i>0 && /痛点|使用时刻|需求时刻|触发场景|购买动机/u.test(m[1]) && size(m[2])<=52);
  if(scene<1) return;
  const first={title:metric[2],points:[metric[1]+'，'+metric[3],lines[0][1]],layout:'stat',
    cues:p.points.slice(0,scene),reason:'将调查数字、时间和统计对象放在一起。'};
  const second={role:'insight',title:lines[scene][1],label:'使用场景',points:[lines[scene][2]],layout:'opening',
    cues:p.points.slice(scene),reason:'另起一页描述使用情境，避免把调查比例当成购买意愿。'};
  return [first,second];
}

function editPage(p,ctx) {
  const {title,points,role,figures=[]}=p;
  const pic=ctx.byId.get(figures[0]);
  const solo=x=>x && [x];
  if(role==='cover' && !figures.length && points.length && !points.some(s=>guarded(s) || facts(s).length))
    return [{title,points:[],cues:points,reason:'封面突出品牌与项目，开场句移到备注。'}];
  if(role==='brief') return solo(editorialLead(p,ctx));
  if(role==='audience' && !figures.length && p.sources?.length) {
    const beats=audienceBeats(p);
    if(beats) return beats;
  }
  if(role==='overview' && !figures.length && ctx.full.size>=2 && ctx.full.size<=4) {
    const names=[...ctx.full.keys()].map(id=>ctx.byId.get(id)?.direction);
    const rows=points.map(t=>t.match(/^([^：:]{2,14})[：:]\s*(?:主打|突出|围绕|聚焦|选用)?[「“《]([^」”》]{2,22})[」”》]/u));
    if(names.every((name,i)=>name && name===rows[i]?.[1]) && !points.some(guarded))
      return [{title:'各个方向突出什么？',points:names.map((n,i)=>n+'　'+rows[i][2]),layout:'index',
        reason:'从每套方案的首句提取主推信息，便于逐项比较。'}];
  }
  if(role==='decision' && !figures.length && points.length>=2 && points.length<=4 && !points.some(guarded)){
    const jobs=points.map(t=>t.match(/^([^：:]{2,12})[：:](.+)$/u));
    if(jobs.every(Boolean) && !points.some(t=>/首选|必须|不得|有待|未定|待核|待确认/u.test(t)) &&
       !jobs.some(m=>facts(m[2]).length)) return [{title:'接下来做什么？',points:jobs.map(m=>m[1]),layout:'index',
       reason:'先看各步行动，制作细则留在讲述中。'}];
  }
  if(role==='trend' && !points.some(s=>/·.*\d+%[：:]/u.test(s))) return solo(leadFact(p));
  if(role==='peers') return solo(peerLines(p));
  if(role==='execution') return solo(stepsFor(p));
  if(role==='compare') return showCase(p,ctx);
  if(role==='decision') return actionRows(p);
  if(role==='contents' && points.length>=2 && points.length<=5)
    return [{title,points,cues:['先看「'+points[0]+'」，最后讨论「'+points.at(-1)+'」。',...points],
      reason:'保留章名，按拆页后的实际页码定位。'}];
  if(role==='close' && !points.length && ctx.decisions.length)
    return [{title,points,cues:['最后，请一起确认下一步。',ctx.decisions[0]],reason:'以原有结语收束，下一步行动放在备注里。'}];
  if(role==='strategy' && !points.length && !figures.length && /^.{3,27}[：:].{4,22}$/u.test(title))
    return [{layout:'thesis',title,points:[],cues:[title],reason:'保留确认过的整句策略，先读主张，再看前提。'}];
  if(role==='work' && !points.length && figures.length===1 && pic && ctx.packaging && size(title)<=18) {
    const observation=ctx.observations.get(figures[0]);
    const words=pic.observation?.legibleText?.slice(0,3) || [];
    const cue=observation || (safeParts(words,15)?'请看包装上的「'+words.join('」「')+'」。':title);
    return [{layout:'plate',title,points:[],cues:[cue],reason:'保护包装的完整轮廓，文字让位给作品。'}];
  }
  if(role==='application' && !points.length && figures.length===2) {
    const scene=figures.map(id=>ctx.byId.get(id)).find(f=>f?.role==='mockup');
    const other=figures.map(id=>ctx.byId.get(id)).find(f=>f?.role==='extension');
    if(!scene || !other || !/延展|样机|应用/u.test(title)) return;
    const display=scene.label?.replace(/(?:场景)?样机$/u,'');
    if(!display || size(display)>18 || !other.label || size(other.label)>19) return;
    return [{layout:'placement',title:display,points:[],reason:'用实际场景命名样机，避免连续三页重复口号。',
      cues:[title,'请对照'+scene.label+'和'+other.label+'，看看主视觉在不同尺寸下是否仍能认出。']}];
  }
  if(role==='direction' && figures.length===1 && pic && !p.imageSide) {
    const main=points.filter(t=>/^主标\s*·/u.test(t)).map(stripLabel);
    const sub=points.filter(t=>/^副标\s*·/u.test(t)).map(stripLabel);
    if(main.length!==1 || sub.length!==1 || !main[0] || size(main[0])>23 || size(sub[0])>42) return;
    const deferred=!guarded(sub[0]) && !facts(sub[0]).length && (/主位|缩略图|阅读|主副标|留白|正面先|字体|背景色|版式|放大|版位/u.test(sub[0]) ||
      key(sub[0]).includes(key(main[0])));
    const rest=points.filter(t=>!/^主标\s*·|^副标\s*·/u.test(t));
    const observation=ctx.observations.get(figures[0]);
    const notes=uniqueNotes([title!==main[0]?title:null,deferred?sub[0]:null,
      ...rest.filter(s=>s!==observation || !ctx.full.has(figures[0]))]);
    return [{layout:ctx.packaging?'campaign':'headline',title:main[0],points:deferred?[]:[sub[0]],
      cues:notes.length?notes:[sub[0]],reason:deferred?'副标主要解释版面，移入演讲备注，主标照录。':'完整保留主标与副标，用字号区分两者。'}];
  }
}

export function planTalkPage(p,ctx,fallback) {
  const automatic=editPage(p,ctx);
  let entries=automatic || fallback(p);
  if(p.archive) entries=[{title:p.title,points:p.points,cues:p.points}];
  if(ctx.directed) entries=entries.map(row=>directEntry(p,row,ctx.desk));
  // Do not leak production instructions from manuscript.notes / internalNote.
  // Cover every supplied point in the display or the notes, including hidden qualifications.
  entries=entries.map((row,i)=>({
    ...row,cues:uniqueNotes(row.cues?.length ? row.cues : p.points.length ? p.points : [row.title]),
    reason:row.reason || (row.layout?'保留主句和相关依据，将展开说明移入备注。':
      (p.points.length && row.points.length===p.points.length ? '保留原有结构，避免拆散并列关系或条件。':'沿用原稿的短标题和图片。')),
    sourceChars:sourceCount(p),task:tasks[row.role || p.role] || p.label,part:i+1
  }));
  const covered=()=>[...entries.flatMap(x=>[x.title,...x.points,...x.cues])].map(key);
  for(const s of p.points) {
    const text=stripLabel(s);
    if(!covered().some(t=>t.includes(key(text)))) entries.at(-1).cues.push(text);
  }
  for(const row of entries) {
    if(!row.cues.length) row.cues=[row.title];
    row.cues=uniqueNotes(row.cues);
    row.screenChars=sourceCount(row);
  }
  return entries;
}

export function summarizeTalk(plan) {
  if(plan.edition!=='talk') return;
  const totals=plan.pages.reduce((sum,p)=>{
    if(p.editorial?.part===1) sum.original+=p.editorial.sourceChars || 0;
    sum.current+=sourceCount(p);
    return sum;
  },{original:0,current:0});
  return {...totals,added:plan.pages.length-plan.sourceCount};
}
