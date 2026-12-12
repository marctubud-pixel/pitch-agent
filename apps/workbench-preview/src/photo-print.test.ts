import {describe,it,expect} from 'vitest';
import {fullFrame,placePrint,type Quad} from '../nightflight/src/components/photoPrint';

const frame=(width:number,height:number,fill:number)=>({width,height,data:new Uint8ClampedArray(width*height*4).fill(fill)});
function testArt(w=24,h=32){
  const image=frame(w,h,255);
  for(let i=0;i<w*h;i++){image.data[4*i]=i%w*9;image.data[4*i+1]=Math.floor(i/w)*7}
  return image;
}
const target:Quad=[[.25,.25],[.75,.25],[.75,.75],[.25,.75]];
describe('摄影样机原稿锁定',()=>{
  it('等大正面贴合逐像素一致，外部保持不变，源图不改写',()=>{
    const art=testArt(),scene=frame(48,64,123);
    const before=art.data.slice();
    placePrint(art,scene,fullFrame(),target,{});
    for(let y=0;y<64;y++)for(let x=0;x<48;x++){
      const i=(y*48+x)*4,j=((y-16)*24+x-12)*4;
      if(x>=12&&x<36&&y>=16&&y<48)expect(scene.data.slice(i,i+4)).toEqual(before.slice(j,j+4));
      else expect(scene.data.slice(i,i+4)).toEqual(new Uint8ClampedArray(4).fill(123));
    }
    expect(art.data).toEqual(before);
  });
  it('框选素材正面后其余部分不可混入，透视时保留全部色标',()=>{
    const art=frame(80,80,255);
    for(let y=20;y<60;y++)for(let x=20;x<60;x++){
      const i=(y*80+x)*4;art.data[i]=x<40?10:120;art.data[i+1]=y<40?10:120;
    }
    const scene=frame(96,90,40);
    placePrint(art,scene,target,[[.19,.1],[.9,.21],[.81,.9],[.15,.81]],{});
    const markers=new Set<string>();
    for(let i=0;i<scene.data.length;i+=4)if(scene.data[i+2]===255){
      expect(scene.data[i]).toBeLessThanOrEqual(121);
      markers.add(scene.data[i]+','+scene.data[i+1]);
    }
    for(const key of ['10,10','10,120','120,10','120,120'])expect(markers.has(key)).toBe(true);
  });
  it('浅色材料仅调亮度，验证非法四角拦截',()=>{
    const s=frame(48,64,230);s.data.fill(125,4*48*18,4*48*20);
    const art=frame(24,32,200);for(let i=3;i<art.data.length;i+=4)art.data[i]=255;
    placePrint(art,s,fullFrame(),target,{light:true});
    expect(s.data[4*(48*19+22)]).toBeLessThan(200);
    expect(s.data[4*(48*31+22)]).toBe(200);
    expect(()=>placePrint(art,s,fullFrame(),target.slice().reverse(),{})).toThrow();
    expect(()=>placePrint(art,s,fullFrame(),[[0,0],[0,0],[1,1],[0,1]],{})).toThrow();
  });
});
