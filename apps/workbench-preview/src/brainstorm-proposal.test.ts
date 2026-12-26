import { afterEach, describe, expect, it, vi } from 'vitest';
import { proposalDraft, proposalEntries, withoutProposalImage } from '../nightflight/src/components/brainstormProposal';
import type { Round } from '../nightflight/src/components/brainstormTypes';

const round = (number:number,brief:string,ids:string[]):Round => ({
  id:'round-'+number,number,brief,target:number===2?'packaging':'kv',seed:'原点'+number,
  refs:[],status:'done',mode:'free',parentIds:[],
  images:ids.map(id=>({id,title:'同名构思',idea:'说明'+id,status:'done',refIds:[],parentIds:[],
    url:'/api/brainstorm/session/files/'+id})),
});
const rounds=[round(1,'原先简报',['A','B']),round(2,'调整简报',['C','D'])];
const draft=(ids:string[],source=rounds)=>proposalDraft(proposalEntries(source,ids),new AbortController().signal);

function images(response:(id:string)=>Response) {
  vi.stubGlobal('Image',class {naturalWidth=2; naturalHeight=2; async decode(){}});
  const read=vi.fn(async(url:string)=>response(url.split('/').at(-1)!));
  vi.stubGlobal('fetch',read);
  return read;
}
afterEach(()=>vi.unstubAllGlobals());

describe('创意脑暴转入新提案',()=>{
  it('跨轮勾选只带入选中作品，按作品墙编号逐图对应原图、创意和当轮简报',async()=>{
    const read=images(id=>new Response(id,{headers:{'Content-Type':id==='B'?'image/jpeg':'image/png'}}));
    const result=await draft(['D','B']);
    expect(result.files.map(f=>f.name)).toEqual(['脑暴-02.jpg','脑暴-12.png']);
    expect(await Promise.all(result.files.map(f=>f.text()))).toEqual(['B','D']);
    expect(result.brief).toMatch(/原先简报[\s\S]*原点1[\s\S]*脑暴-02.jpg[\s\S]*同名构思[\s\S]*说明B/);
    expect(result.brief).toMatch(/调整简报[\s\S]*原点2[\s\S]*脑暴-12.png[\s\S]*同名构思[\s\S]*说明D/);
    expect(result.brief).not.toMatch(/说明A|说明C/);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('保留单图转入和长简报的全文附件，重复简报只保存一次',async()=>{
    images(id=>new Response(id,{headers:{'Content-Type':'image/png'}}));
    const brief='完整简报'.repeat(30000)+'最后一句';
    const source=[round(1,brief,['A']),round(2,brief,['B'])];
    for(const ids of [['A'],['A','B']]){
      const result=await draft(ids,source);
      expect(result.files).toHaveLength(ids.length+1);
      expect(result.files.at(-1)!.name).toBe('脑暴原始简报.txt');
      expect(await result.files.at(-1)!.text()).toBe(brief);
      expect(result.brief).toContain('脑暴原始简报.txt');
      expect(result.brief).toContain('说明A');
      expect(result.brief.includes('说明B')).toBe(ids.length===2);
    }
  });
  it('跨轮简报合计过长时逐份附上原文，保留四张图和每份说明',async()=>{
    images(id=>new Response(id,{headers:{'Content-Type':'image/png'}}));
    const briefs=['甲'.repeat(34000),'乙'.repeat(34000)];
    const source=[round(1,briefs[0],['A','B']),round(2,briefs[1],['C','D'])];
    const result=await draft(['A','B','C','D'],source);
    expect(result.files).toHaveLength(6);
    expect(new Set(result.files.map(f=>f.name)).size).toBe(6);
    for(const f of result.files)expect(result.brief).toContain(f.name);
    expect(await Promise.all(result.files.slice(4).map(f=>f.text()))).toEqual(briefs);
    expect(result.brief.length).toBeLessThanOrEqual(64000);
    expect(result.brief).toMatch(/说明A[\s\S]*说明B[\s\S]*说明C[\s\S]*说明D/);
  });
  it('选择为空、过多、重复、已失效或未完成时阻止整批转入',()=>{
    const source=[round(1,'简报',['A','B','C','D','E','F'])];
    source[0].images[5].status='failed';
    for(const ids of [[],['A','B','C','D','E'],['A','A'],['A','G'],['A','F']])
      expect(()=>proposalEntries(source,ids)).toThrow();
  });
  it('读取部分失败、类型不支持或引用外部地址时不会生成残缺的草稿',async()=>{
    const read=images(id=>id==='B'?new Response(null,{status:404}):new Response(id,{headers:{'Content-Type':id==='A'?'image/png':'text/html'}}));
    await expect(draft(['A','B'])).rejects.toThrow(/02/);
    await expect(draft(['C'])).rejects.toThrow(/11/);
    const source=[round(1,'简报',['A'])];
    source[0].images[0].url='https://example.invalid/image';
    await expect(draft(['A'],source)).rejects.toThrow(/原件/);
    expect(read).toHaveBeenCalledTimes(3);
  });
  it('超过单图或合计上限时整批报错，不静默减图',async()=>{
    const data=new Uint8Array(8*1024*1024+1);
    images(id=>new Response(id==='B'?data:data.subarray(1),{headers:{'Content-Type':'image/png'}}));
    await expect(draft(['A','B'])).rejects.toThrow(/02.*8 MB/);
    images(()=>new Response(data.subarray(1),{headers:{'Content-Type':'image/png'}}));
    await expect(draft(['A','B','C','D'])).rejects.toThrow(/28 MB/);
  });
  it('取消后不继续读取其余图片',async()=>{
    const controller=new AbortController();
    const read=images(id=>{
      controller.abort();
      return new Response(id,{headers:{'Content-Type':'image/png'}});
    });
    await expect(proposalDraft(proposalEntries(rounds,['A','B']),controller.signal)).rejects.toThrow();
    expect(read).toHaveBeenCalledTimes(1);
  });
});

it('移除一张图只清掉原配说明，手改过的构思与同名外来附件受保护',async()=>{
  images(id=>new Response(id,{headers:{'Content-Type':'image/png'}}));
  const {brief,files}=await draft(['A','B']);
  const next=withoutProposalImage(brief,files[1]);
  expect(next.brief).toContain('说明A');
  expect(next.brief).not.toMatch(/说明B|脑暴-02/);
  expect(withoutProposalImage(next.brief,files[0]).brief).not.toMatch(/说明A|脑暴-01|所附作品/);
  const edited=withoutProposalImage(brief.replace('说明B','改过的洞察'),files[1]);
  expect(edited.brief).toContain('改过的洞察');
  expect(edited.brief).not.toContain('脑暴-02');
  expect(edited.warning).toBeTruthy();
  expect(withoutProposalImage(brief,new File([],files[1].name)).brief).toBe(brief);
});
