import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decisionInputs, validateInsight} from './decision-insight.mjs';
const receipt=i=>({threadId:'reader'+i,inputPacketHash:String(i).padStart(64,'0'),model:'test'});
function review(){
 let i=0;
 return async()=>({...receipt(++i),parsedOutput:{study:example}});
}
const project={brief:'朋友挑书送人，按一下就能听到朋友的原声。',research:{ready:true,
  findings:['market','audience','competitor','competitor'].map((subject,i)=>({
    subject,source:'样本'+i,url:'https://test'+i+'.invalid/page',
    evidence:['联合推出两枚拼合可成心形的书签','现场允许来访读者抽取别人的书签','木制书签可以作为小礼物','放大镜书签直接卡在书页'][i],
    implication:'资料记录',conclusion:'样本做法'+i}))}};
const example={probe:'先观察送书人有没有自己夹一张手写卡片，若无人使用就放弃替代假设。',tradeoff:'和造型小礼物比，优先演示书里怎样发声，暂时舍掉图案展示。',limit:'书屋活动没有记录购买。',market:{line:'书签也能当作送人的小礼物。',refs:[1]},
  competition:{line:'木制款以小礼物出现，放大镜款解决看小字的问题。',refs:[3,4]},
  audience:{line:'活动允许来访读者抽取别人的书签。',refs:[2]},
  choice:'想让朋友知道为什么选这页，又怕在新书上写字。',alternative:'另塞张卡片。',
  rival:'也可能只需要快速标出一页。',proof:'按一下就能听到朋友的原声',move:'朋友翻到小船时，听见选页人的声音。',
  test:'如果两组都只标页码，先放弃留声比题字合适的判断。'};
test('提炼能回到本案的市场、用户及不同竞品原件，产品证据须来自简报',()=>{
  assert.equal(validateInsight(example,project).choice,example.choice);
  for(const bad of [{proof:'录音时长不限'},{competition:{...example.competition,refs:[3]}},
    {audience:{...example.audience,refs:[3]}},{market:{...example.market,refs:[0]}}])
    assert.throws(()=>validateInsight({...example,...bad},project));
  const next=structuredClone(project);next.research.findings[3].visualOnly=true;
  assert.throws(()=>validateInsight(example,next));
  assert.equal(decisionInputs(next).competitor.length,1);
});

import {studyDecision, readDecision, assessDecision, strategyDecision} from './decision-insight.mjs';
test('提炼、反证与竞争取舍分三次，用同一批证据，最终稿须能回到原样本，证据不足不凑对照',async()=>{
  const used=[];
  const call=async(prompt,_files,_schema,task)=>{
    used.push(JSON.parse(task.context));
    return {...receipt(used.length),parsedOutput:{study:example}};
  };
  const result=await studyDecision({project,call});
  assert.equal(used.length,3);
  assert.equal(used[0].draft,undefined);
  assert.deepEqual(used[1].draft,example);
  assert.deepEqual(used[2].draft,example);
  assert.equal(used[2].groups.competitor.length,2);
  assert.throws(()=>readDecision({...result,study:{...example,limit:''}},project));
  assert.throws(()=>readDecision({...result,study:{...example,probe:example.test}},project));
  assert.equal(readDecision(result,project).choice,example.choice);
  const altered=structuredClone(project);
  altered.research.findings[0].evidence='另一个版本';
  assert.throws(()=>readDecision(result,altered));
  altered.research.findings.splice(2);
  assert.equal(await studyDecision({project:altered,call}),undefined);
  assert.equal(used.length,3);
});
test('单一样本不能冒充行业共性，凭空多出的数字、同义借口和无依据的效果不进入策略',()=>{
  const diluted=structuredClone(project);
  diluted.research.findings[3].url=diluted.research.findings[2].url+'?utm_source=a';
  assert.equal(decisionInputs(diluted).competitor.length,1);
  for(const patch of [{rival:example.choice},{competition:{line:'行业普遍采用木质，销量提升53%。',refs:[3]}},{market:{...example.market,line:'86%的人改用书签'}}])
    assert.throws(()=>validateInsight({...example,...patch},diluted));
});

test('行业观察不能混入本案创意，顾客假说不能退回空泛购买问句或杜撰优势',()=>{
  for(const bad of [{choice:'用户会购买一枚录音书签吗？'},
     {market:{line:'陈列有多种产品。建议本案画面突出情绪。',refs:[1]}},
     {choice:'听过的顾客中有78%的人转而购买。'}])
    assert.throws(()=>validateInsight({...example,...bad},project));
});

import {editResearchDigest} from './research-digest.mjs';
test('研究摘要继续一条一证，额外的综合判断可回查多份来源',async()=>{
 const p=structuredClone(project),found=p.research.findings;
 const rows=found.map((f,findingIndex)=>{f.chapter={market:'行业与市场',audience:'人群与接触情境',competitor:'竞争与同类传播'}[f.subject];
   return {chapter:f.chapter,title:f.conclusion,detail:f.evidence,findingIndex}});
 let run=0;
 const call=async()=>({parsedOutput:run++?{study:example}:{digest:rows,strategyAdvice:[{recommendation:'试一试',findingIndices:[1]}]},...receipt(run)});
 const out=await editResearchDigest(call,found,p);
 assert.equal(out.researchDigest.length,4);
 assert.equal(readDecision(out.decisionStudy,p).alternative,example.alternative);
 assert.equal(run,4);
});

import {makeStrategyOnePager} from './strategy-one-pager.mjs';
test('把顾客假设、相反解释和验证办法交给策略，不能在一页纸里变成既成结论',async()=>{
 const p=structuredClone(project);p.mode='auto';
 p.research.decisionStudy=await studyDecision({project:p,call:review()});
 const inputs=[];
 const call=async (_prompt,_images,_schema,task)=>{
   inputs.push(JSON.parse(task.context));
   return {parsedOutput:{outcome:{
     coreStrategy:'让翻到书页的朋友听见原声',insight:'想把话留在一页。',brandRole:'把话留在书里',proposition:'可以录音的书签',
     actions:['先翻页','再按键','听声音'],touchpoints:[{kind:'kv',name:'灯箱',action:'放大书页'}],
     metrics:['试用','购买','回听'].map(name=>({name,method:'观察并计数'})),
     constraints:'不加功效',opportunity:{text:'同类也能送礼',findingNumbers:[3]},
     decision:{text:'也可以带张卡片',findingNumbers:[2]},priority:{text:'呈现一页',findingNumbers:[1]},
     intersection:'听见一页'
   }}};
 };
 const result=await makeStrategyOnePager({call,project:p,inputs:{texts:[],images:[]},carrier:'kv',rules:[]});
 assert.equal(inputs[0].consumerDecision.rival,example.rival);
 assert(result.body.includes(example.choice)&&result.body.includes(example.test));
 assert(result.body.includes('待验证'));
 assert(result.body.includes(example.probe));
 assert.equal(inputs.length,1);
});

test('定稿绑定三次提炼的回执及影响判断的反馈，后续排版意见不改变研究', async()=>{
  const p=structuredClone(project);
  p.feedback=[{stage:'research',text:'看清谁在买'}];
  const record=await studyDecision({project:p,call:review()});
  assert.throws(()=>readDecision({...record,checks:record.checks.slice(1)},p));
  assert.throws(()=>readDecision({...record,checks:[null,null,record.checks[2]]},p));
  assert.throws(()=>readDecision({...record,checks:Array(3).fill(record.checks[2])},p));
  assert.throws(()=>readDecision({...record,study:{...example,choice:'这句没有做过反证。'}},p));
  p.feedback.push({stage:'layout',text:'字号大些'});
  assert.equal(readDecision(record,p).choice,example.choice);
  p.feedback.push({stage:'strategy',text:'把代购也考虑进来'});
  assert.throws(()=>readDecision(record,p));
});

test('原文与样本范围要传入且不能互换，不用推论证实数字，附件占位文字不强行摘句',async()=>{
 const p=structuredClone(project);
 Object.assign(p.research.findings[0],{sampleScope:'杭州店',passage:'共计6家门店',conclusion:'预计增长75%'});
 const result=await studyDecision({project:p,call:review()});
 assert.equal(decisionInputs(p).market[0].sampleScope,'杭州店');
 assert.equal(decisionInputs(p).market[0].passage,'共计6家门店');
 assert.throws(()=>validateInsight({...example,market:{line:'增长75%',refs:[1]}},p));
 p.research.findings[0].sampleScope='浙江省';
 assert.throws(()=>readDecision(result,p));
 assert.equal(await studyDecision({project:{...p,brief:'看附件'},call:review()}),undefined);
});

test('同一品牌的不同商品不能充当两家竞品，旧版意见不污染当前判断',async()=>{
  const p=structuredClone(project);
  p.research.findings[2].source='同品牌《第一款》';
  p.research.findings[3].source='同品牌《第二款》';
  assert.equal(decisionInputs(p).competitor.length,1);
  p.research=structuredClone(project.research);
  p.feedback=[{stage:'research',text:'失效意见',version:1}];p.stageVersions={research:2};
  const record=await studyDecision({project:p,call:review()});
  p.feedback=[];
  assert.equal(readDecision(record,p).choice,example.choice);
});

test('竞品原始标题中的完整型号可点名，不能借用型号数字编造性能',()=>{
 const p=structuredClone(project);
 p.research.findings[2].source='样本A《放大书签 JK86》';
 const read=line=>validateInsight({...example,competition:{line,refs:[3,4]}},p);
 assert.doesNotThrow(()=>read('JK86 以造型区分，另一款演示夹页。'));
 assert.throws(()=>read('放大86倍。'));
 assert.throws(()=>read('JK86 提升86%。'));
 assert.throws(()=>read('JK85 和另一款书签。'));
});

test('完整提案把商业机会与可推翻的主张一起交接，简报原句、对照和表达均可核验',async()=>{
 const p={...structuredClone(project),fullProposal:true};
 const opportunity={marketDecision:'从已有的礼物中找增量。',competitionDecision:'别和放大镜比阅读体验。',audienceDecision:'请送书人留下选页的原声。',goal:'朋友挑书送人',inference:'书签容易放进书里，造型让它像份礼物，夹在某页的理由仍要另写。',change:'争取想解释为什么送这本书的人，把那句话留在选中的页里。',proposition:'把送书那句话，夹在这一页。',signature:'翻到夹着书签的那一页，按下去响起好友的声音。',swap:'普通书签也能标页，换上去却听不到选页人的那句话。',measure:'以收到书并主动按下书签的人数除以收书总人数。'};
 let n=0;
 const generate=async(_,images,schema,task)=>{
   const parsedOutput={study:{...example,...(++n===3?{opportunity}:{})}};
   task.validateResponse?.(parsedOutput); return {...receipt(n),parsedOutput};
 };
 const current=await studyDecision({project:p,call:generate});
 assert.equal(current.version,2);
 assert.deepEqual(readDecision(current,p).opportunity,opportunity);
 const auto=structuredClone(p);auto.mode='auto';
 auto.research.findings[2].scopeCheck={fit:'direct'};
 auto.research.findings[3].scopeCheck={fit:'alternative'};
 const challenge={ref:3,objection:'卡片也能说明挑书的理由。',parity:'木制书签本身也是礼物。',lost:'喜欢刻字会更愿意买木制款。',equal:'遮起标志仍能辨认声音。'};
 const decision={level:'trial',proof:'按一下就能听到朋友的原声',reason:'想先听的人可以试一段录音。',purchase:'若在同价比较中更看重原声才可能选择它。',productTest:'同一人遮牌比较，若都能播放就放弃这项优势。',equalBet:'同样好用时能试听自己想说的话也许更有用。',withdraw:'不宣称播放能力独有。',creative:'把想说的话留在选中的页码上。',gap:'还需要实地确认对手怎么使用。',experiment:'另行授权后同价、同等机会随机对照，改变试听的录音。',metric:'购买人数除以全部入组人数，保留放弃。',stop:'若两组购买比例相同，放弃这个理由。'};
 n=0;
 const v3=await assessDecision({project:auto,call:async(...args)=>{
   if(n<3)return generate(...args);
   const value=++n===4?challenge:decision;
   args[3].validateResponse(value);
   return {...receipt(n),parsedOutput:value};
 }});
 assert.equal(v3.version,3);
 assert.equal(n,5);
 assert.deepEqual(readDecision(v3,auto).brand,{challenge,decision});
 const replay={...auto,research:{...auto.research,decisionStudy:v3}};
 for(const override of [{mode:'assist'},{fullProposal:false}]){
  assert.equal(await strategyDecision({project:{...replay,...override}}),v3);
 }
 const category={enough:'只想说明来意时一张纸条就够了。',effort:'想等读到这一页再听，当晚还得在聊天记录里查找。',switch:'读到时按书签，就不用再找录音。',undo:'若本来只想看一眼祝福就直接写卡片。',front:'一张卡够留字，想在读到这里时听到原声，按书签省得另找录音。',proof:example.proof};
 const idea={tension:'想陪着朋友翻开这一页，又不能总在身边。',anchor:example.proof,creative:'把书签变成朋友说话前的一次停顿。',experience:'在翻到被标的一页时按书签，接着读下一句。',service:'建议书店提供试录，并在试听后当面清除。',resources:'另需获得许可并安排专人。'};
 const edit={role:'先试着在翻到这一页时听到朋友的声音。',risk:'读者可能不知道何时按下。',scene:'句子停在了红点这里。',ritual:'试着用声音接下一句。',benefit:'朋友的声音正好接上来。',servicePlan:'若获许可，店员可协助试录。'};
 const verdict={verdict:'open',audit:'翻页时未必能接上录音。',practice:'只在书签处听听是否能对上。',gain:'先判断是不是合适的停顿。',delta:'普通演示也能听到原声，无法判断偏好。',copy:'同类照做后，试听没有差异。',control:decision.experiment,metric:decision.metric,stop:decision.stop,serviceTest:'获批后单独对比试听等候和成功率。'};
 const offer={front:category.front,invite:'按一下，听朋友的声音。',scene:edit.scene,action:'拿起书签试着播放。',limit:'能听到不代表会付款。',control:verdict.control,metric:verdict.metric,stop:verdict.stop};
 const v4=await strategyDecision({project:replay,call:async()=>{
   const parsedOutput=[category,idea,edit,verdict,offer][n-5];
   return {...receipt(++n),parsedOutput};
 }});
 assert.equal(n,10);
 assert.equal(v4.version,4);
 assert.equal(v3.version,3);
 assert.deepEqual(v4.brand,v3.brand);
 assert.deepEqual(readDecision(v4,replay).design,{category,idea,edit,review:verdict,offer,role:v4.design.role});
 assert.equal(await strategyDecision({project:{...auto,research:{...auto.research,decisionStudy:v4}}}),v4);
 for(const damaged of [{...v4,version:3},{...v4,design:null},{...v4,study:{...v4.study,design:v4.design}}])
  assert.throws(()=>readDecision(damaged,replay));
 assert.throws(()=>readDecision({...v3,version:2},auto));
 assert.throws(()=>readDecision({...v3,brand:null},auto));
 assert.throws(()=>readDecision({...v3,brand:{...v3.brand,decision:{...decision,level:'tradeoff'}}},auto));
 auto.research.findings[2].scopeCheck.fit='alternative';
 assert.throws(()=>readDecision(v3,auto));
 assert.deepEqual(readDecision(current,p).opportunity,opportunity);
 for(const damage of [{goal:'让全市书店销量翻倍'},{audienceDecision:opportunity.marketDecision}, {swap:opportunity.proposition},{change:'消费者都喜欢追求品质。'}]){
   n=0;
   const saved={...opportunity}; Object.assign(opportunity,damage);
   await assert.rejects(studyDecision({project:p,call:generate}),/原句|重复|推断/);
   Object.assign(opportunity,saved);
 }
 assert.throws(()=>readDecision({...current,version:1},p));
});

test('策略首页不能只把顾客的犹豫作为问句交回，推导要连到本版三个维度',async()=>{
 const p={...structuredClone(project),fullProposal:true,mode:'auto'};
 const op={marketDecision:'书签本来也能当礼物。',competitionDecision:'舍掉造型和放大功能。',audienceDecision:'让收礼的人在书里发现声音。',goal:'朋友挑书送人',inference:'礼物可以标页，但不能替朋友说出选页原因。',change:'让原来写卡片的人考虑把原声留给收书的人。',proposition:'把声音夹在这一页。',signature:'书页翻开的地方响起好友的祝福。',swap:'拿掉声音后只能看见选页。',measure:'按下书签的收礼者人数除以收礼者总数。'};
 let i=0;
 p.research.decisionStudy=await studyDecision({project:p,call:async()=>({...receipt(++i),parsedOutput:{study:{...example,...(i===3?{opportunity:op}:{})}}})});
 let turns=0;
 const call=async()=>({parsedOutput:{outcome:{
   coreStrategy:'让收书人听见为什么送他这一页',insight:++turns===1?'为什么买书签？':'送礼时想留下心意，又怕在新书上写字。',brandRole:'替朋友留一句话',proposition:op.proposition,
   actions:['翻页','按键','听朋友的话'],touchpoints:[{kind:'kv',name:'灯箱',action:'放大书页'}],
   metrics:['试用','购买','回听'].map(name=>({name,method:'观察并计数'})),
   constraints:'功能按说明',opportunity:{text:'同类也能送礼',findingNumbers:[1,3,4]},
   decision:{text:'也可以带张卡片',findingNumbers:[2]},priority:{text:'呈现一页',findingNumbers:[1]},intersection:'听见一页'
 }}});
 const result=await makeStrategyOnePager({call,project:p,inputs:{texts:[],images:[]},carrier:'kv',rules:[]});
 assert.equal(turns,2);
 assert.ok(result.body.includes(op.change)&&result.body.includes(op.swap)&&result.body.includes(op.inference));
 assert.doesNotMatch(result.body,/为什么买书签/);
});

test('数字开头的品牌名不是实验数字，也不能用于编造倍数',()=>{
 const p=structuredClone(project);p.research.findings[2].source='3M《木制书签》';
 const read=line=>validateInsight({...example,competition:{line,refs:[3,4]}},p);
 assert.doesNotThrow(()=>read('3M 的木制款用来送礼，另一样本用来放大书页。'));
 assert.throws(()=>read('可放大3倍。'));
});

test('创意判断须保留调查或自述的身份，不能只挑一条建议充作人群证据',()=>{
 const p=structuredClone(project);
 p.research.findings.push({...p.research.findings[1],source:'读者来信',url:'https://other.invalid/letter',
   evidence:'读书日那天在内页夹了一张手写卡。',scopeCheck:{moment:'same',basis:'behavior',fit:'direct'}});
 const current=decisionInputs(p);
 assert.equal(current.audience.at(-1).basis,'behavior');
 assert.throws(()=>validateInsight(example,p),/自述|行为/);
 assert.doesNotThrow(()=>validateInsight({...example,audience:{line:'一封来信提到夹了张手写卡。',refs:[5]}},p));
});
