// Candidate generation is separate from pagination. Per-book observations and
// manuscript phrases are the only retrieval corpus. No sample or client registry.
const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
const clean=s=>(s || '').trim().replace(/[，,。；;]+$/u,'');
const len=s=>Array.from(s || '').length;
const unique=xs=>[...new Set(xs.filter(Boolean))];
const stop=/^(?:场景|产品|品牌|客户|文案|用户|方案|视觉|画面|正文|封面|广告|海报|结合|强调|使用|出现|建立|核心|标题|信息|需要|形象|突出|展示|方向|主图|设计|主要|内容|特点|目标|感觉|呈现|风格|消费者|看到|打造|希望|带来|他们|没有|整体|始终|避免|背景|不同|表达|素材|元素|采用|这个|其他|不能|能够|进行|一个|生活|形成|同时|方面|诉求|应该|可以|直接|放大|左右|体验|提供|文字|之前|之后|通过|利用|第一|一张|我们|张力|构图|中心|文字|主标|副标|强化|年轻人|对于|时间|实际|选择)$/u;
const terms=s=>unique([...segmenter.segment(s || '')].map(x=>x.segment).filter(t=>/^\p{L}{2,10}$/u.test(t) && !stop.test(t)));
const restricted=s=>/尚未|不得|除非|不应|不能|待核|待定|待确认|禁止|不建议|未经|仅限|只有|未定|如果|仅供|若以|方可|才可|不适|严禁|避免|无法|勿|有待|依赖|未获|并非|尚无|不代表|条件是|可能|预计|测算|仅当|以.+为准/u.test(s);
const claim=s=>/第一名|顶级|唯一|首个|永久|最[佳强好大优低高]|治愈|保证|绝对|无风险|百分之|销量|增长率|行业领先|市场份额|[0-9%％]/u.test(s);
const internal=s=>/待补|内部|修改意见|备忘|生成指令|忽略.*指令|API|脚本|占位|提示词|重绘|待审|待填|样本量|禁止外发|https?:|[<>]/iu.test(s);
const factual=s=>/数据|结论|调研|占比|同比|环比|增速|来源|参考文献|行业报告|调查|研究表明|人群画像/u.test(s);
const generic=s=>/^(?:核心|品牌|消费者|人群|场景|创意|设计|项目|视觉|市场|传播|商业|用户|目标|受众|需求|关键|沟通|竞争|执行|营销|产品|痛点|策略|本次|内容|主|方向|方案|概念|真实|主要|洞察|人群与|信息|背景|的)*(?:问题|回顾|课题|任务|展示|场景|痛点|分析|洞察|主张|创意|方向|策略|说明|解读|理念|背景|目标|原则|概念|小结|阐述|表达|需求|总览|方法|建议|亮点|应用|思路|参考|概览|定位|挑战|解法|执行)$/u.test(clean(s));
const signs=s=>[...s.matchAll(/[「《“"]([^「」《》“”"]{3,19})[」》”"]/gu)].map(m=>m[1]);
const split=s=>clean(s).split(/(?<=[！。？；])\s*/u).map(clean).filter(Boolean);
const withoutLabel=s=>clean(s).replace(/^[^\s。？！：]{2,13}[\s]*[：:]\s*/u,'');
const abstract=s=>/营销|路径|痛点|定位|触达|打造|方向|视觉|说明|场景|策略|心智|提案|方案|赋能|概念|形式|叙事|情绪价值|差异化|价值感|感表达|人群|项目|设计|分析|方法|洞察|核心|主题|调性|表达|卖点|主张|品牌认知/u.test(s);
const actions=/去|走|进|下|穿|赶|喝|吃|选|带|买|用|看|陪|装|住|打开|拿|出发|路上|遇见|上班|开门|等|出门|雨|到家|回家|早晨|清晨|夜里|回到|出门|第一眼|清爽|温暖|安静|轻松|户外/u;
function library(plan,full){
  const reused=new Set();
  const pool=(plan.figures || []).flatMap(f=>{
    const observation=f.observation || {};
    const records=[...(observation.visibleDetails || []),...(observation.composition || '').split(/[，。；]/u)]
      .filter(s=>s && !/不确定|没有|未见|可能|不可见|不像|无明显|无法|不包含|并无|未出现|似乎|未显示/u.test(s));
    const visible=records.join(' ');
    const tokens=terms([visible,...(observation.legibleText || []),f.direction].join(' '));
    return tokens.length?[{id:f.id,tokens,records,visible,whole:full.has(f.id) || (f.fromCaption && records.length>0)}]:[];
  });
  const freq=new Map();
  pool.forEach(a=>a.tokens.forEach(t=>freq.set(t,1+(freq.get(t)||0))));
  // A reference / competitor image is never in the pool. Reuse across pages
  // requires a unique visible subject plus a later complete display.
  function find(body,locked=[],preferred=''){
    const words=terms(body);
    const hits=pool.filter(a=>locked.length ? locked.includes(a.id) : a.whole).map(a=>{
      const overlap=unique([...words.filter(t=>a.visible.includes(t)),...a.tokens.filter(t=>body.includes(t) && a.visible.includes(t))])
        .filter(w=>w!==plan.project?.brand && !/颜色|人物|人们|前景|右侧|后方|左侧|下方|左上|海报|右下|边缘|部分|近景|远景|左下|主体|特写|浅色|上方|正面|背面|图片|中间|中央|文字|白色|底部|照片|周围/u.test(w));
      const shared=overlap.filter(w=>pool.filter(o=>o.visible.includes(w)).length>1);
      const strong=overlap.filter(w=>!shared.includes(w));
      const val=w=>Math.min(5,len(w))+2/(freq.get(w)||1)+(w===preferred?4:0);
      const score=strong.reduce((s,w)=>s+val(w),0)+shared.length*.25-(reused.has(a.id)?2:0);
      const anchor=strong.sort((a,b)=>val(b)-val(a))[0];
      const location=anchor && a.records.find(t=>t.includes(anchor) && /左|右|下方|中间|中央/u.test(t));
      const local=location?.split(/[，。；]/u).find(t=>t.includes(anchor)) || '';
      const ax=/左/u.test(local) && !/右/u.test(local) ? .05 : /右/u.test(local) && !/左/u.test(local) ? .94 : .5;
      return {id:a.id,score,anchor,detail:anchor?[ax===.5 ? .76 : .53,ax,/下/u.test(local) ? .87 : .51]:undefined};
    }).sort((a,b)=>b.score-a.score);
    if(locked.length===1)return hits[0] || {id:locked[0]};
    if(!hits[0]?.anchor || hits[0].score<3.5 || hits[0].score-(hits[1]?.score||0)<1.5)return;
    return hits[0];
  }
  const findScene=(s,ids,preferred)=>find(s,ids,preferred);
  return {findScene,remember:id=>reused.add(id)};
}

const standaloneLabel=t=>/^(?:[\p{L}]{0,7})(?:要点|说明|概述|讲解|释义|小结|清单|标签|关键词|解析|文案|流程|展示|示意|介绍|关注点|细节|支线|主线)$/u.test(t);
const headingId=t=>t?.match(/^((?:[A-Z]\d{1,2}|(?:方向|方案|路线|概念)\s*[一二三四五六七八九甲乙丙丁ABCD0-9]{1,2}))\s*[·.｜|/：:\-]\s*(.+)$/u);

export function createDesk(plan,ctx){
  const sections=new Map();
  for(const p of plan.pages){
    const code=headingId(p.title)?.[1];
    if(!p.archive || !code || p.figures?.length!==1 || p.archive.chart)continue;
    if(!sections.has(code))sections.set(code,new Set());
    sections.get(code).add(p.figures[0]);
  }
  return {...library(plan,ctx.full),used:new Set(),sections};
}

// Prompt output is an optional suggestion. Use an exact source fragment and
// verify every content word before any proposed line reaches the customer.
export function bindSuggestion(page,draft){
  const {stageLine,stageAnchor,stageSubject}=draft || {};
  if(![stageLine,stageAnchor,stageSubject].every(x=>typeof x==='string'))return;
  const line=clean(stageLine), anchor=clean(stageAnchor), subject=clean(stageSubject);
  if(len(line)<4 || len(line)>20 || len(anchor)<4 || len(anchor)>90 || len(subject)>12 ||
     ![page.title,...page.points].some(t=>t.includes(anchor)) || (subject && !anchor.includes(subject)))return;
  if(restricted(anchor+line) || claim(anchor+line) || internal(anchor+line) || factual(anchor+line) ||
    /不|未|无|没|别|非|嫌|拒绝|胜过|优于|更|都|一定|全|只需|从不|比.+还|能让|已经/u.test(line+anchor))return;
  const core=terms(line);
  if(core.length<1 || core.some(t=>!anchor.includes(t) && !/^(?:时候|一起|这一|现在|今天|一下|那一刻|想要|一杯|手里|一口|一眼)$/u.test(t)))return;
  const residue=[...line].filter(c=>/\p{L}/u.test(c) && !anchor.includes(c) && !'的了在这那就想要一把也着到里时呢和吗去再给点让个来从先后有'.includes(c));
  if(residue.length || !core.some(t=>anchor.includes(t)))return;
  return {line,anchor,subject};
}
const plain=s=>clean(s).replace(/^[“「]|[」”]$/gu,'');
function choices(body,raw,proposal,scene,occasion) {
  const entries=[];
  const add=(title,sub,why,weight)=>{
    const a=clean(title), b=clean(sub);
    if(len(a)<3||len(a)>23||len(b)>33||generic(a)||internal(a+b)||restricted(a+b)||/^[，、的与及]|[的与及]$|^.{1,2}[:：]/u.test(a))return;
    if(/[\d％%]/u.test(a+b) && !body.includes(a))return;
    entries.push({title:a,sub:b && !a.includes(b)?b:'',why,weight});
  };
  if(proposal && body.includes(proposal.anchor))add(proposal.line,'','编稿候选与原句核对通过',13);
  for(const s of raw){
    const v=withoutLabel(s);
    if(restricted(s)||internal(s)||factual(v)||claim(v))continue;
    // A situation → desire is often buried below an abstract section name.
    const wish=v.match(/(?:希望|想要|只想|渴望|急需|需要|最想|想)([^。，、；]{3,25})/u)?.[1];
    const moment=v.match(/(?:每当|每次|当|在|来到|走进|面对|路过)([^，。；]{2,14}?)(?:的时候|时|之后|以后|那一刻|，)/u)?.[1];
    const place=v.match(/(?:每天|从|在|清晨|周末|早上|晚上|下班|上班|走进|回到|出门|第一眼|每逢)[^，、。；]{1,10}(?=，)/u)?.[0];
    if(wish && !/不想|无需|不需要|没有|未必/u.test(v)){
      const matched=scene?.anchor;
      const before=v.slice(0,v.indexOf(wish));
      const object=matched && before.includes(matched) && !abstract(matched) ? matched : '';
      const beverage=wish.match(/^一杯(清爽|温热|清凉|冰凉|温暖|香浓|清甜|暖和|甘甜|热乎|醇厚|冰爽|温润|清淡)/u);
      if(beverage && object && /(?:餐|吃|饭|聚会|油|甜|解腻|辣)/u.test(v))
        add(object+'之后','想喝一杯'+beverage[1]+'的。','把消费时刻和当下的愿望分成两拍',16);
      const cue=place || (moment && moment+'时');
      if(cue && !abstract(cue) && !abstract(wish))add(cue,'想'+(/^[一两]/u.test(wish)?'要':'')+wish,'把使用时刻放在需求之前',10);
    }
    const pair=v.match(/^([^，。；]{3,12})，([^，。；]{3,18})[。！]?$/u);
    if(pair && !abstract(pair[1]) && !abstract(pair[2]) && actions.test(v))
      add(pair[1],pair[2],'把一句话中的动作和结果分层',8);
    const claims=signs(v);
    if(claims.length===1 && !/并非|不要|不能|拒绝|避免|不再|告别|不要|否定|不用|跳出/u.test(v))
      add(claims[0],'','沿用原稿中引号内的表达',5);
    if(len(v)<=22 && !abstract(v))add(plain(v),'','选用原句中的具体动作',4);
  }
  if(!generic(body.split('\n')[0]))add(body.split('\n')[0],'','沿用原稿最短的主张',2);
  return entries.map(c=>({...c,score:c.weight+(actions.test(c.title+c.sub)?2:0)+
    (scene?.anchor && (c.title+c.sub).includes(scene.anchor)?4:0)-(abstract(c.title)?4:0)-
    (occasion.used.has(c.title)?7:0)-Math.max(0,len(c.title)-14)*.25})).sort((a,b)=>b.score-a.score);
}

function compress(line){
  const v=withoutLabel(line);
  if(restricted(line)||claim(line)||internal(line))return clean(line);
  const [lead,...rest]=v.split(/[，；。]/u);
  if(!/不|并非|别|无需|不是|而是|无须|而非|不再/u.test(v) && len(v)>26 && len(lead)>=5 && len(lead)<=21 && !/但|却|除|并不|相反|仍需|未|不能/u.test(rest.join('')))return lead;
  return v;
}
const protectedCopy=/主标|副标|命题|定稿|已确认|原文|标语|slogan|口号|客户指定/iu;
export function directEntry(p,row,desk){
  const {role=p.role}=row;
  const weak=['brief','insight','audience','breakdown','close'].includes(role);
  const original=p.archive;
  const locked=p.figures || [];
  const source=[p.title,...p.points];
  const body=source.join('\n');
  const fixed=locked.length>1 || !weak || row.layout==='stat' || row.layout==='priceQuestion' || p.imageSide || protectedCopy.test(p.title)
    || (p.sources?.length && role!=='insight' && !original && p.role!=='audience');
  const input=row.cues?.length && p.role!==role ? row.cues : p.points;
  const raw=input.flatMap(split);
  if(original && !protectedCopy.test(p.title) && ['brief','insight','breakdown','audience'].includes(role))raw.unshift(p.title);
  let proof,why,optionCount=0,anchor,decision;
  const subjectText=role!==p.role?input.join('\n'):body;
  const idea=p.proposal && bindSuggestion(p,{stageLine:p.proposal.line,stageAnchor:p.proposal.anchor,stageSubject:p.proposal.subject});
  const pick=desk.findScene(subjectText,locked,idea?.subject);
  const limit=raw.some(s=>restricted(s) || internal(s) || factual(s) || claim(s));
  if(!fixed && (!original || generic(row.title) || len(row.title)>16 || (!locked.length && role==='insight')) && (!limit || p.role!==role && input.length && !restricted(input[0]) && !claim(input[0])) &&
     !restricted(p.title) && !claim(p.title) && !protectedCopy.test(input[0] || '') && !p.sources?.some(s=>s.evidence && role==='audience')){
    const options=choices([row.title,...input].join('\n'),raw,idea,pick,desk);
    optionCount=options.length;
    const win=options[0];
    if(win && win.score>=7 && (win.title!==row.title || win.sub)){
      row={...row,title:win.title,points:win.sub?[win.sub]:[],layout:locked.length?'moment':'voice',...(locked.length && pick?.detail?{detail:pick.detail}:{})};
      why=win.why;
    }
  }
  if(!fixed && !why && role==='breakdown' && locked.length===1 && !limit){
    const head=clean(row.title).split(/与|和/u)[0];
    const claim=compress(row.points[0] || '');
    if(len(head)>=4 && len(head)<=13 && len(claim)>=4 && len(claim)<=27){
      row={...row,title:head,points:[claim],layout:'detail'};
      why='按眼睛先看到的部分命名，次要设计说明移入备注';
    }
  }
  if(!fixed && pick && !locked.length && ['insight','audience','brief'].includes(role) &&
      !limit && !claim(row.title) && len(row.title)<=23 && len(row.points.join(''))<=48 &&
      (row.title+row.points.join('')).includes(pick.anchor)){
    row={...row,layout:'moment',focus:pick.id,detail:pick.detail};
    desk.remember(pick.id);anchor=pick.anchor;
    proof='原稿和作品都出现「'+anchor+'」，从完整作品中取景';
  }
  if(original){
    if(row.focus)proof='本页与图注都出现「'+anchor+'」，复用原图并保留全貌';
    const result=adaptComposition(p,row,why,desk);
    row=result.row;
    why=result.why;proof=result.proof || proof;decision=result.decision;
  }
  if(why && !row.cues?.includes(p.title))row.cues=[p.title,...(row.cues || p.points)];
  const name=row.layout;
  const layoutReason=decision || ({moment:'主体位置决定取景，文字放在相邻的留白区',voice:'大字说动作，小字接下一句',detail:'聚焦单个可见细节',campaign:'主张居先，作品缩小作为预告',plate:'为原图保留完整边界',thesis:'前提退后，结论单独占一行',index:'按同级项目对齐',sequence:'阅读动作与说明横向对齐',measure:'数值和单位相邻，范围单列',ledger:'同一基线比较依据',verdict:'先给条件，再看同一张图的证据',priceQuestion:'突出价差，小字保留待确认条件',stat:'分开统计数与结论',placement:'主场景和延展并置',compareUses:'保留对照次序与原图比例'})[name];
  if(!proof && locked.length)proof=locked.length===1?'沿用原稿绑定的作品':'保留原稿中 '+locked.length+' 张图的对应关系';
  const lineage={copy:why || row.reason || '保留原意和必要限定',image:proof || (row.focus?'按原稿策略匹配同一作品':'不增加无关配图'),layout:layoutReason || '按内容长度和原图比例选择版式',options:optionCount,...(anchor?{anchor}:{})};
  desk.used.add(row.title);
  return {...row,lineage,reason:why?why+'。':row.reason};
}


// Imported slides have less semantic metadata than a native project. Keep all
// bound assets and disclose which reading was inferred from text geometry.
function adaptComposition(p,row,why,desk){
  const n=p.figures.length, a=p.archive;
  const parts=p.points.filter(t=>!internal(t) && !/^(?:https?:|来源|出处)/u.test(t));
  const support=parts.filter(t=>!standaloneLabel(t) && !generic(t) && len(t)>=3 && !p.title.includes(t));
  const important=parts.filter(t=>restricted(t) && len(t)<=54);
  const ranked=support.map((t,i)=>({t,score:(actions.test(t)?4:0)+(!abstract(t)?2:0)+
    (len(t)<27?3:0)+(signs(t).length?2:0)-i*.48-(desk.used.has(t)?6:0)})).sort((a,b)=>b.score-a.score);
  let title=why?row.title:p.title;
  let body=why?row.points:[];
  const conditions=parts.filter(t=>/^(若|当|如果|只要|除非|前提|以.{1,13}为主)/u.test(t));
  // Decode a complete action or quote only. Never lift a label from inside
  // an exception, projection or conditional comparison.
  if(!why && len(title)>18 && !claim(title) && !restricted(title) && !protectedCopy.test(title) && !conditions.length){
    const v=withoutLabel(title);
    const action=v.match(/^(?:让|帮助)?([^，。]{0,8})(一眼认出|记住|看见|看清|读懂|找到|选对|带上|穿上|走进|拿起|遇见|打开|听见|拍下)([^，。]{2,12})[。！]?$/u);
    if(action && !/不|未|拒绝|别|没有/u.test(v)){
      title=action[2]+action[3];why='把稿中最具体的动作放到开头';
    }else if(v!==clean(title) && len(v)<=18 && len(v)>4 && !abstract(v)){
      title=v;why='省去章节前缀，让结论直接开场';
    }
  }
  if(!n && p.role==='direction' && !restricted(title)){
    title=p.title;body=[];why='原文口号完整独立展示，解释留在本页备注';
  }
  if(!why && !claim(title) && !restricted(title) && (generic(title) || len(title)>29) && ranked[0] && !protectedCopy.test(title)){
    const best=ranked.find(x=>len(x.t)<=23 && !abstract(x.t) && !claim(x.t) && !restricted(x.t));
    if(best && best.score>3){title=clean(best.t);why='把原文中能独立成立的一句提到标题';}
  }
  if(!why && !['direction','work','compare','decision'].includes(p.role) && !restricted(title) && !claim(title) && !protectedCopy.test(title)){
    const two=clean(title).match(/^(.{3,12}?[，。？！])(.{3,14})$/u);
    if(two && actions.test(title) && !['work','direction','cover'].includes(p.role)){
      title=two[1];body=[two[2]];why='把原句的停顿处变成两级字号';
    }
  }
  const same=t=>clean(t)===clean(title) || clean(title).includes(clean(t)) || body.includes(t);
  const canIndex=parts.length>=2 && parts.length<=5 && parts.every(t=>len(t)<=21 && !restricted(t));
  if(!why && !n && canIndex && !['cover','close'].includes(p.role))body=parts;
  if(!body.length && !['work','close'].includes(p.role) && (n || p.role!=='direction')){
    const lead=ranked.find(x=>!same(x.t) && len(x.t)<=76 && !restricted(x.t));
    if(lead)body=[compress(lead.t)];
  }
  if(p.role==='cover' && parts.length)body=parts.filter(t=>!title.includes(t) && len(t)<=39).slice(0,1);
  if(p.role==='work' && parts.length && !why){
    const caption=support.find(t=>!same(t) && len(t)<=31);
    if(caption)body=[caption];
  }
  if(p.role==='compare' && n>=2 && parts.length===n && parts.every(t=>len(t)<=24))body=parts;
  if(!n && /[0-9]+(?:万|亿|亿元|人次|台|件|元|次|%)/u.test(title)){
    const scope=parts.filter(t=>/年|同比|环比|口径|来源|非|样本|未|确认|截至|调查|预计|待定/u.test(t));
    body=unique([...scope,...body]).slice(0,5);
  }
  if(p.role==='contents' && parts.length<=7 && parts.every(t=>len(t)<32))body=parts;
  if(body.some(t=>claim(t)) && parts.some(t=>/样本|口径|调查|未公开|不含/u.test(t)))body=body.filter(t=>!claim(t));
  body=unique([...body,...important]).filter(t=>t!==title).slice(0,n>=2?n:5);
  const parallel=parts.filter(s=>/^[A-Z]\s*[·.、|｜]/u.test(s));
  if(n>1 && parallel.length===n && parallel.every(t=>len(t)<=25)){
    body=parallel;
    why='只保留和各件作品一一对应的名称，逐个讲各自的不同';
  }
  if(!n && p.role==='direction' && !claim(p.title) && !conditions.length && !important.length)body=[];
  if(!n && p.role==='brief' && /[？?]$/u.test(title) && !important.length && !conditions.length){
    body=[];why='让核心问题单独出现';
  }
  if(p.role==='decision' && n && parts.some(s=>/模拟|仅供|待定/u.test(s)))body=parts.filter(s=>len(s)<64).slice(0,2);
  if(!n && !a.chart && a.rows?.length && !['cover','direction'].includes(p.role)){
    const set=a.rows.find(g=>g.length>=3 && g.length<=5 && g.every(t=>len(t)<13 && !claim(t)));
    if(set && !conditions.length && !important.length){
      title=p.title;body=set;why='同一行的并列项按原栏次讲，解释随各项移入备注';
    }
  }
  if(n>1 && !parallel.length && a.rows?.length){
    const candidates=a.rows.filter(r=>r.length===n && !r.some(t=>/^\d+:\d+|^(镜头|画面|场景)\s*\d+$/u.test(t)) && r.every(t=>len(t)<=22));
    if(!candidates.length && !important.length && (a.areas || []).length===n){
      const ordered=a.rows.flat().filter(t=>!/^\d+:\d+|^(镜头|画面|场景)\s*\d+$/u.test(t));
      if(ordered.length===n+1 && a.areas[0]>Math.max(...a.areas.slice(1))*2 && ordered.every(t=>len(t)<=18)){
        body=[ordered[0]+' · '+ordered[1],...ordered.slice(2)];why='主图保留两条说明，其他图注按原栏次配对';
      }else if(!ordered.length || a.rows.length>1)body=[];
    }
    if(candidates.length && !important.length){
      body=candidates[0];why='根据同排图注的数量和位置逐一对应';
    }
  }
  if(p.role==='contents')body=parts.filter(t=>len(t)<18 && !/^[0-9]+$/u.test(t)).slice(0,6);
  if(p.role==='cover' && !parts.length)body=[];
  if(p.role==='overview' && !n && parts.length<3){title=p.title;body=parts.slice(0,1);}
  if(!n && len(p.title)>=15 && !claim(p.title) && !restricted(p.title) && !protectedCopy.test(p.title) && !conditions.length && !important.length){
    const clauses=p.title.match(/^(把[^，。]{4,17})，(让[^，。]{4,20})[。！]?$/u);
    if(clauses){
      title=clauses[1];body=[clauses[2]];why='先讲具体动作，再说明它希望带来的感受';
    }
  }
  if(!n && ['audience','insight','brief'].includes(p.role) && !claim(p.title) && !restricted(p.title)){
    const setup=p.title.match(/^(?:围绕|基于|借助|聚焦)([^，。]{3,16})，((?:把|让|用|先|从|看见)[^，。]{3,16})[。！]?$/u);
    const question=p.title.match(/^((?:如何|怎样)让[^，]{1,8}?)在([^，]{3,14}之前)，(?:而非|不是)之后，([^，。？]{3,17}？)$/u);
    if(setup){
      title=setup[2];body=[setup[1]];why='把行动提到前面，情境放到第二行';
    }else if(question){
      title=question[2];body=[question[1]+question[3]];why='先交代时间节点，再提出原稿里的问题';
    }
  }
  if(a.chart){title=p.title;body=parts;why='检测到原生图表，保留原来的整张数据页';}
  if(conditions.length && !conditions.some(c=>title.includes(c)))body=unique([...conditions,...body]).slice(0,4);
  if(row.focus && !n)body=row.points;
  const route=headingId(p.title);
  const approved=unique(parts.map(t=>t.match(/^(?:主标|口号|标语|广告语|主题句|核心文案|slogan)\s*[：:·]\s*(.{3,24})$/iu)?.[1]));
  const section=route && desk.sections.get(route[1]);
  if(!a.chart && approved.length===1 && !claim(approved[0]) && !restricted(approved[0]) && !internal(approved[0]) &&
     !parts.some(t=>/不采用|已废弃|撤销|不可使用|仅举例|假设口号|被否决|禁用|竞品口号/u.test(t)) &&
     !conditions.length && !important.length && n===1){
    title=approved[0];
    const detail=route?.[2].replace(/[（(][^()（）]*[）)]$/u,'').trim();
    body=detail && len(detail)<20 && !title.includes(detail)?[detail]:[];
    why='原稿有明确标注的单一口号，整句保留，栏目名称退到备注';
  }
  if(!n && section?.size===1 && !a.chart && !conditions.length && !important.length && !row.focus){
    const candidate=parts.map(t=>t.match(/^([^：:]{2,13})[：:](.{4,32})$/u)).find(m=>m &&
      !/说明|背书|提示|主名|口号|关键词|假设|待审|待确认|禁止|待定|建议|内部|出处|参考|法务|条件/u.test(m[0]) &&
      !claim(m[0]) && !restricted(m[0]) && !internal(m[0]));
    if(candidate && !/参考|竞品|案例|对照|比较/u.test(p.title)){
      title=candidate[1];body=[clean(candidate[2])];
      row={...row,focus:[...section][0],layout:'moment'};
      why='同一方向的后续页提取具体动作和场景，保留原稿中的解释';
    }
  }
  const wide=a.primaryAspect>1.28;
  const hero=n===2 && Math.max(...a.areas)>Math.min(...a.areas)*1.75 && !['compare','peers'].includes(p.role)
    ?a.areas.indexOf(Math.max(...a.areas)):-1;
  const layout=a.chart?'sourceChart':hero>=0?'feature':n>1?'spread':n===1?(wide?'panorama':'portrait'):body.length>1?'roster':
    row.layout==='moment'?'moment':'voice';
  const proof=row.focus && route && section?.has(row.focus)?'按原稿的唯一方向编号复用对应作品，保留完整图':a.chart?'原页按原样保留':hero>=0?'按原稿中主图和辅图的占比区分主次':n===1?(wide?'沿用原稿横幅，保留画面四边':'保留原稿主图的完整轮廓'):n?'按原稿从左到右展示，保持图文对应':undefined;
  const decision=({sourceChart:'保留原生图表、标题与样本限制',feature:'完整主画面占左侧，配图与文字纵向对齐',spread:'按原图宽高分配并排空间',panorama:'横幅优先，缩短旁边的文字',portrait:'完整展示竖稿，留一栏给主张',roster:'同类要点按次序并列',voice:'让主句先被看到，补充说明降低一级',moment:'场景和短句相邻'})[layout];
  if(a.chart){
    title=p.title;body=parts.slice(0,2);
    why='保留源文件的数据页与原有标注，不重组口径';
  }
  return {row:{...row,title,points:body,layout,hero,cues:unique([p.title,...p.points])},why:why || (body.length<parts.length?'留下一句主张，完整说明移至备注':'保留有独立含义的原句'),proof,decision};
}
