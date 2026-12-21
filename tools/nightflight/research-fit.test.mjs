import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicFieldwork} from './route-research.mjs';

const customer='给衣物去掉浮毛。';
const evidence=['企业公布另一种清洁剂的全线生产数量','建议外出前用刷子清理大衣','这款衣物刷采用可换刷头','店内同时提供衣物刷和可换纸滚筒'];
const finding=(index,subject)=>({subject,url:'https://press'+index+'.org/post',year:'',source:'资料'+index,evidence:evidence[index],conclusion:evidence[index],chapter:{market:'行业与市场',audience:'人群与接触情境',competitor:'竞争与同类传播'}[subject],implication:'与原做法比较',boundary:'一条资料',verification:{kind:'direct'}});
async function research(replace,mismatch=false){
 const previous=[finding(0,'market'),finding(1,'audience'),finding(2,'competitor')];
 let calls=0;
 const call=async(_,images,schema,task)=>{
  let out;
  if(schema.properties.category)out={category:'粘毛器',broad:'除毛工具',audience:'衣物清理',facts:[customer]};
  else if(schema.properties.verdicts){
   out={verdicts:JSON.parse(task.context).samples.map(({ref,evidence})=>({ref,fit:evidence.includes('清洁剂')?'exclude':'direct',moment:mismatch&&evidence.includes('店内')?'other':'same',basis:evidence.includes('店内')?'comparison':evidence.includes('刷头')?'offer':'advice',reason:'核对使用任务'}))};
  }else{
   assert.ok(!task.context.includes(customer));
   out={rows:replace&&_.includes('市场限定')?[finding(3,'market')]:[]};
  }
  task.validateResponse?.(out);
  return {parsedOutput:out,threadId:'read'+(++calls),inputPacketHash:String(calls).padStart(64,'0')};
 };
 return publicFieldwork({call,project:{brief:customer,previousResearch:{findings:previous}},dir:'.',onEvent:()=>{},signal:new AbortController().signal,capture:async()=>({record:{httpStatus:200,extraction:{text:evidence[3],textHash:'raw'}},recordHash:'verified'})});
}
test('同属清洁行业的其他产品产量不能补市场缺口，原件仅供回查',async()=>{
 const {research:r,body}=await research(false);
 assert.equal(r.ready,false);
 assert.equal(r.findings.filter(x=>x.subject==='market').length,0);
 assert.doesNotMatch(body,/清洁剂/);
 assert.ok(r.searchScope.pages.some(p=>p.url.includes('press0')&&p.reason));
});
test('旧样本筛掉后只补缺项，资料与可传给策略的编号一致',async()=>{
 const {research:r,body}=await research(true);
 assert.ok(r.ready && r.digestPending);
 assert.match(body,/店内同时提供/);
 assert.doesNotMatch(body,/清洁剂/);
 assert.deepEqual(r.findings.map(x=>x.evidence),[evidence[3],evidence[1],evidence[2],customer]);
 for (const row of r.sections)assert.equal(r.findings[row.evidenceIndices[0]].conclusion,row.conclusion);
});

test('同一工具出现在另一项任务中，即使初判直接相关也不能支撑本次选择',async()=>{
 const {research:r}=await research(true,true);
 assert.equal(r.ready,false);
 assert.ok(!r.findings.some(x=>x.subject==='market'));
 assert.equal(r.findings.find(x=>x.subject==='audience').scopeCheck.basis,'advice');
});

test('核实后只把适用范围交给研究页与策略，不把单条原始拍法当成本品卖点',async()=>{
 const {research:r,body}=await research(true);
 const i=r.findings.findIndex(f=>f.subject==='competitor');
 assert.equal(r.findings[i].implication,r.findings[i].scopeCheck.reason);
 assert.equal(r.sections.find(s=>s.evidenceIndices[0]===i).explanation,r.findings[i].scopeCheck.reason);
 assert.doesNotMatch(body,/与原做法比较/);
});

test('两个邻近品类不能提前结束直接品牌取证，保留不同来源的正面对手',async()=>{
 const rivals=[0,1].map((i)=>({...finding(2,'competitor'),source:'邻近'+i,url:'https://brush'+i+'.org/',evidence:'邻近品类的旧工具可以刷掉衣物浮毛'+i}));
 const brands=[0,1].map(i=>({...finding(2,'competitor'),source:'同品'+i,url:'https://roll'+i+'.org/',evidence:'同品类粘纸滚筒可以沿衣料滚动粘毛'+i}));
 let count=0;
 const {research:r}=await publicFieldwork({project:{brief:customer,previousResearch:{findings:[finding(3,'market'),finding(1,'audience'),...rivals]}},dir:'.',onEvent:()=>{},signal:new AbortController().signal,
   capture:async({})=>({record:{httpStatus:200,extraction:{text:brands.map(b=>b.evidence).join(' '),textHash:'stored'}},recordHash:'ok'}),
   call:async(prompt,_i,schema,t)=>{
    let parsedOutput;
    if(schema.properties.category)parsedOutput={category:'粘毛滚筒',broad:'清洁工具',audience:'上班族',facts:[customer]};
    else if(schema.properties.verdicts)parsedOutput={verdicts:JSON.parse(t.context).samples.map(({ref,evidence:e})=>({ref,fit:e.includes('邻近')?'alternative':'direct',moment:e.includes('同品类')?'general':'same',basis:e.includes('店内')?'comparison':e.includes('建议')?'behavior':'offer',reason:'使用步骤可比'}))};
    else parsedOutput={rows:prompt.includes('同品类品牌')?(count++,brands):[]};
    return {parsedOutput,inputPacketHash:'0'.repeat(64)};
   }});
 assert.equal(count,1);
 assert.deepEqual(r.findings.filter(f=>f.subject==='competitor').slice(0,2).map(f=>f.source),['同品0','同品1']);
});
