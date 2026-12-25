import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendScenes } from '../../shared/nightflight-scenes.mjs';
import { classifyVisualOutputKind, derivativeSpecsForDirection } from './visual-batch.mjs';

const kv = (brief,extra={}) => recommendScenes({target:'kv',brief,...extra});
const pack = (brief,extra={}) => recommendScenes({target:'packaging',brief,...extra});

test('launch KV uses everyday ad placements, festival KV adds travel sites',()=>{
  const launch=kv('新品上市，气泡水主视觉');
  assert.equal(launch.profile,'launch');
  assert.equal(launch.recommended[0],'phone');
  for(const id of ['metro','mall','outdoor','elevator'])assert(launch.available.includes(id));
  for(const name of ['中秋节','国庆假期','新年','春节返乡']){
    const festival=kv(name+'主视觉');
    assert.equal(festival.profile,'festival');
    for (const id of ['station','airport','bus','rail']) {
      assert(festival.available.includes(id));
      assert(!launch.available.includes(id));
    }
    for (const id of launch.available)assert(festival.available.includes(id));
    assert(festival.recommended.includes('station'));
    assert(!festival.available.includes('gift'));
  }
});

test('product type, audience and a valid profile govern packaging, never ad placements',()=>{
  for(const brief of ['年轻用户的气泡水','学生喝的无糖茶','即饮咖啡瓶','罐装可乐','柠檬汁饮料']){
    const plan=pack(brief);
    assert.equal(plan.profile,'beverage');
    assert(plan.recommended.includes('store'));
    assert(plan.recommended.includes('cooler'));
    assert(!plan.available.includes('metro'));
    assert(!plan.available.includes('airport'));
  }
  assert.deepEqual(pack('年轻白领日常使用，地铁通勤').recommended,['carry','use']);
  assert.equal(pack('新春茶叶礼盒').profile,'present');
  assert.equal(pack('中秋袋泡茶礼盒').profile,'present');
  assert.equal(pack('猫粮包装').profile,'retail');
  assert.equal(pack('零食礼盒',{profile:'youth'}).profile,'youth');
  assert.equal(pack('饮料',{profile:'festival'}).profile,'beverage');
  assert.equal(kv('国庆新品饮品上市',{profile:'launch'}).profile,'launch');
  assert.equal(kv('中秋',{profile:'beverage'}).profile,'festival');
  assert.equal(kv('新品上市',{idea:'年轻人中秋返乡'}).profile,'launch');
  assert.equal(kv('品牌视觉',{seed:'中秋合家欢'}).profile,'festival');
});

test('placements are ordered by the brief, negatives win, and only restricts choices',()=>{
  assert.deepEqual(kv('新品上市，指定机场和手机开屏').recommended,['airport','phone']);
  assert.deepEqual(kv('中秋只投高铁站台和公交站牌').available,['rail','bus']);
  assert.deepEqual(kv('新年不投地铁、机场和火车站，只用商场大屏').recommended,['mall']);
  assert.deepEqual(kv('明确禁止手机开屏，电梯广告优先').recommended,['elevator']);
  assert.deepEqual(kv('地铁不要，优先公交站').recommended,['bus']);
  assert(!kv('中秋不用机场，排除地铁，不要高铁站台').available.some(x=>['rail','metro','airport'].includes(x)));
  assert(!kv('国庆KV，不要交通枢纽').available.some(x=>['airport','bus','station','rail'].includes(x)));
  assert.equal(kv('不是节日海报，而是新品上市').profile,'launch');
  assert.equal(kv('仅手机开屏，手机也不要').recommended.length,0);
  assert.equal(kv('城市通勤',{title:'机场打卡'}).profile,'brand');
  assert(!kv('城市通勤',{title:'机场打卡'}).recommended.includes('airport'));
  assert.deepEqual(pack('只做便利店冷藏柜').recommended,['cooler']);
  assert.deepEqual(pack('饮料，明确只做便利店和冷藏柜，不要地铁').recommended,['store','cooler']);
  assert(!pack('常温饮料，禁止出现人物').available.some(x=>['cooler','carry','use','gifting'].includes(x)));
  assert.equal(pack('不要饮料，年轻人零食包装').profile,'youth');
});

test('formal KV has one appropriate scene per candidate, no extra calls and no raw client instructions',()=>{
  assert.equal(classifyVisualOutputKind({project:{briefScope:{types:['kv']},brief:'中秋活动 KV'}}),'kv');
  assert.equal(classifyVisualOutputKind({project:{briefScope:{types:['event']},brief:'新品发布会'}}),'event');
  const specs=(brief,directionIndex=0)=>derivativeSpecsForDirection({outputKind:'kv',directionIndex,brief});
  const picks=[0,1,2].map(i=>specs('中秋主视觉',i)[1].scene);
  assert.deepEqual(picks,['station','airport','rail']);
  assert.deepEqual([0,1,2].map(i=>specs('新品上市',i)[1].scene),['phone','metro','elevator']);
  for (const index of [0,1,2]){
    const result=specs('内部备注 X18922，元旦传播只投公交站牌',index);
    assert.equal(result.length,2);
    assert.equal(result[1].scene,'bus');
    assert.match(result[1].prompt,/公交/);
    assert.doesNotMatch(result[1].prompt,/X18922/);
  }
  assert.equal(specs('仅手机开屏，不要手机').some(s=>s.role==='mockup'),false);
});

test('formal packaging preserves user action and real retail context without ad screen fallback',()=>{
  const cases=['年轻白领饮料包装','学生果汁饮料','无糖茶包装'];
  for(const [i,brief] of cases.entries()){
    const specs=derivativeSpecsForDirection({outputKind:'packaging',brief,directionIndex:i});
    assert.equal(specs.length,2);
    assert.equal(specs[1].role,'mockup');
    assert.deepEqual(specs.slice(1).map(s=>s.scene),[['cooler'],['store'],['use']][i]);
    assert.match(specs[1].prompt,/饮品/);
    assert.doesNotMatch(specs.map(s=>s.prompt).join(''),/地铁|灯箱|广告牌|手机|屏幕|大屏/);
    if(!i)assert.match(specs[0].prompt,/年轻/);
  }
  const special=derivativeSpecsForDirection({outputKind:'packaging',brief:'只做便利店冷藏柜，禁止出现人物'});
  assert.equal(special.length,1);
  assert.equal(special[0].scene,'cooler');
  assert.match(special[0].prompt,/冷藏柜/);
  assert.doesNotMatch(special[0].prompt,/手持|年轻人|模特/);
});

test('the outer gift set and its individual bottles have different merchandising needs',()=>{
  for (const item of ['君乐宝鲜茶乳','茶乳','酸牛奶','果蔬汁','酸乳饮品','果蔬饮','豆乳']){
    const single=pack('年轻人喜欢的'+item+'即将上市');
    assert.equal(single.profile,'beverage',item);
    assert.deepEqual(single.recommended,['cooler','store','use']);
    assert(!single.available.includes('gift'));
    const outer=pack(item+'春节礼盒外包装，配同款手提袋');
    assert.equal(outer.profile,'present');
    assert.deepEqual(outer.recommended,['gifting','carry','gift']);
    assert(!outer.available.includes('cooler'));
  }
  assert.equal(pack('瓶装即饮茶的节日礼盒外包装').profile,'present');
  assert.equal(pack('茶饮料春节礼盒里的单瓶即饮瓶贴').profile,'beverage');
  assert.equal(pack('茶饮礼盒内的罐装商品，聚焦单罐包装').profile,'beverage');
  assert.deepEqual(pack('年轻人日常背的手提袋设计').recommended,['carry','use']);
  assert.deepEqual(pack('年轻人手提袋和礼盒设计').recommended,['carry','use']);
  assert.deepEqual(pack('年轻人手提袋，展示拿取和日常使用场景').recommended,['carry','use']);
  assert.deepEqual(pack('只看人物手提，年轻用户').recommended,['carry']);
  assert(!pack('宠物猫粮袋').available.includes('cooler'));
});

test('colloquial exclusions remain binding and do not veto the product before them',()=>{
  const accepted=pack('年轻用户的饮料包装，不想出现在冷藏柜和便利店，使用场景即可');
  assert.equal(accepted.profile,'beverage');
  assert.deepEqual(accepted.recommended,['use']);
  assert.deepEqual(kv('新品上市，不希望出现在地铁，改为手机开屏').recommended,['phone']);
  assert.deepEqual(kv('中秋 KV 不要地铁；只投高铁站广告牌').recommended,['rail']);
  assert.equal(kv('中秋KV不希望出现在机场').profile,'festival');
  assert.deepEqual(pack('年轻人用的手提袋，不希望角色出镜').recommended,[]);
  assert.deepEqual(pack('仅做礼盒，展示精装礼盒外包装，禁止出现模特').recommended,['gift']);
  assert(!pack('冷饮包装，不需要人物出镜').available.includes('carry'));
  assert.equal(pack('节日饮料礼盒外包装，内含12瓶即饮茶').profile,'present');
  assert.equal(pack('年轻人果蔬汁，不做礼盒设计').profile,'beverage');
});

test('negative placements and human exclusions apply to both mockups and extensions',()=>{
  for(const brief of ['中秋，不能出现机场','中秋不要机场','中秋，不放机场广告','中秋，不得投放机场','中秋，机场不要了']){
    assert.equal(kv(brief).profile,'festival');
    assert(!kv(brief).available.includes('airport'),brief);
    for(let directionIndex=0;directionIndex<3;directionIndex++)
      assert(!derivativeSpecsForDirection({outputKind:'kv',brief,directionIndex}).some(s=>s.scene==='airport'),brief);
  }
  for(const brief of ['饮料包装，不能出现人物','年轻人零食，不拍人物','果汁，不要真人','饮料包装，禁止模特出镜','宠物包装，不允许拍人','气泡水，不要有人手']){
    const actions=['carry','use','gifting'];
    assert(!pack(brief).available.some(s=>actions.includes(s)),brief);
    assert(!derivativeSpecsForDirection({outputKind:'packaging',brief}).some(s=>actions.includes(s.scene)),brief);
  }
  assert(!pack('不冷藏的茶饮').available.includes('cooler'));
  assert.equal(pack('不冷藏的茶饮').profile,'beverage');
});

test('exclusive requests do not add hand-held images, convenience store exclusions include the store cooler',()=>{
  for(const [brief,scene] of [['只需要冷藏柜','cooler'],['仅冷藏柜','cooler'],['只拍货架','shelf'],['仅限便利店','store']]){
    const result=derivativeSpecsForDirection({outputKind:'packaging',brief:'饮料包装，'+brief});
    assert.deepEqual(result.map(s=>s.scene),[scene],brief);
  }
  for(const brief of ['饮料包装，不要便利店','饮料包装，便利店不要了']){
    assert(!pack(brief).available.some(s=>['store','cooler'].includes(s)));
    assert(!derivativeSpecsForDirection({outputKind:'packaging',brief}).some(s=>s.prompt.includes('便利店')));
  }
  assert(pack('饮料包装，不要便利店冷藏柜').available.includes('store'));
});

test('高速立柱与城市大屏各自响应明确投放要求，不改变包装或默认推荐',async()=>{
  assert.deepEqual(kv('只投高速公路高炮').available,['highway']);
  assert.deepEqual(kv('只投户外高炮').available,['highway']);
  assert.deepEqual(kv('只投城市户外大屏').available,['outdoor']);
  assert.deepEqual(kv('户外大屏和高速公路广告牌').recommended,['outdoor','highway']);
  assert(!kv('禁止投放高炮，只做手机开屏').available.includes('highway'));
  assert(!kv('高速充电器新品上市').recommended.includes('highway'));
  assert(!pack('新年饮料包装，高速公路高炮').available.includes('highway'));
  const [,mock]=derivativeSpecsForDirection({outputKind:'kv',directionIndex:0,brief:'只投高速公路高炮'});
  assert.equal(mock.scene,'highway');
  assert.match(mock.prompt,/高速公路.*立柱/u);
  const {supportsPhotoScene}=await import('./brainstorm-engine.mjs');
  assert(supportsPhotoScene('kv','highway'));
  assert(!supportsPhotoScene('packaging','highway','box'));
});
