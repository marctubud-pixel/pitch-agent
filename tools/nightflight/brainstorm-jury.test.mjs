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
