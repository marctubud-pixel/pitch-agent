import { pagePlan } from '../nightflight/src/components/brainstormEditorial';
import { describe,expect,it } from 'vitest';
import { unzipSync } from 'fflate';
import { deliveryPlan,deliveryText,duplicates,filenames,localAsset,presets,scenes,validate,zipWriter,type Source } from '../nightflight/src/components/brainstormArchive';

describe('脑暴本地交付',()=>{
  it('提案排版保留整幅原图，比例接近或空间不足时让位给画面',()=>{
    const full={width:1920,height:1080};
    const mobile={width:1080,height:1920};
    for(const [out,ratio] of [[full,2/3],[mobile,16/9],[{width:1080,height:1080},3/4]] as const){
      const page=pagePlan(out,ratio)!;
      expect(page.side).toBe(out.width/out.height>ratio);
      expect(page.left+page.artW).toBeLessThanOrEqual(out.width);
      expect(page.top+page.height).toBeLessThanOrEqual(out.height);
      expect(page.artW/page.height).toBeCloseTo(ratio,2);
      if(page.side)expect(page.tx+page.tw).toBeLessThan(page.left);
      else expect(page.ty).toBeGreaterThanOrEqual(page.height+page.top);
    }
    expect(pagePlan(mobile,2/3)).toBeUndefined();
    expect(pagePlan({width:200,height:132},2/3)).toBeUndefined();
    expect(pagePlan({width:8000,height:370},2/3)).toBeUndefined();
  });
  it('跨轮交付按原始任务分开投放，单轮手选不污染另一轮',()=>{
    const entries=[
      {n:'01',piece:{title:'月光',idea:'手提月光'},round:{id:'first',number:1,target:'kv',brief:'中秋返乡的茶饮海报'}},
      {n:'11',piece:{title:'清茶',idea:'茶饮'},round:{id:'next',number:2,target:'packaging',brief:'年轻人喝的瓶装饮料包装'}},
    ] as Source[];
    const auto=deliveryPlan(entries,[],{});
    expect(auto[0].profile).toBe('festival');
    expect(auto[1].profile).toBe('beverage');
    expect(auto[0].selected.some(x=>['station','airport','bus','rail'].includes(x))).toBe(true);
    expect(auto[1].selected).toContain('cooler');
    expect(auto[1].available).not.toContain('metro');
    const mixed=deliveryPlan(entries,[{width:900,height:900}],{
      [auto[0].key]:{picks:['airport','gift']},
      [auto[1].key]:{picks:['store','phone']},
    });
    expect(mixed.map(p=>p.selected)).toEqual([['airport'],['store']]);
    expect(mixed[0].outputs).toHaveLength(2);
    const lines=deliveryText(entries,mixed,'tone');
    expect(lines).toContain('机场');expect(lines).toContain('便利店');
    expect(lines).not.toContain('年轻人喝的');
    expect(deliveryPlan(entries,[],{[auto[0].key]:{picks:[]}})[0].outputs).toHaveLength(0);
  });
  it('只读同源脑暴原件',()=>{
    const url='/api/brainstorm/test-1/files/file-1';
    expect(localAsset(url)).toBe(url);
    for(const path of ['//other/file','https://example.invalid/a',url+'/../../items',url+'#mark',url+'?path=x','data:,' ]) {
      expect(()=>localAsset(path)).toThrow();
    }
  });
  it('单张、十张与自定义精确尺寸，拦下空选、重复与过大规格',()=>{
    const custom={width:721,height:1281};
    expect(validate(1,[])).toBe('');
    expect(validate(10,[...scenes.slice(0,3),...presets.slice(0,3).map(([,width,height])=>({width,height})),custom])).toBe('');
    for(const width of [0,-2,1.25,8193,NaN,Infinity]){
      expect(validate(1,[{width,height:2}])).not.toBe('');
    }
    expect(validate(0,scenes)).not.toBe('');
    expect(validate(11,scenes)).not.toBe('');
    expect(validate(1,[custom,custom])).not.toBe('');
    expect(validate(1,[{width:5000,height:5000}])).not.toBe('');
    expect(validate(10,[{width:4000,height:4000},{width:4000,height:3999}])).not.toBe('');
  });
  it('同名作品按顺序独立编号，保留重复提示，说明不泄露输入资料',()=>{
    const sources=['04','06','09'].map(n=>({
      n,hash:n==='06'?'other':'same',ext:'png',width:1024,height:1536,
      piece:{title:'甜的，交给月饼',idea:'半杯茶与半块月饼',url:'private-url'},
      round:{target:'kv',number:1,brief:'private-brief',seed:'private-seed',refs:[{id:'private-id'}]}
    })) as Source[];
    expect(duplicates(sources)).toEqual([['04','09']]);
    const text=deliveryText(sources,deliveryPlan(sources,[],{}),'tone');
    expect(text).toContain('半杯茶与半块月饼');
    expect(text).not.toContain('private-');
    const names=sources.flatMap(s=>filenames(s,scenes));
    expect(new Set(names).size).toBe(sources.length*(1+scenes.length));
    expect(names).toContain('04/原图.png');
    expect(()=>filenames({n:'../a',ext:'png'},[])).toThrow();
  });
  it('压缩包路径不重名，零长度报错，中文名解包后原件不变',async()=>{
    const zip=zipWriter();
    const bytes=new Uint8Array([23,42,71,32,99]);
    expect(()=>zip.add('空白',new Uint8Array())).toThrow();
    expect(()=>zip.add('../测试',bytes)).toThrow();
    zip.add('04/原图.png',bytes);
    expect(()=>zip.add('04/原图.png',bytes)).toThrow();
    zip.add('创意说明.txt',bytes);
    const raw=unzipSync(new Uint8Array(await zip.finish().arrayBuffer()));
    expect(raw['04/原图.png']).toEqual(bytes);
    expect(raw['创意说明.txt']).toEqual(bytes);
    expect(()=>zipWriter().finish()).toThrow();
  });
});

it('摄影稿只替换当前作品对应版位，不会跟着小组的常规勾选复制给别的稿件',()=>{
  const rows=['11','12'].map(n=>({n,ext:'png',piece:{title:'回家',idea:'中秋'},round:{id:'r',target:'kv',brief:'中秋出行'}})) as Source[];
  const attached={11:{rail:{width:1536,height:1024} as import('../nightflight/src/components/photoPrint').PhotoProof}};
  const out=deliveryPlan(rows,[],{},attached);
  expect(out[0].outputs.filter(o=>o.scene==='rail')).toHaveLength(1);
  expect(out[1].outputs.every(o=>!o.photo)).toBe(true);
  expect(filenames(rows[0],out[0].outputs)).toContain('11/摄影样机-高铁站台-1536×1024.png');
  const key=out[0].key;
  const photosOnly=deliveryPlan(rows,[],{[key]:{picks:[]}},attached);
  expect(photosOnly[0].outputs).toHaveLength(1);
  expect(photosOnly[1].outputs).toHaveLength(0);
  expect(photosOnly[0].picks).toEqual([]);
  expect(deliveryPlan(rows,[],{[key]:{profile:'brand'}},attached)[0].outputs.every(o=>!o.photo)).toBe(true);
});

describe('摄影稿关闭保护',()=>{
  it('只认实际下载的稿件，隐藏、取消勾选或替换的稿件仍需提示',async()=>{
    const {pendingPhotos}=await import('../nightflight/src/components/brainstormArchive');
    type Proof=import('../nightflight/src/components/photoPrint').PhotoProof;
    const first={} as Proof,second={} as Proof,other={} as Proof;
    const saved=new WeakSet<Proof>();
    const photos={'11':{rail:first,airport:second},'12':{rail:other}};
    expect(pendingPhotos(photos,saved)).toHaveLength(3);
    saved.add(other);
    const missing=pendingPhotos(photos,saved);
    expect(missing).toHaveLength(2);
    expect(missing).toContain('11 号 · 高铁站台');
    saved.add(first);saved.add(second);
    expect(pendingPhotos(photos,saved)).toEqual([]);
    photos['11'].rail={} as Proof;
    expect(pendingPhotos(photos,saved)).toEqual(['11 号 · 高铁站台']);
    expect(pendingPhotos({'11':{},'12':photos['12']},saved)).toEqual([]);
  });
});
