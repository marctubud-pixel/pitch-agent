import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewArtwork} from './brainstorm-jury.mjs';
import {createBrainstormEngine} from './brainstorm-engine.mjs';

const images=Array.from({length:10},(_,i)=>({
  id:'original-'+i,path:'/private/'+i+'.png',sha256:'digest-'+i,title:'策划标题',idea:'创作者解释',
}));
const input={brief:'简报原文',seed:'创意原点',target:'packaging',images,roundNumber:2,dir:'/private'};
const first=(files,i)=>({impressions:files.map(({id})=>({id,detail:'首读记录'+i+'，杯口像月牙'}))});
const vote=id=>({id,reason:id===null?'缺少能看清标识的证据':'月牙杯口比波纹更能体现轻盈'});
const second=files=>({
  idea:vote(files[0].id),benefit:vote(files[1].id),pitch:vote(null),
  risk:'轮廓可能误读为月亮，缩小看能否认出杯口',violations:[],
});

test('四岗独立盲读后才出示简报，同岗同序，原稿、私有编号和首读准确对应',async()=>{
  const views=[];
  let calls=0,active=false;
  const {ballots,verdict}=await reviewArtwork(input,async(context,files,lines,schema)=>{
    assert.equal(active,false);
    active=true;
    await Promise.resolve();
    active=false;
    const index=calls++,i=index%4;
    const prompt=lines.join('\n');
    assert.doesNotMatch(JSON.stringify([context.brief,lines,schema]),/original-|digest-|策划标题|创作者解释|\/private/);
    assert.deepEqual(files.map(f=>f.path).sort(),images.map(f=>f.path).sort());
    for (const file of files) {
      assert.deepEqual(Object.keys(file).sort(),['id','path','role']);
      assert.equal(file.role,'匿名作品');
    }
    const ids=files.map(f=>f.id);
    if(index<4) {
      views.push(structuredClone(files));
      assert.doesNotMatch(prompt,/简报原文|创意原点|packaging|首读记录|主推/);
      assert.deepEqual(schema.properties.impressions.items.properties.id.enum,ids);
      return first(files,i);
    }
    assert.deepEqual(files,views[i]);
    for (const source of ['简报原文','创意原点','packaging','首读记录'+i,'换一个同类品牌','改选','弃选','本轮十稿','市场罕见','可读性']) {
      assert.ok(prompt.includes(source),source);
    }
    assert.deepEqual(new Set(prompt.match(/首读记录\d/g)),new Set(['首读记录'+i]));
    for(const key of ['idea','benefit','pitch']) {
      assert.deepEqual(schema.properties[key].properties.id.enum,[...ids,null]);
    }
    const id=n=>files.find(f=>f.path===images[n].path).id;
    return {...second(files),
      idea:{id:id(i<2?1:0),reason:'比较'+id(0)+'和'+id(1)+'的弧形杯口'},
      benefit:vote(i===0?null:id(3)),pitch:vote(i===3?id(4):i===2?null:id(8)),
    };
  });
  assert.equal(calls,8);
  assert.equal(new Set(views.flat().map(f=>f.id)).size,40);
  for (let i=0;i<10;i++) assert.equal(new Set(views.map(v=>v[i].path)).size,4);
  assert.deepEqual(ballots.map(b=>b.role),['美术设计','品牌策略','受众理解','媒介传播']);
  for (const [i,b] of ballots.entries()) {
    assert.deepEqual(b.impressions,views[i].map(f=>({
      id:images.find(image=>image.path===f.path).id,detail:'首读记录'+i+'，杯口像月牙',
    })));
    assert.equal(b.idea.reason,'比较作品 11和作品 12的弧形杯口');
    assert.equal(b.idea.id,images[i<2?1:0].id);
  }
  assert.deepEqual(verdict,{
    idea:{ids:['original-0','original-1'],votes:2},
    benefit:{ids:['original-3'],votes:3},pitch:{ids:['original-8'],votes:2},
  });
});

function run(change,options=input) {
  let index=0;
  return reviewArtwork(options,async(_,files)=>{
    const i=index++;
    const row=i<4?first(files,i):second(files);
    change(row,files,i);
    return row;
  });
}

test('按模型原文校验字数，替换为作品编号后完整保留恰好达到上限的说明',async()=>{
  const {ballots}=await run((row,files,i)=>{
    const {id}=files.find(file=>file.path===images[0].path);
    const full=limit=>id+'甲'.repeat(limit-id.length);
    if(i<4) {
      row.impressions.find(item=>item.id===id).detail=full(240);
      return;
    }
    row.violations=[{id,detail:full(240)}];
    row.risk=full(400);
    row.idea.reason=full(900);
  });
  for(const ballot of ballots) {
    assert.equal(ballot.impressions.find(item=>item.id===images[0].id).detail,'作品 11'+'甲'.repeat(236));
    assert.equal(ballot.violations[0].detail,'作品 11'+'甲'.repeat(236));
    assert.equal(ballot.risk,'作品 11'+'甲'.repeat(396));
    assert.equal(ballot.idea.reason,'作品 11'+'甲'.repeat(896));
  }
});

test('全弃、仅一票和各得一票保持无首选',async()=>{
  const {verdict}=await run((row,files,i)=>{
    if(i<4) return;
    row.benefit=vote(i===5?files[0].id:null);
  });
  assert.deepEqual(verdict,{idea:{ids:[],votes:1},benefit:{ids:[],votes:1},pitch:{ids:[],votes:0}});
});

test('其他岗位指出主推违反硬条件时保留原票、依据与冲突，不改推另一稿',async()=>{
  for(const tied of [true,false]) {
    const {ballots,verdict}=await run((row,files,i)=>{
      if(i<4) return;
      const id=n=>files.find(f=>f.path===images[n].path).id;
      row.pitch=vote(i<(tied?6:7)?id(0):id(1));
      row.idea=vote(id(0));
      if(i===7) row.violations=[{id:id(0),detail:'未印要求的品名'}];
    });
    assert.deepEqual(verdict.pitch,{ids:[],votes:tied?2:3,blockedIds:['original-0']});
    assert.deepEqual(verdict.idea,{ids:['original-0'],votes:4});
    assert.equal(ballots[0].pitch.id,'original-0');
    assert.deepEqual(ballots[3].violations,[{id:'original-0',detail:'未印要求的品名'}]);
  }
});

test('拒绝缺图、首读缺漏、无效票、矛盾票、额外字段及空白或过长的理由',async()=>{
  const duplicate=images.slice();
  duplicate[3]=images[0];
  for(const invalid of [images.slice(1),duplicate]) {
    await assert.rejects(reviewArtwork({...input,images:invalid},()=>assert.fail()),/十张/);
  }
  const badReads=[
    row=>row.impressions.pop(),
    row=>row.impressions[3]=row.impressions[2],
    row=>row.impressions[2].id='original-0',
    row=>row.impressions[1].detail=' ',
    row=>row.impressions[1].detail='字'.repeat(241),
    row=>row.pitch=vote(null),
  ];
  const badVotes=[
    row=>row.pitch.id='伪造',
    row=>row.idea.id='original-0',
    row=>row.benefit.id=42,
    row=>row.benefit.reason=' \u200b',
    row=>row.pitch.reason='',
    row=>row.idea.reason='字'.repeat(901),
    row=>row.risk='字'.repeat(401),
    row=>row.violations=[{id:'伪造',detail:'缺项'}],
    row=>row.violations=[{id:row.idea.id,detail:'缺项'},{id:row.idea.id,detail:'另一项'}],
    row=>{row.pitch=vote(row.idea.id);row.violations=[{id:row.idea.id,detail:'缺项'}]},
    row=>row.role='自定',
    row=>delete row.idea,
  ];
  for(const [i,changes] of [[2,badReads],[6,badVotes]]) {
    for(const mutate of changes) {
      let last=-1;
      await assert.rejects(run((row,files,index)=>{
        last=index;
        if(i===index) mutate(row);
      }),/评审/);
      assert.equal(last,i);
    }
  }
});

test('取消阻断后续调用并丢弃末次迟到结果，失败不重试或补票',async()=>{
  for(const n of [0,3,8]) {
    const controller=new AbortController();
    if(!n) controller.abort();
    let calls=0;
    await assert.rejects(run(()=>{
      if(++calls===n) controller.abort();
    },{...input,signal:controller.signal}),{name:'AbortError'});
    assert.equal(calls,n);
  }
  let calls=0;
  await assert.rejects(run(()=>{if(++calls===6) throw Error('服务中断')}),/服务中断/);
  assert.equal(calls,6);
});

test('实际请求只列匿名附件，完整长简报仅在第二次阅读时出现',async()=>{
  const brief='开头限定'+'甲'.repeat(70000)+'中间限定'+'乙'.repeat(70000)+'末尾限定';
  let calls=0;
  const engine=createBrainstormEngine({execute:async({files,prompt,outputSchema})=>{
    const blind=calls++<4;
    assert.equal(Boolean(outputSchema.properties.impressions),blind);
    assert.doesNotMatch(prompt,/original-|digest-|策划标题|创作者解释|\/private|历史选择|策划建议/);
    assert.equal(prompt.includes(brief),!blind);
    if(blind) assert.doesNotMatch(prompt,/开头限定|中间限定|末尾限定|创意原点/);
    assert.deepEqual(JSON.parse(prompt.split('本次附件清单 ').at(-1)),
      files.map(({id},i)=>({image:i+1,role:'匿名作品',id})));
    return blind?first(files,calls):second(files);
  }});
  await engine.review({...input,brief,history:'历史选择',recommendation:'策划建议'});
  assert.equal(calls,8);
});

const trial={...input,reviewVersion:'2.4'};
function propose(choices) {
  return run((row,files,i)=>{
    if(i<4)return;
    const code=n=>n===null?null:files.find(f=>f.path===images[n].path).id;
    const [memory,demo,conflict]=choices[i-4];
    row.proposal={memory:code(memory),demo:code(demo),reason:(code(memory)||'空')+'负责记忆，'+(code(demo)||'空')+'解释动作'};
    if(conflict!==undefined)row.violations=[{id:code(conflict),detail:'缺品名'}];
  },trial);
}
test('V2.4 分开记忆与演示，整套计票，不用单稿主推覆盖组合',async()=>{
  const review=await propose([[2,1],[2,1],[3,2],[null,null]]);
  assert.deepEqual(review.proposal,{options:[{memory:'original-2',demo:'original-1'}],votes:2});
  assert.equal(review.ballots[0].proposal.reason,'作品 13负责记忆，作品 12解释动作');
  assert.deepEqual(review.verdict.pitch,{ids:[],votes:0});
});


test('硬冲突阻断组合，平票不拆散，单张兼任和弃选均可',async()=>{
  const single={memory:images[0].id,demo:images[0].id};
  const pair={memory:images[2].id,demo:images[1].id};
  const base=[[2,1],[2,1],[0,0]];
  assert.deepEqual((await propose([...base,[0,0]])).proposal,{options:[pair,single],votes:2});
  assert.deepEqual((await propose([...base,[0,0,1]])).proposal,{options:[],votes:2,blockedIds:[images[1].id]});
  await assert.rejects(propose([...base,[0,null,0]]),/无效/);
  assert.deepEqual((await propose([[1,null],[null,1],[null,null],[1,1]])).proposal,{options:[],votes:1});
  assert.deepEqual((await propose([[null,null],[null,null],[null,null],[null,null]])).proposal,{options:[],votes:0});
});
test('协议按版本隔离，首轮读图不携带评判标准，拒绝未知版本与缺失、越界组合',async()=>{
  await assert.rejects(reviewArtwork({...trial,reviewVersion:'new'},()=>assert.fail()),/版本/);
  for(const version of ['2.3','2.4']) {
    let n=0;
    const result=await reviewArtwork({...trial,reviewVersion:version},async(_,files,lines,schema)=>{
      const i=n++,withSet=version==='2.4'&&i>=4;
      assert.equal(lines.join('').includes('proposal.memory'),withSet);
      assert.equal(!!schema.properties.proposal,withSet);
      if(i<4)return first(files,i);
      const row=second(files);
      if(withSet)row.proposal={memory:null,demo:null,reason:'无第二个问题'};
      return row;
    });
    assert.equal(n,8);
    assert.equal('potential' in result,false);
    assert.equal('proposal' in result,version==='2.4');
  }
  for(const proposal of [undefined,{memory:null,demo:'foreign',reason:'不属于本轮'},{memory:null,demo:null,reason:'字'.repeat(601)}])
    await assert.rejects(run((row,_,i)=>{if(i>=4&&proposal)row.proposal=proposal},trial),/无效/);
});

// Fixtures name the originals by index. Each reviewer only sees their own codes.
function direction(code,{lead=null,keep=[],revise=[],demo=[]}={}) {
  return {
    lead:lead===null?null:code(lead),reason:'方向意见，比较'+code(0)+'与'+code(1),
    works:images.map((_,n)=>({
      id:code(n),detail:code(n)+'的杯口需收窄',
      action:keep.includes(n)?'keep':revise.includes(n)?'revise':demo.includes(n)?'demo':'drop',
    })),
  };
}

async function explore(choices=[],change=()=>{},signal) {
  let index=0;
  const result=await reviewArtwork({...input,reviewVersion:'2.5',signal},async(_,files,lines,schema)=>{
    const call=index++,i=call%4;
    const code=n=>files.find(f=>f.path===images[n].path).id;
    const row=call<4?first(files,i):call<8?direction(code,choices[i]):{
      ...second(files),pitch:vote(code(1)),proposal:{memory:code(1),demo:code(3),reason:'原稿意见，互补'},
    };
    change(row,call,code,files,lines,schema);
    return row;
  });
  assert.equal(index,12);
  return result;
}

test('V2.5 四岗先盲读，再分别投方向票和原稿票，匿名顺序不变，判断互不可见',async()=>{
  const views=[];
  const choices=Array(4).fill({lead:0,revise:[0],keep:[2],demo:[3]});
  const result=await explore(choices,(_,call,code,files,lines,schema)=>{
    const prompt=lines.join('\n'),i=call%4,fields=schema.properties;
    assert.doesNotMatch(JSON.stringify([lines,schema]),/original-|digest-|策划标题|创作者解释|\/private|方向意见|原稿意见/);
    if(call<4) {
      views.push(structuredClone(files));
      assert.deepEqual(Object.keys(fields),['impressions']);
      assert.doesNotMatch(prompt,/简报原文|创意原点|首读记录|revise|proposal/);
      return;
    }
    assert.deepEqual(files,views[i]);
    assert.deepEqual(new Set(prompt.match(/首读记录\d/g)),new Set(['首读记录'+i]));
    for(const source of [input.brief,input.seed,input.target])assert.ok(prompt.includes(source));
    if(call<8) {
      const ids=files.map(f=>f.id);
      assert.deepEqual(Object.keys(fields).sort(),['lead','reason','works']);
      assert.deepEqual(fields.lead.enum,[...ids,null]);
      assert.deepEqual([fields.works.minItems,fields.works.maxItems],[10,10]);
      assert.deepEqual(fields.works.items.properties.id.enum,ids);
      assert.deepEqual(fields.works.items.properties.action.enum.slice().sort(),['demo','drop','keep','revise']);
    } else {
      assert.deepEqual(Object.keys(fields).sort(),['benefit','idea','pitch','proposal','risk','violations']);
    }
  });
  assert.equal(new Set(views.flat().map(f=>f.id)).size,40);
  const {potential,verdict,proposal}=result;
  assert.deepEqual(potential.ballots.map(b=>b.role),['美术设计','品牌策略','受众理解','媒介传播']);
  for(const ballot of potential.ballots) {
    assert.equal(ballot.lead,'original-0');
    assert.equal(ballot.reason,'方向意见，比较作品 11与作品 12');
    assert.deepEqual(ballot.works.map(w=>w.id).sort(),images.map(f=>f.id));
    assert.deepEqual(ballot.works.find(w=>w.id==='original-0'),{id:'original-0',action:'revise',detail:'作品 11的杯口需收窄'});
  }
  assert.deepEqual(potential.verdict,{ids:['original-0'],votes:4});
  assert.deepEqual(potential.shortlist,[{id:'original-0',votes:4},{id:'original-2',votes:4}]);
  assert.deepEqual(potential.blockedIds,[]);
  assert.deepEqual(verdict.pitch,{ids:['original-1'],votes:4});
  assert.deepEqual(proposal,{options:[{memory:'original-1',demo:'original-3'}],votes:4});
});

test('V2.5 所有硬伤去重保留，允许讨论可修的构思，争议原稿不能主推或进入组合',async()=>{
  const choices=Array(4).fill({lead:1,revise:[1]});
  const {potential,verdict,proposal}=await explore(choices,(row,call,code)=>{
    if(call===10)row.violations=[{id:code(7),detail:'未印净重'}];
    if(call!==11)return;
    row.violations=[{id:code(1),detail:'漏品名'},{id:code(7),detail:'缺净重'}];
    row.pitch=vote(code(8));
    row.proposal={memory:code(8),demo:null,reason:'改用另一稿'};
  });
  assert.deepEqual(potential.blockedIds.slice().sort(),['original-1','original-7']);
  assert.deepEqual(potential.verdict,{ids:['original-1'],votes:4});
  assert.deepEqual(potential.shortlist,[{id:'original-1',votes:4}]);
  assert.deepEqual(verdict.pitch,{ids:[],votes:3,blockedIds:['original-1']});
  assert.deepEqual(proposal,{options:[],votes:3,blockedIds:['original-1']});
});

test('V2.5 合计保留与修改票，优先列出共识首选，再按支持数入围，末位同票不拆组',async()=>{
  const ranked=await explore([
    {lead:8,keep:[8,6,1]},{lead:8,revise:[8],keep:[6,1]},
    {keep:[6],revise:[1,7]},{keep:[6]},
  ]);
  assert.deepEqual(ranked.potential.verdict,{ids:['original-8'],votes:2});
  assert.deepEqual(ranked.potential.shortlist,[
    {id:'original-8',votes:2},{id:'original-6',votes:4},{id:'original-1',votes:3},
  ]);
  const tied=await explore([2,2,5,5].map(lead=>({lead,keep:[lead,8,0]})));
  assert.deepEqual(tied.potential.verdict,{ids:['original-2','original-5'],votes:2});
  assert.deepEqual(tied.potential.shortlist,[{id:'original-2',votes:2},{id:'original-5',votes:2}]);
});

test('V2.5 允许全弃或只选演示稿，首选分散时保留独立入围结果',async()=>{
  for(const choices of [[],Array(4).fill({demo:[1]})]) {
    const {potential}=await explore(choices);
    assert.deepEqual(potential.verdict,{ids:[],votes:0});
    assert.deepEqual(potential.shortlist,[]);
  }
  const {potential}=await explore([0,1,2,3].map(lead=>({lead,keep:[lead],revise:[6]})));
  assert.deepEqual(potential.verdict,{ids:[],votes:1});
  assert.deepEqual(potential.shortlist,[{id:'original-6',votes:4}]);
});

test('V2.5 拒绝不完整、越权或自相矛盾的方向票，无效即停，不代填原稿票',async()=>{
  const choices=Array(4).fill({lead:1,keep:[1,2],revise:[3],demo:[4]});
  const invalid=[
    row=>row.works.pop(),
    row=>row.works[0]=row.works[1],
    row=>row.works[0].id='original-0',
    row=>row.works[0].action='accept',
    row=>row.works[0].action='revise',
    row=>row.works[0].detail=' \u200b',
    row=>row.works[0].detail='字'.repeat(181),
    row=>row.works[0].score=9,
    row=>delete row.lead,
    row=>row.lead='original-1',
    row=>row.lead=row.works[0].id,
    row=>row.lead=row.works[4].id,
    row=>row.reason='',
    row=>row.reason='字'.repeat(481),
    row=>row.pitch=vote(null),
  ];
  for(const mutate of invalid) {
    let last=-1;
    await assert.rejects(explore(choices,(row,call)=>{
      last=call;
      if(call===6)mutate(row);
    }),/无效/);
    assert.equal(last,6);
  }
  await assert.rejects(explore(choices,(row,call)=>{if(call===8)delete row.proposal}),/无效/);
});

test('V2.5 在方向判断或末次原稿复核中取消时，丢弃迟到结果',async()=>{
  for(const stop of [4,7,11]) {
    const controller=new AbortController();
    let last=-1;
    await assert.rejects(explore([],(_,call)=>{
      last=call;
      if(call===stop)controller.abort();
    },controller.signal),{name:'AbortError'});
    assert.equal(last,stop);
  }
});
