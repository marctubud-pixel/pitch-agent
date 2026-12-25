// Pure local policy shared by the browser and the native proposal runner.
// Explicit deliverable type is authoritative. A beverage KV stays a KV.
export const sceneProfiles=Object.freeze({
  launch:'产品上市', festival:'节庆出行', brand:'品牌传播',
  beverage:'饮料包装', youth:'年轻用户', present:'礼赠包装', retail:'零售包装',
});
const defaults={
  launch:['phone','metro','elevator'],
  festival:['station','airport','rail'],
  brand:['metro','mall','outdoor'],
  beverage:['cooler','store','use'],
  youth:['carry','use'],
  present:['gifting','carry','gift'],
  retail:['shelf','use'],
};
const descriptions={
  launch:'新品先看手机开屏，再看通勤途中能否一眼认出产品。',
  festival:'节庆传播先看返乡、候车和出发途中能否识别主题。',
  brand:'从通勤、商圈和户外远看品牌辨识度。',
  beverage:'对照冷藏柜和便利店货架，检查饮品排面与拿取时的辨识度。',
  youth:'用手提和日常取用展示包装的比例与使用方式。',
  present:'用递礼和手提展示礼盒正面与真实拿取比例。',
  retail:'用货架和近距离取用检验包装能否被认出。',
};
const everyday=['phone','metro','elevator','mall','outdoor','highway','studio'];
const travel=['station','airport','bus','rail'];
const packaging=['carry','use','store','cooler','shelf','gifting','gift'];
const packChoices={
  beverage:['cooler','store','use','carry','shelf'],
  youth:['carry','use','store','shelf'],
  present:['gifting','carry','gift','shelf','use'],
  retail:['shelf','store','use','carry'],
};
const packProfiles=['beverage','youth','present','retail'];
const adProfiles=['launch','festival','brand'];
const young=/年轻|青年|大学生|白领|Z世代|新生代|通勤族|年轻化|young adult/iu;
function classify(text,pack){
  if(pack){
    // The relevant unit is the deliverable: a set of bottles may be a gift,
    // but a label for an individual bottle belongs beside other drinks.
    const gift=/礼盒|礼箱|礼袋|年礼|礼品套装|节日套装|伴手礼|节庆套装/u.test(text);
    const single=/单瓶|单罐|单杯|瓶贴|瓶身|瓶标|罐身|罐标|杯身|(?:礼盒|礼袋)(?:里|中|内).{0,8}(?:瓶装|罐装)|仅做即饮/u.test(text);
    const drink=/饮料|饮品|饮用水|冷饮|汽水|气泡水|矿泉水|纯净水|果汁|果蔬汁|果蔬饮|果饮|茶饮|茶乳|乳饮|豆乳|无糖茶|冰红茶|冰绿茶|奶茶|凉茶|可乐|苏打水|鲜奶|牛奶|酸奶|酸乳|椰汁|果茶|能量饮|运动饮|啤酒|冷萃|即饮|冷藏柜|冰柜|(?:瓶装|罐装|杯装|利乐包).{0,6}(?:茶|咖啡|水)|(?:茶|咖啡)(?:瓶|罐)|beverage|soda/iu.test(text);
    if(gift && !single && (drink || /礼盒外包|礼盒外箱|节庆|春节|新年|中秋|年礼|国庆/u.test(text)))return 'present';
    if(drink)return 'beverage';
    if(young.test(text))return 'youth';
    if(/礼盒|送礼|赠礼|礼赠|伴手礼|年礼|礼袋|gift/iu.test(text))return 'present';
    return undefined;
  }
  if(/中秋|国庆|春节|新年|元旦|跨年|节庆|假期|放假|黄金周|节日|返乡|春运|端午|五一|清明|元宵|七夕|圣诞|重阳|holiday|festival/iu.test(text))return 'festival';
  if(/上市|上新|新品|首发|首秀|首卖|launch/iu.test(text))return 'launch';
  return undefined;
}
// Only human text can specify or exclude a placement. A transit metaphor in a
// generated concept is not an instruction to buy airport media.
const channels={
  phone:/手机(?!壳|品牌|新品|发布会|产品)|开屏|社媒|小红书|朋友圈|抖音|app\s*启动|mobile|splash screen/iu,
  metro:/地铁|轨道交通|subway|metro/iu,
  elevator:/电梯|梯媒|楼宇广告|elevator/iu,
  mall:/商场|购物中心|商圈|商厦|中庭|mall/iu,
  outdoor:/户外(?!\s*(?:高速|公路|高炮|立柱))|街头大屏|(?<!highway )billboard|outdoor/iu,
  highway:/高速公路|高炮|(?:高速|公路|户外|路旁)(?:旁|边|沿线)?(?:大型)?(?:立柱|广告牌|路牌)|highway billboard/iu,
  station:/火车站|铁路车站|铁路枢纽|候车厅|铁路客运站|train station/iu,
  airport:/机场|航空港|航站楼|候机|登机口|airport/iu,
  bus:/公交|巴士|候车亭|bus stop/iu,
  rail:/高铁|动车|列车车厢|high.speed rail/iu,
  studio:/桌面展架|台卡|桌牌|桌面立牌/u,
  carry:/手提(?!电脑|袋|盒|箱|包材)|提着|拎(?:袋|包|着|走)/u,
  use:/拿取|取用|使用场景|开启包装|开箱|开袋|手持|试用|饮用场景|饮用动作/u,
  store:/便利店(?!的?(?:冷藏|冷柜|冰柜))|便利商店|convenience store/iu,
  cooler:/冷藏柜|冷柜|冰柜|冰箱|冷饮柜|chiller|cooler/iu,
  shelf:/(?<!便利店)(?<!便利店的)货架|零售陈列|商超|门店陈列|超市|专卖店/u,
  gifting:/赠礼|递礼|交换礼物|送礼场景|送礼动作/u,
  gift:/礼盒样机|礼盒特写|礼盒实景/u,
};
const negative=/不(?:能|拍|投|上|需|做|放|用|是|出现|允许|考虑|展示|含|选|要|得|必|希望|想|包含|采用|涉及|建议)|排除|避免|禁(?:用|止)|取消|无须|无需|去掉|拒绝|绝不|no\s|exclude/iu;
const exclusive=/仅(?!仅是)|只(?:需|拍|展示|投|在|做|用|要|限|留|选|看|展示|出现|允许|保留)|限定|only\b/iu;
function mediaRules(target,text){
  const pool=target==='packaging'?packaging:[...everyday,...travel];
  const allowed=[],requested=[],denied=new Set(),exclusiveIds=[];
  // Keep postfix refusals attached to the medium, e.g. “机场不要了”.
  const normalized=text.replace(/(?:不要|不用|不投|不做|不拍|不需要)(?:了|吧)?(?=[，。；,;\n!?！？]|$)/gu,'排除');
  for(const clause of normalized.split(/[，。；,;\n!?！？]+|(?:而是|换成|改为|但(?:是)?|改投)|(?=(?:不能|不得|不拍|不放|不要|不投|不做|不想|不希望|不需|不用|禁用|禁止|排除|避免|只投|仅投)[^，。；,;\n!?！？])/u)){
    if(!clause.trim())continue;
    const matches=[];
    for(const id of pool){
      const match=clause.search(channels[id]);
      if(match>=0) matches.push({id,index:match});
    }
    const block=negative.test(clause);
    if(!block) allowed.push(clause);
    const group=(pattern,ids)=>{
      const index=clause.search(pattern);
      if(index>=0)for(const id of ids)matches.push({id,index});
    };
    if(target==='kv'){
      group(/交通枢纽|交通场站/u,travel);
      if(block && /户外(?!大屏|高炮|立柱)/u.test(clause))denied.add('highway');
      if(block)group(/线下媒体|线下广告|户外媒介/u,[...everyday.filter(id=>id!=='phone'),...travel]);
      if(/只做线上|仅限线上|只投线上/u.test(clause))group(/线上/u,['phone']);
    }else{
      if(block && /便利店(?!的?(?:冷藏|冷柜|冰柜|货架))|便利商店|convenience store/iu.test(clause))denied.add('cooler');
      if(block || /无人出镜|无人物|纯物拍/u.test(clause)){
        if(/人物|模特|出镜|真人|纯物拍|角色|人像|拍人|人手|手部|手模|人体|有人/u.test(clause)){
          for(const id of ['carry','use','gifting'])denied.add(id);
        }
      }
      if(/常温|不冷藏/u.test(clause))denied.add('cooler');
    }
    for(const {id} of matches.sort((a,b)=>a.index-b.index)){
      if(block)denied.add(id);
      else if(exclusive.test(clause))exclusiveIds.push(id);
      else requested.push(id);
    }
  }
  const specified=[...new Set(exclusiveIds.length?exclusiveIds:requested)];
  return {intent:allowed.join(' '),specified,denied,exclusive:exclusiveIds.length>0};
}
export function recommendScenes({target,brief='',seed='',title='',idea='',profile}){
  const pack=target==='packaging';
  const {intent,specified,denied,exclusive:only}=mediaRules(target,[brief,seed].join('\n'));
  const manual=(pack?packProfiles:adProfiles).includes(profile);
  const key=manual?profile:classify(intent,pack) ?? classify([title,idea].join(' '),pack) ?? (pack?'retail':'brand');
  const choices=pack?packChoices[key]:key==='festival'?[...everyday,...travel]:everyday;
  const available=[...new Set([...specified,...(only?[]:choices)])].filter(id=>!denied.has(id));
  // A gesture in a youth brief usually describes the audience. Reserve a
  // single-action output for an explicit restriction, e.g. “只看人物手提”.
  const gestures=key==='youth' && !only && specified.every(id=>['carry','use'].includes(id));
  const preferred=specified.length && !gestures?specified:defaults[key];
  const recommended=preferred.filter(id=>available.includes(id)).slice(0,3);
  const reason=!recommended.length?'没有符合限制的默认场景，可检查简报或手动选择。':
    specified.length && !gestures?'已按简报中的指定场景选择。':
    denied.size?'已避开简报排除的场景，可再调整。':descriptions[key];
  return {profile:key,label:sceneProfiles[key],reason,recommended,available};
}
