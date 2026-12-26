import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrainstormGallery } from '../nightflight/src/components/BrainstormGallery';
import type { Session } from '../nightflight/src/components/brainstormTypes';

function gallery(favorites:string[],selected:string[]=[]){
  const draft={brief:'测试简报',seed:'',target:'kv' as const,refs:[]};
  const session:Session={...draft,id:'session',title:'测试',updatedAt:'',uploads:[],favorites,
    rounds:[1,2].map(number=>({...draft,number,id:'round'+number,status:'done',mode:'free',parentIds:[],
      images:['a','b','c'].map(name=>({id:name+number,status:'done',url:'/image/'+name+number,
        title:name,idea:name,refIds:[],parentIds:[]}))}))};
  const noop=()=>{};
  return renderToStaticMarkup(createElement(BrainstormGallery,{session,selected,busy:false,error:'',
    select:noop,review:noop,retry:noop,favorite:noop,adopt:noop,edit:noop}));
}

describe('脑暴作品墙的收藏与勾选',()=>{
  it('收藏保留候选，勾选状态由独立的复选框和可见文字表达',()=>{
    const html=gallery(['a2'],['b2']);
    expect(html).toContain('aria-label="候选收藏 11" aria-pressed="true"');
    expect(html).toMatch(/aria-label="勾选 11"[^>]*\/>勾选<\/label>/);
    expect(html).toMatch(/aria-label="勾选 12"[^>]*checked=""[^>]*\/>已选<\/label>/);
  });
  it('跨轮收藏不超过四张才能一键勾选，已有手动选择时不覆盖',()=>{
    expect(gallery(['a1','b2'])).toContain('勾选全部收藏 · 2 张');
    expect(gallery(['a1','b1','c1','a2'])).toContain('勾选全部收藏 · 4 张');
    expect(gallery(['a1'],['b2'])).not.toContain('勾选全部收藏');
    expect(gallery([])).not.toContain('勾选全部收藏');
  });
  it('超过提案容量或有失效收藏时引导手动勾选，不截断收藏',()=>{
    for(const ids of [['a1','b1','c1','a2','b2'],['a1','missing']]){
      const html=gallery(ids);
      expect(html).not.toContain('勾选全部收藏');
      expect(html).toContain('从收藏中勾选');
    }
  });
});
