import test from 'node:test';
import assert from 'node:assert/strict';
import {planArtDirection,composePage,comparableSeries,detailCrop} from './page-direction.mjs';

const portrait={width:800,height:1200,base:[65,60,55],top:[202,211,206],seam:.37,strip:.93};
const metrics=new Map([['a',portrait],['b',{...portrait,width:1800}],['ext',portrait],['scene',{...portrait,width:1800}]]);
const figures=['a','b'].map(name=>({name,id:name,direction:name.toUpperCase(),
  observation:{composition:'海报上半部白底文案，下部风景，底部信息条'}}));
const page=(role,ids=[],points=[])=>({role,title:'试样　·　春季上新',label:'测试',figures:ids,points});
const plan=(pages,kind='kv')=>({figures,project:{carriers:[kind]},
  derivatives:[{id:'e',name:'ext',role:'extension'},{id:'s',name:'scene',role:'mockup'}],
  pages:pages.map((p,i)=>({...p,number:i+1}))});

test('没有完整展示就不截取局部，包装始终留全貌',()=>{
  const pages=[page('cover'),page('work',['a'])];
  const kv=planArtDirection(plan(pages),metrics,'bento');
  assert.equal(kv.decisions[0].variant,'cover.detail');
  assert.equal(kv.decisions[1].variant,'work.diptych');
  assert.equal(planArtDirection(plan(pages,'packaging'),metrics,'bento').decisions[0].variant,'cover.product');
  assert.equal(planArtDirection(plan(pages.slice(0,1)),metrics,'bento').decisions[0].variant,'cover.type');
  assert.equal(planArtDirection(plan(pages),metrics,'consulting').decisions[1].variant,'work.portrait');
});
test('裁切窗口的四边留在选取的区间，最终画幅与素材等比例',()=>{
  const {stock}=planArtDirection(plan([page('work',['a'])]),metrics,'bento');
  const src=stock.get('a');
  for(const aspect of [.23,.74,1.6,3]){
    const {left,top,width,height}=detailCrop(src,aspect,.95,.67,.8);
    assert.ok(left>=0 && left+width<=1 && top>=src.band.top && top+height<=src.band.bottom+1e-9);
    assert.ok(Math.abs(width*src.width/(height*src.height)-aspect)<1e-7);
  }
});
test('跨案比选不用第一案的标签，异形图等比展示且保留次序',()=>{
  const p=plan([page('work',['b']),page('work',['a']),page('compare',['b','a'],['第一项','第二项'])]);
  const art=planArtDirection(p,metrics,'bento');
  const d=art.decisions[2];
  assert.equal(d.variant,'lineup.mixed');
  assert.equal(d.letter,'');
  composePage(p.pages[2],d,art,new Map(figures.map(f=>[f.name,{id:f.id,data:'data:image/png;base64,'}])),new Map(),2);
  assert.deepEqual(d.frames.map(f=>[f.id,f.policy]),[['b','contain'],['a','contain']]);
});
test('横稿选大图，人工指定方向优先，样机按角色选取',()=>{
  const p=plan([page('work',['b']),{...page('direction',['b']),imageSide:'右'},page('application',['s','e'])]);
  const {decisions}=planArtDirection(p,metrics,'bento');
  assert.deepEqual(decisions.map(d=>d.variant),['work.wide','concept.whole','scene.lead']);
  assert.equal(decisions[1].template,'design.halfR');
});
test('正文过长切换宽栏，缺件可追踪，原稿不改动',()=>{
  const p=plan([page('work',['missing']),page('brief',[],['长'.repeat(310)]),page('peers',[],['定性依据'])]);
  const before=structuredClone(p);
  const {decisions}=planArtDirection(p,metrics,'bento');
  assert.deepEqual(p,before);
  assert.deepEqual(decisions.map(d=>d.variant),['reflow','reflow','evidence.read']);
  assert.match(decisions[0].fallback_reason,/缺少原图/u);
  assert.match(decisions[2].fallback_reason,/无可用对照图/u);
});
test('目录按章节出现页定位，换序后仍跟随章名',()=>{
  const p=plan([page('contents',[],['乙','甲']),{...page('brief'),chapter:'甲'},{...page('strategy'),chapter:'乙'}]);
  assert.deepEqual(planArtDirection(p,metrics,'bento').decisions[0].starts,[3,2]);
});
test('读取同维度的百分比，不混入增长率或其他问题',()=>{
  assert.deepEqual(comparableSeries(['偏好 · 健康 59%：甲','偏好 · 包装 48%：乙','频次 · 高频 34%：丙']).values,[59,48]);
  assert.equal(comparableSeries(['2025年同比增长5.2%','食品占53.7%']),undefined);
  assert.equal(comparableSeries(['增速 · A 1%：甲','增速 · B 2%：乙']),undefined);
});


test('三套样张选择同一组原页，短稿不凑页，无图回退也保留原页码', async ()=>{
  const {directions,studyIndices}=await import('./direction-studies.mjs');
  assert.deepEqual(studyIndices([]),[]);
  assert.deepEqual(studyIndices([page('brief'),page('close')]),[0,1]);
  const pages=['cover','contents','brief','strategy','direction','work','breakdown','application',
    'direction','work','breakdown','application','close'].map(role=>page(role,role==='work'?['a']:[]));
  const choices=directions.map(({id})=>{
    const art=planArtDirection(plan(pages),metrics,id);
    assert.ok(art.profile.direction);
    assert.equal(art.decisions.length,pages.length);
    return studyIndices(pages).map(i=>art.decisions[i].number);
  });
  assert.deepEqual(choices,Array.from({length:3},()=>[1,4,6,11,12]));
});

test('抽样同时覆盖证据、执行原则和选案建议，保留原始序号',async()=>{
  const {studyIndices}=await import('./direction-studies.mjs');
  const pages=['cover','contents','brief','trend','audience','peers','insight','strategy','execution',
    'overview',...Array(3).fill(['direction','work','breakdown','application']).flat(),'compare','decision','close'];
  assert.deepEqual(studyIndices(pages.map(role=>page(role))).map(i=>i+1),[1,5,8,9,12,17,18,23]);
});
test('数字证据拆分保留限定语和统计对象，范围不会被误当单一数字',async()=>{
  const {readingPlan}=await import('./reading-order.mjs');
  const first='饮用情况：过去12个月近72%受访者喝过茶，口味是理由之一';
  const planFor=value=>readingPlan(page('audience',[],[value,'消费渠道：门店']),{variant:'evidence.lead'});
  const a=planFor(first);
  assert.deepEqual(a.metric,['过去12个月','近72%','受访者喝过茶，','口味是理由之一']);
  assert.equal(a.rows[0][0]+a.metric.join(''),first);
  assert.equal(planFor('饮用情况：占比30%至40%之间'),undefined);
  assert.equal(planFor('饮用情况：调研尚无数据'),undefined);
});
test('条件式选案只能从原文提取，须同时保留两个条件及顺序',async()=>{
  const {readingPlan}=await import('./reading-order.mjs');
  const tail='主推建议：若以动销为主，首选方案B；若以品牌为主，首选方案A并辅以方案C';
  const planFor=value=>readingPlan(page('compare',[],['甲','乙','丙',value]),{variant:'lineup.equal',assetIds:['X','Y','Z']});
  const p=planFor(tail);
  assert.equal(p.label+p.parts.join(''),tail);
  assert.equal(p.parts[1],'首选方案B；');
  assert.equal(planFor('主推建议：待补调研，尚无结论'),undefined);
});
test('层级排版原样保留正文，页型切换不会带入之前的选型',()=>{
  const p=plan([page('execution',[],['第一层：看全貌','第二层：看细节'])]);
  const art=planArtDirection(p,metrics,'film'),d=art.decisions[0];
  const compose=()=>composePage(p.pages[0],d,art,new Map(),new Map(),0);
  const html=compose();
  assert.equal(d.readingOrder,'principles');
  assert.match(html,/第一层：/u);
  assert.match(html,/看细节/u);
  d.variant='reflow';
  compose();
  assert.equal(d.readingOrder,undefined);
});

test('封面没有独立品牌前缀时三种样张各自构图，保留完整短标题',()=>{
  const p=plan([{...page('cover'),title:'夜访昆虫'},page('work',['a'])]);
  const frames=['moon','press','film'].map(style=>{
    const art=planArtDirection(p,metrics,style);
    const d=art.decisions[0];
    const html=composePage(p.pages[0],d,art,new Map([['a',{id:'a',data:'data:image/png;base64,'}]]),new Map(),0);
    assert.ok(html.includes('夜访昆虫'));
    const frame=html.match(/<div style="([^"]+)overflow:hidden;/u)?.[1] ?? html.match(/<img[^>]+style="([^"]+)/u)?.[1];
    assert.ok(frame);
    return frame;
  });
  assert.equal(new Set(frames).size,3);
});
