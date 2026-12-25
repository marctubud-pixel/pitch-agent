import {expect,it} from 'vitest';
import {plateFromPixels} from '../nightflight/src/components/photoDetect';

function sample(color:(x:number,y:number)=>number[]) {
  const width=360,height=240,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...color(x,y),255],(y*width+x)*4);
  return {width,height,data};
}
const dark=[60,52,48];

it('finds a perspective lightbox, ignoring a small white sign and preserving the corners',()=>{
  const pixels=sample((x,y)=>x>160+y*.1&&x<306-y*.05&&y>19+x*.05&&y<222-x*.03
    ?[218,217,221]:x<70&&y<36?[250,250,250]:dark);
  const quad=plateFromPixels(pixels,'kv');
  expect(quad).toHaveLength(4);
  for(const [i,[x,y]] of [[163,27],[305,34],[295,213],[182,217]].entries()){
    expect(Math.abs(quad![i][0]*pixels.width-x)).toBeLessThan(3);
    expect(Math.abs(quad![i][1]*pixels.height-y)).toBeLessThan(3);
  }
});

it('suggests a printable face below the fingers and zipper of a cream pouch',()=>{
  const pixels=sample((x,y)=>x>170&&x<300&&y>=26&&y<210
    ?(y<47&&x>=210&&x<245?[197,122,83]:[238,220,189]):dark);
  const quad=plateFromPixels(pixels,'packaging')!;
  expect(quad).toHaveLength(4);
  expect(quad[0][1]*pixels.height).toBeGreaterThan(47);
  expect(quad[3][1]*pixels.height).toBeGreaterThan(193);
  expect(quad[1][0]*pixels.width).toBeLessThan(300);
});

it('returns no suggestion for empty, clipped or ambiguous fields',()=>{
  for(const img of [
    sample(()=>dark),
    sample(()=>[240,240,240]),
    sample((x,y)=>x>215&&y>40&&y<200?[249,249,249]:dark),
    sample((x,y)=>(x>35&&x<148||x>212&&x<325)&&y>36&&y<207?[214,214,214]:dark),
  ])expect(plateFromPixels(img,'kv')).toBeNull();
});
