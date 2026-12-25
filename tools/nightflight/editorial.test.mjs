import test from 'node:test';
import assert from 'node:assert/strict';
import {bindApprovedCopy,editForStage,editionKey,speakerNotes} from './editorial.mjs';
import {applyManuscriptEdits} from './layout-pages.mjs';
import {studyIndices} from './direction-studies.mjs';
import {planArtDirection} from './page-direction.mjs';

const page=(role,points,extra={})=>({title:'样例标题',label:'说明',number:1,role,figures:[],points,...extra});
const make=(...pages)=>({figures:[],pages:pages.map((p,i)=>({...p,number:i+1}))});
test('现场版保留母稿与条件，拆分后编号有来源，二次排版不重复拆页',()=>{
  const last='若要先触达老客，首选方案甲。若要拓展新客，首选方案乙。';
  const original=make(page('compare',['老客','新客',last],{figures:['a','b']}),page('close',[]));
  const before=JSON.stringify(original);
  const live=editForStage(original);
  assert.equal(JSON.stringify(original),before);
  assert.equal(editForStage(live).pages.length,3);
  assert.deepEqual(live.pages.map(p=>[p.number,p.editorial.sourceNumber,p.editorial.part]),[[1,1,1],[2,1,2],[3,2,1]]);
  assert.deepEqual(live.pages.map(p=>p.figures),[['a','b'],[],[]]);
  assert.deepEqual(live.pages[1].points,[last]);
  assert.deepEqual(studyIndices(live.pages),[0,1,2]);
});
test('编辑稿绑定正文、来源及图片版本，旧稿不能覆盖修改',()=>{
  const input=make(page('brief',['完整句子']));
  input.figures=[{id:'a',sha256:'1'}];
  const script={key:editionKey(input),parts:{1:[{title:'短标题',points:[],cues:['现场讲述']}] }};
  assert.equal(editForStage(input,script).pages[0].notes,'现场讲述');
  input.figures[0].sha256='2';
  assert.throws(()=>editForStage(input,script),/不匹配/);
  input.figures[0].sha256='1';
  input.pages[0].title='修订';
  assert.throws(()=>editForStage(input,script),/不匹配/);
});
test('备注排除内部说明并携带资料，来源去重',()=>{
  const p=page('insight',['先说这句','详细证据'],{internalNote:'内部记录',imageNote:'绘图说明',
    sources:[{source:'某调查'},{source:'某调查'}]});
  const [live]=editForStage(make(p)).pages;
  assert.deepEqual(live.points,['先说这句']);
  assert.equal(speakerNotes(live),'讲述提示\n• 先说这句\n• 详细证据\n\n\n资料来源\n某调查');
});
test('趋势表保留可比较口径，频次单列，条件与不完整数据不删',()=>{
  const note='频次 · 每周 30%：口径不同';
  const p=make(page('trend',['偏好 · 新鲜 61%：说明','偏好 · 方便 29%：说明',note]),
    page('brief',['首句','若要续费，必须事先确认']));
  const live=editForStage(p);
  const {decisions}=planArtDirection(live,new Map(),'film');
  assert.deepEqual(decisions[0].series.values,[61,29]);
  assert.deepEqual(live.pages[0].points,[note]);
  assert.deepEqual(live.pages[1].points,p.pages[1].points);
});
test('主副标照录，拆页后各段说明进入所对应的演讲备注',()=>{
  const input=make(page('direction',['主标 · 新鲜到家','副标 · 清晨采摘','细节'],{figures:['a']}),
    page('execution',['选材','运输','展示','零售','售后'].map(s=>s+'：'+s.repeat(16))));
  const live=editForStage(input);
  assert.equal(live.pages[0].title,'新鲜到家');
  assert.throws(()=>applyManuscriptEdits(live,[{page:1,from:'新鲜到家',to:'替换主标'}]),/主副标/);
  assert.deepEqual(live.pages[0].points,['清晨采摘']);
  assert.deepEqual(live.pages[2].points,['零售','售后']);
  assert.doesNotMatch(live.pages[2].notes,/运输/);
});


test('旧版文案只补同版新字段，已有字段或采用方案变化时拒绝覆盖',()=>{
  const prior={version:3,copy:[{main:'原主标',displayed:true}]};
  const current=[{main:'原主标',mechanism:'创意依据',displayed:true}];
  const enriched=bindApprovedCopy(prior,current);
  assert.deepEqual(enriched.copy,current);
  assert.equal(prior.copy[0].mechanism,undefined);
  assert.throws(()=>bindApprovedCopy(prior,[{...current[0],main:'新主标'}]),/不一致/);
  assert.throws(()=>bindApprovedCopy(enriched,[{...current[0],mechanism:'其他依据'}]),/不一致/);
  assert.throws(()=>bindApprovedCopy(prior,[{...current[0],displayed:false}]),/不一致/);
});

import {summarizeTalk} from './talk-editor.mjs';

test('异业场景按作品身份匹配，不看比较页顺序。缺少目标、存在歧义或否定时不推演',()=>{
  const apply=(strategy,alt='通勤')=>{
    const plan=make(page('strategy',[],{title:strategy}),
      page('work',[],{figures:['a']}),page('work',[],{figures:['b']}),
      page('compare',['横幅展示海岸远景。适合门店。','两条路线印在折页上。适合'+alt+'。'],{figures:['b','a']}));
    plan.figures=[{id:'a',direction:'随身地图'},{id:'b',direction:'海岸全景'}];
    return editForStage(plan);
  };
  const x=apply('吸引门店来客');
  assert.equal(x.pages.at(-1).title,'若以门店为主，先看方案 B');
  assert.equal(x.pages.at(-1).editorial.focus,'b');
  assert.deepEqual(x.pages.at(-2).points,['B　门店','A　通勤']);
  assert.equal(apply('先打动通勤人群').pages.at(-1).editorial.focus,'a');
  for(const s of ['不考虑门店','先体验后选择','兼顾门店与通勤','门店和线上同时启动'])
    assert.equal(apply(s).pages.length,4);
  assert.equal(apply('吸引门店来客','门店开业').pages.length,4);
});

test('证据页保留年份、单位和范围。区间、预测、无依据数字不做主视觉',()=>{
  const render=(sentence,proof=sentence)=>editForStage(make(page('trend',[sentence,'统计口径为国内出行，非境外游。'],
    {sources:[{conclusion:proof}]}))).pages[0];
  const line='2024年城市游客达85万人次，同比增长4.8%。';
  const good=render(line);
  assert.equal(good.title,'85万人次');
  assert.ok(good.points.join('').includes('2024年城市游客'));
  assert.ok(good.points.includes('同比增长4.8%'));
  for(const p of [render(line,line.replace('85','185')),render(line,line.replace('4.8','3.8')),render(line,'2020年城市游客达85万人次。'),render('2024年城市游客预计达85万人次。'),
      render('2024年城市游客达80至85万人次。'),render('2024年城市游客约85万人次。')])
    assert.notEqual(p.editorial.layout,'measure');
});

test('跨页对标证据与执行条件分别展示，未确认的价差保留限制，原话可回查',()=>{
  const a=page('brief',['售价比同类高约3元。','旅客需要方便携带的折页。']);
  const b=page('decision',['确认印刷纸张，方便制定交付时间。','明确印刷数量。','确认比同类高约3元的对标产品和采价口径。']);
  const input=make(a,b);
  const out=editForStage(input);
  assert.equal(out.pages.length,3);
  assert.ok(out.pages[0].points.at(-1).includes('待确认'));
  assert.equal(out.pages.at(-1).label,'待核实');
  assert.equal(out.pages[1].label,'执行条件');
  assert.equal(summarizeTalk(out).added,1);
  assert.equal(summarizeTalk(out).original,[a.title,...a.points,b.title,...b.points].join('').length);
  for(const t of [...a.points,...b.points])assert.ok(out.pages.some(p=>p.notes.includes(t)));
  assert.notEqual(editForStage(make(a)).pages[0].editorial.layout,'priceQuestion');
});

test('分区结构随原稿排列，未匹配分区不强拼，保留条件、制作说明只留在母稿',()=>{
  const raw=page('execution',['右页展示路线与换乘方式。','左页展示票价与购票方式。'],{
    title:'左页选票，右页找路',notes:'改线后重画示意图',internalNote:'送审前补全',label:'版面'});
  const first=editForStage(make(raw)).pages[0];
  assert.equal(first.editorial.layout,'sequence');
  assert.deepEqual(first.points,['票价与购票方式','路线与换乘方式']);
  assert.ok(first.editorial.reason && first.editorial.task);
  assert.doesNotMatch(speakerNotes(first),/改线后|送审前/);
  raw.points[1]='如果开通接驳，必须说明班次。';
  const second=editForStage(make(raw)).pages[0];
  assert.notEqual(second.editorial.layout,'sequence');
  assert.ok(second.points.includes(raw.points[1]));
});

import {bindSuggestion} from './creative-director.mjs';
test('现场短句需要有逐字锚点，拦截凭空数字、反义、无关主体和改后失效的候选',()=>{
  const p=page('insight',['回家路上，打开书包，找到钥匙。']);
  const proposal={stageAnchor:'回家路上，打开书包',stageSubject:'书包',stageLine:'回家，打开书包'};
  assert.equal(bindSuggestion(p,proposal).line,proposal.stageLine);
  for(const patch of [{stageSubject:'口袋'},{stageLine:'回家不用书包'},{stageLine:'书包销量第一名'},{stageLine:'打开书包送积分'},{stageAnchor:'开门看到书包'}])
    assert.equal(bindSuggestion(p,{...proposal,...patch}),undefined);
  p.points=['在公园里打开书包。'];
  assert.equal(bindSuggestion(p,proposal),undefined);
});
test('同一稿件按选项切换，命中唯一画面，改图后不沿用上一次判断',()=>{
  const p=page('insight',['走进树林，看到松鼠。'],{title:'使用场景'});
  const f=(id,s)=>({id,direction:id,observation:{visibleDetails:[s]}});
  const draft=make(p,page('work',[],{figures:['x']}),page('work',[],{figures:['y']}));
  draft.figures=[f('x','画面右侧有一辆卡车'),f('y','松鼠在左下方')];
  const run=()=>editForStage(draft,undefined,{directed:true}).pages[0];
  assert.equal(run().editorial.focus,'y');
  assert.equal(run().title,'走进树林');
  assert.ok(run().notes.includes(p.points[0]));
  assert.equal(editForStage(draft,undefined,{directed:false}).pages[0].editorial.lineage,undefined);
  draft.figures.reverse();
  assert.equal(run().editorial.focus,'y');
  draft.figures[1]=f('x','左侧有松鼠');
  assert.equal(run().editorial.focus,undefined);
  draft.figures[0]=f('y','没有看到松鼠');
  assert.equal(run().editorial.focus,'x');
});
test('待确认、人群统计、原图指定位置及批准的文字不能被创意提议改写',()=>{
  for(const [role,s] of [['insight','如果下雨，就带上雨衣。'],['audience','走到街角，看到20%的折扣。'],['strategy','走到街角，看到花店。']]){
    const raw=make(page(role,[s],{title:'核心主张'}));
    assert.equal(editForStage(raw).pages[0].title,'核心主张');
  }
  const raw=make(page('breakdown',['走进树林，看到松鼠。'],{title:'确定文字',imageSide:'右',figures:['a']}));
  raw.figures=[{id:'a'}];
  assert.equal(editForStage(raw).pages[0].title,'确定文字');
});
test('存量素材默认保留原图比例和全部已绑定图片，讲稿与原稿页可追溯',()=>{
  const raw=make(page('application',['车站入口','商场竖幅'],{archive:{areas:[.7,.1],primaryAspect:1.5},figures:['one','two']}));
  raw.figures=[{id:'one'},{id:'two'}];
  const after=editForStage(raw).pages[0];
  assert.equal(after.editorial.layout,'feature');
  assert.equal(after.editorial.hero,0);
  assert.deepEqual(after.figures,['one','two']);
  assert.ok(after.notes.includes('车站入口'));
});


test('不把图表中的独立数值当主张，逐页保留与原文件的关系',()=>{
  const source=make(page('trend',['41%','8次','受访者样本'],{title:'季度调查',archive:{chart:true,areas:[],page:1}}));
  const result=editForStage(source).pages[0];
  assert.equal(result.editorial.layout,'sourceChart');
  assert.equal(result.title,'季度调查');
  assert.equal(result.archive.page,1);
});
test('按坐标重建同排分组，避免将第一列数值误配给第三列图注',()=>{
  const labels=['了解需求','打样','交付'];
  const source=make(page('decision',[...labels,'检查图纸','保持原样','交付签收'],{title:'生产进度',archive:{rows:[labels],areas:[],primaryAspect:0}}));
  assert.deepEqual(editForStage(source).pages[0].points,labels);
});

test('栏目标题不得盖过明确口号，只有唯一的方向图可以跨页使用',()=>{
  const archive={areas:[.7],primaryAspect:.7};
  const draft=make(page('direction',['主标：走远一些，离云近些','设计要点'],{title:'方案甲 · 山路',figures:['a'],archive}),
    page('application',['车站入口：看见下一班列车的去向。'],{title:'方案甲 · 应用',archive}));
  draft.figures=[{id:'a'},{id:'b'}];
  const after=editForStage(draft);
  assert.equal(after.pages[0].title,'走远一些，离云近些');
  assert.equal(after.pages[1].editorial.focus,'a');
  draft.pages.push({...draft.pages[0],figures:['b'],number:3});
  assert.equal(editForStage(draft).pages[1].editorial.focus,undefined);
  draft.pages[0].points.push('禁用');
  assert.notEqual(editForStage(draft).pages[0].title,'走远一些，离云近些');
});
