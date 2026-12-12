import { editorial } from './brainstormEditorial';
import type { Entry, Finish, Output } from './brainstormArchive';

import { drawKvScene, kvSceneNames, type KvScene } from './kvScenes';
import { drawPackScene, packSceneNames, type PackScene } from './packScenes';

export const sceneNames={metro:'地铁灯箱',studio:'桌面展架',gift:'精装礼盒',...kvSceneNames,...packSceneNames};
export type Scene=keyof typeof sceneNames;
type Ctx=CanvasRenderingContext2D;
type Paint=string|CanvasGradient;
type Corners=[number,number,number,number,number,number]; // x0,x1, top-left,top-right, bottom-right,bottom-left
const pi=Math.PI;
function context(canvas:HTMLCanvasElement){
  const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  if(!g)throw Error('此设备暂不能使用本地画布。');
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  return g;
}
function grad(g:Ctx,x:number,y:number,X:number,Y:number,...colors:string[]){
  const a=g.createLinearGradient(x,y,X,Y);
  colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v));
  return a;
}
function oval(g:Ctx,x:number,y:number,w:number,h:number,color:Paint){
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,pi*2);g.fill();
}
function poly(g:Ctx,p:Paint,...points:number[]){
  g.beginPath();g.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
  g.closePath();g.fillStyle=p;g.fill();
}
function box(g:Ctx,p:Paint,x:number,y:number,w:number,h:number){
  g.fillStyle=p;g.fillRect(x,y,w,h);
}
function cast(g:Ctx,blur:number,x:number,y:number,color='rgba(19,15,10,.38)'){
  g.shadowColor=color;g.shadowBlur=blur;g.shadowOffsetX=x;g.shadowOffsetY=y;
}
function randomSequence(){
  let u=23;
  return ()=>{u=(Math.imul(u,1664525)+1013904223)>>>0;return u/4294967296};
}
function grain(g:Ctx) {
  const img=g.getImageData(0,0,1800,1200),pix=img.data,r=randomSequence();
  for(let i=0;i<pix.length;i+=4){
    const v=(r()+r()-1)*13;
    pix[i]+=v;pix[i+1]+=v;pix[i+2]+=v;
  }
  g.putImageData(img,0,0);
}
function face(g:Ctx,p:Paint,[x,X,t,T,b,B]:Corners,margin=0) {
  poly(g,p,x-margin,t-margin,X+margin,T-margin,X+margin,b+margin,x-margin,B+margin);
}
// Inverse perspective on a vertical plane with no roll. Interpolate depth per
// screen column; the material is continuous and has no triangle seams.
function project(g:Ctx,img:HTMLImageElement,quad:Corners){
  const [x,X,t,T,b,B]=quad;
  const w=X-x,h0=B-t,h1=b-T;
  const at=(u:number)=>img.naturalWidth*u*h1/(h0+(h1-h0)*u);
  for(let j=0;j<w;j++){
    const a=j/w,m=at(a);
    g.drawImage(img,m,0,at((j+1)/w)-m,img.naturalHeight,x+j,t+a*(T-t),1,h0+(h1-h0)*a);
  }
}
function frame(img:HTMLImageElement,metro:boolean):Corners{
  const aspect=img.naturalWidth/img.naturalHeight;
  const width=Math.round(Math.min(metro?1160:885,(metro?846:776)*aspect)*.96);
  const h=Math.round(width/aspect/.96);
  const x=Math.round((metro?908:841)-width/2);
  const shift=Math.min(width*.052,h*.055);
  const bottom=metro?969:935;
  return metro?[x,x+width,bottom-h-shift,bottom-h+shift,bottom-shift*.65,bottom+shift*.65]
    :[x,x+width,bottom-h+shift,bottom-h-shift,bottom+shift*.82,bottom-shift*.82];
}
function metroScene(g:Ctx,img:HTMLImageElement){
  const rand=randomSequence();
  const q=frame(img,true),[x,X,t,T,b,B]=q;
  const steel=grad(g,0,10,30,1180,'#5a615f','#d5ddd6','#4d5556','#161f23','#808784');
  box(g,grad(g,0,0,1800,0,'#142025','#36484a','#1d2a30','#0e171b'),0,0,1800,1200);
  // A glazed passage outside the poster wall, lit storeys and their mullions.
  for(let i=0;i<17;i++){
    const left=1480+i*24,top=360+rand()*200;
    box(g,'#0b171baa',left,top,23,420);
    for(let y=top;y<872;y+=24){
      if(rand()<.55)box(g,rand()>.42?'#fcb6757c':'#93cde466',left+4,y+4,7+rand()*9,8);
    }
  }
  for(let i=0;i<120;i++){
    const p=1490+rand()*320,y=520+rand()*303;
    g.save();cast(g,10,0,0,'#ffd898');oval(g,p,y,rand()*5,rand()*5,'#ffd38855');g.restore();
  }
  for(let i=0;i<4;i++){
    box(g,'#0f1718',1510+106*i,90,13,915);box(g,steel,1512+106*i,90,2,914);
  }
  // Slatted ceiling and linear luminaires converging into the distance.
  poly(g,'#131819',0,0,1800,0,1800,212,0,43);
  for(let y=8;y<195;y+=13)poly(g,'#8d969044',0,y-180,1800,y,1800,y+2,0,y-178);
  g.save();cast(g,25,0,0,'#ffeec5');
  poly(g,'#fff5d5',0,-70,1800,144,1800,155,0,-56);g.restore();
  // Stone cladding. All joints use the same vanishing direction as the frame.
  const slope=(T-t)/(X-x);
  poly(g,grad(g,0,40,1350,990,'#0b1318','#283434','#485555','#111920'),0,-80,1500,99,1500,1010,0,1118);
  for(let i=0;i<8;i++){
    const a=202*i-i*i*2,y=(a-850)*slope;
    box(g,i%2?'#10212519':'#c4e0e00a',a,55+y,174,1020);
    box(g,'#0e191c',a,56+y,3,1030);box(g,'#b0babc33',a+3,56+y,2,1030);
  }
  for(const y of [283,553,817]){
    const dy=(550-y)*slope*1.9;
    poly(g,'#0a1113',0,y-dy,1500,y+dy,1500,y+dy+3,0,y-dy+3);
    poly(g,'#e4ffff29',0,y-dy+3,1500,y+dy+3,1500,y+dy+4,0,y-dy+4);
  }
  for(let i=0;i<17;i++){
    const a=12*i;
    box(g,grad(g,a,0,a+10,0,'#344449','#0b161b','#0e1a1f'),a,0,11,1100);
    box(g,'#f6efe946',a,0,1,1100);
  }
  box(g,'#0c171b',1500,100,22,880);box(g,steel,1499,95,4,900);
  poly(g,steel,0,1045,1502,954,1502,1010,0,1120);
  g.save();cast(g,26,0,2,'#e3fcff99');
  poly(g,'#e3fffb',0,-10,1497,123,1497,128,0,-3);g.restore();
  // Floor reflection from the same image under a tinted polished stone surface.
  const floor=(v:number)=>1100-.075*v;
  g.save();poly(g,grad(g,0,965,0,1200,'#333f40','#59615e','#172326'),0,1100,1800,965,1800,1200,0,1200);g.clip();
  g.save();g.globalAlpha=.25;g.translate(0,2*floor((x+X)/2));g.scale(1,-1);
  g.filter='blur(10px)';g.drawImage(img,x,t,X-x,B-t);g.restore();
  for(let i=0;i<190;i++)box(g,'#c1bdac0a',0,980+rand()*220,1800,1+rand()*2);
  for(let i=-4;i<5;i++){
    const p=i*495+830;
    poly(g,'#080909b0',p,970,p-488,1200,p-484,1200,p+4,970);
  }
  for(const y of [1162,1280])poly(g,'#192222',0,y,1800,y-157,1800,y-154,0,y+3);
  g.restore();
  // Brushed steel casing and backlit diffuser.
  g.save();cast(g,65,0,13,'#b3ecff44');face(g,'#9fc8ca',q,41);g.restore();
  g.save();cast(g,17,15,24,'#000b');face(g,'#050b0c',q,37);g.restore();
  poly(g,'#0c1517',X+30,T-36,X+54,T-23,X+54,b+31,X+30,b+38);
  face(g,steel,q,35);face(g,'#141a1c',q,28);face(g,'#687979',q,11);
  face(g,'#d9e7dc',q,7);face(g,'#131516',q,4);
  project(g,img,q);
  g.save();face(g,'#0000',q,26);g.clip();
  poly(g,grad(g,x,0,X,40,'#ffffff04','#fffffa1b','#ffffff00'),x-40,t-60,X+35,T-50,X-107,b+50,x-308,B+30);
  for(let j=0;j<4;j++)poly(g,'#ffffff0a',x+58+j*55,t-38,x+62+j*55,t-38,x+18+j*55,B+40,x+14+j*55,B+40);
  g.restore();
  for(const a of [x-19,X+19])for(const v of [a<x?t:T,a<x?B:b]){oval(g,a,v,4,4,'#979c94');oval(g,a-1,v-1,3,3,'#091317')}
  // Scale cue, side rail with turned steel supports.
  for(const a of [1540,1760]){
    box(g,grad(g,a,0,a+16,0,'#171f20','#c9d0cb','#4a5558','#0d1112'),a,805,16,190);
    oval(g,a+8,995,29,5,'#1b2221');
  }
  poly(g,grad(g,0,855,0,768,'#111a1a','#5c6260','#eee','#131b1c'),1504,807,1800,792,1800,809,1504,824);
  grain(g);
}
function studioScene(g:Ctx,img:HTMLImageElement){
  const rand=randomSequence();
  const q=frame(img,false),[x,X,,T,b,B]=q;
  const wood=grad(g,0,819,0,1200,'#90765a','#c49d73','#d2ab82','#a78862');
  box(g,grad(g,0,0,1730,970,'#887965','#d6c4a8','#e8d9bc','#bcaa93'),0,0,1800,1200);
  box(g,wood,0,831,1800,369);
  box(g,'#47362955',0,829,1800,5);
  for(let i=0;i<2500;i++){
    const a=rand()*2090-280,y=832+rand()*370,w=40+rand()*320;
    poly(g,i%3?'#6442210b':'#fff4bc10',a,y,a+w,y-4,a+w,y-3,a,y+.8);
  }
  for(const y of [890,990,1160])poly(g,'#45301d5c',0,y+17,1800,y-19,1800,y-17,0,y+19);
  // Light through window mullions.
  g.save();cast(g,35,0,0,'#4f4a4363');g.globalAlpha=.26;
  for(let a=-1200;a<2250;a+=563)poly(g,'#4b463f',a,0,a+77,0,a+1010,1200,a+887,1200);
  poly(g,'#514744',0,206,1800,29,1800,99,0,295);g.restore();
  // Linen-bound sample books and paper edges.
  for(let i=0;i<3;i++){
    const y=993-i*47,o=i%2?38:0;
    g.save();cast(g,16,-6,14);poly(g,'#44352b',-15,y-104,254+o,y-74,330+o,y+5,-15,y+31);g.restore();
    const color=['#314439','#eee7d3','#82472f'][i];
    poly(g,color,-15,y-153,228+o,y-120,331+o,y-44,-15,y-15);
    poly(g,'#45352a',-15,y-17,331+o,y-45,331+o,y+8,-15,y+36);
    poly(g,'#d7c9ac',-15,y-12,327+o,y-40,327+o,y+3,-15,y+31);
    for(let j=0;j<22;j++)poly(g,'#623c1e24',0,y-12+j*2,327+o,y-40+j*2,327+o,y-39+j*2,0,y-11+j*2);
    poly(g,color,331+o,y-44,228+o,y-120,228+o,y-67,331+o,y+7);
  }
  // Out-of-focus plant shadows and ceramic vessel.
  g.save();cast(g,28,80,60,'#3e442a66');
  for(let i=0;i<12;i++){
    const base=1597+i*13,y=258+rand()*335,dir=(i%3===0?-1:1)*(.36+rand()*.33);
    g.beginPath();g.moveTo(1654,780);g.quadraticCurveTo(1590,618,base,y);g.strokeStyle='#5d5430';g.lineWidth=4;g.stroke();
    g.save();g.translate(base,y);g.rotate(dir);g.beginPath();g.moveTo(0,6);
    g.bezierCurveTo(-40,-27,-28,-172,4,-265);g.bezierCurveTo(57,-135,54,-50,0,6);
    g.fillStyle=grad(g,-26,0,33,0,'#2e3929','#676937','#384727');g.fill();g.restore();
  }
  g.restore();
  g.save();cast(g,32,22,9);oval(g,1663,908,155,25,'#5d4737');g.restore();
  g.beginPath();g.moveTo(1605,575);g.lineTo(1726,575);g.bezierCurveTo(1727,730,1866,677,1780,895);
  g.bezierCurveTo(1750,932,1565,932,1540,896);g.bezierCurveTo(1460,671,1592,734,1605,575);
  g.fillStyle=grad(g,1502,0,1810,0,'#8a7863','#ece4cf','#eee5cc','#b5a791','#786953','#59493a');g.fill();
  oval(g,1665,575,60,8,'#c1b59e');oval(g,1665,575,53,5,'#6a5843');
  // Floating print on a brushed brass counter stand.
  g.save();cast(g,25,30,12,'#35221288');
  poly(g,'#402e1e77',x-12,B+31,X+180,b+88,X+355,b-21,x+123,B-64);g.restore();
  g.save();cast(g,46,47,12,'#37281744');face(g,'#9b8e75',q,12);g.restore();
  poly(g,'#796345',X+10,T-10,X+26,T-16,X+26,b+7,X+10,b+13);
  face(g,'#f4eedf',q,12);face(g,'#b6a78d',q,3);project(g,img,q);
  const brass=grad(g,x,B,X,b,'#635034','#e4c286','#fff3bc','#85633b','#ad874c','#654b30');
  poly(g,'#e7cb94',x-33,B+10,X+33,b+11,X+65,b+24,x-66,B+25);
  poly(g,brass,x-66,B+25,X+65,b+24,X+65,b+82,x-66,B+76);
  poly(g,'#453829bb',x-66,B+76,X+65,b+82,X+65,b+86,x-66,B+79);
  for(let i=0;i<35;i++)poly(g,'#ffecc419',x-66,B+25+i,X+65,b+24+i,X+65,b+25+i,x-66,B+26+i);
  // Espresso cup with dark glaze, elliptical rim and contact shadow.
  const a=1438,y=1069;
  g.save();cast(g,24,17,17,'#3f291f99');oval(g,a,y,210,56,'#25332b');g.restore();
  oval(g,a,y-8,211,55,'#586955');oval(g,a,y-9,207,53,'#2b3932');oval(g,a,y-5,140,38,'#151f1a');
  g.beginPath();g.ellipse(a+130,y-100,53,51,-.4,0,pi*2);g.lineWidth=19;g.strokeStyle='#34483c';g.stroke();
  g.beginPath();g.moveTo(a-124,y-171);g.lineTo(a+124,y-171);g.quadraticCurveTo(a+122,y-55,a+71,y-13);
  g.bezierCurveTo(a+24,y+8,a-35,y+8,a-71,y-13);g.quadraticCurveTo(a-124,y-55,a-124,y-171);
  g.fillStyle=grad(g,a-124,0,a+124,0,'#23302b','#5a7361','#344b3b','#243529','#13251e','#0e1916');g.fill();
  oval(g,a,y-171,124,28,'#c5cbb4');oval(g,a,y-171,119,25,'#243528');oval(g,a,y-166,113,20,'#724120');
  oval(g,a+3,y-165,98,16,'#35180c');
  for(let i=0;i<42;i++)oval(g,a-101+rand()*32,y-173+rand()*12,rand()*2+1,1,'#d89a56');
  grain(g);
}
function tone(g:Ctx,img:HTMLImageElement,w:number,h:number){
  // Low-frequency edge colors extend the canvas without repeating text or logos.
  const small=document.createElement('canvas');small.width=small.height=6;
  const s=context(small);s.drawImage(img,0,0,6,6);
  const pix=s.getImageData(0,0,6,6).data;
  const wide=w/h>img.naturalWidth/img.naturalHeight;
  for(let side=0;side<2;side++){
    const fill=g.createLinearGradient(0,0,wide?0:w,wide?h:0);
    for(let i=0;i<6;i++){
      const a=4*(wide?i*6+side*5:i+side*30);
      fill.addColorStop(i/5,'rgb('+[pix[a],pix[a+1],pix[a+2]].map(n=>Math.round(n*.66)).join(',')+')');
    }
    if(wide)box(g,fill,Math.floor(side*w/2),0,Math.ceil(w/2),h);
    else box(g,fill,0,Math.floor(side*h/2),w,Math.ceil(h/2));
  }
}
export function renderDesign(canvas:HTMLCanvasElement,img:HTMLImageElement,out:Output,finish:Finish,entry?:Entry){
  const {width:w,height:h,scene}=out;
  canvas.width=w;canvas.height=h;
  const g=context(canvas);
  if(scene==='metro')return metroScene(g,img);
  if(scene==='gift')return giftScene(g,img);
  if(scene==='studio')return studioScene(g,img);
  if(scene && Object.hasOwn(kvSceneNames,scene))return drawKvScene(g,img,scene as KvScene);
  if(scene && Object.hasOwn(packSceneNames,scene))return drawPackScene(g,img,scene as PackScene);
  if(scene)throw Error('当前版本不支持该样机，请重新选择。');
  if(finish==='proposal'&&entry){
    const treatment=editorial(g,img,out,entry);
    if(treatment)return treatment;
  }
  const ratio=(finish==='cover'?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight);
  const W=Math.max(1,Math.round(img.naturalWidth*ratio)),H=Math.max(1,Math.round(img.naturalHeight*ratio));
  if(finish==='tone')tone(g,img,w,h);else box(g,'#faf9f6',0,0,w,h);
  g.drawImage(img,Math.floor((w-W)/2),Math.floor((h-H)/2),W,H);
  if(finish==='proposal')return '纸白留边（版面不足）';
}

// Oblique studio view of a paper-wrapped drawer box. The artwork is printed on
// a single flat lid; all seams, ribbon and foil remain outside that print area.
function giftScene(g:Ctx,img:HTMLImageElement){
  const r=randomSequence();
  const ground=grad(g,0,1200,1630,0,'#dbc9ae','#ebe2d1','#dfcfb7','#bcaa96');
  box(g,ground,0,0,1800,1200);
  // Folded silk on the left of the set, lit from the upper left corner.
  poly(g,grad(g,0,0,385,0,'#ab7960','#b99477','#efd3a8','#fff4db','#c9b69a','#eedec4','#b6a48a'),
    0,0,280,0,391,1200,0,1200);
  for(let i=0;i<330;i++){
    const x=r()*285;
    poly(g,i%2?'#fff8c614':'#41291a12',x,0,x+.7,0,x+104,1200,x+103,1200);
  }
  g.save();
  cast(g,65,36,68,'#4d382a40');
  poly(g,'#79533019',1260,0,1810,0,1810,890);g.restore();

  // Companion gift in the back, unbranded satin bands and an embossed seal.
  g.save();g.translate(167,336);g.rotate(.25);
  g.save();cast(g,55,25,65,'#3c2316a0');
  box(g,'#161f1a',-216,-380,456,824);g.restore();
  box(g,grad(g,0,315,0,449,'#182620','#222921','#111914'),-219,273,458,166);
  poly(g,'#1f3329',193,-403,242,-363,242,439,193,346);
  box(g,grad(g,-218,-400,196,342,'#44594d','#243c31','#1f332c'),-220,-406,420,750);
  box(g,'#c6a568',-220,342,420,4);
  const silk=grad(g,-60,0,44,0,'#754626','#cda266','#fff6cd','#cea971','#885528');
  box(g,silk,-48,-421,80,764);box(g,'#b0844d',-48,343,80,96);
  box(g,grad(g,0,-70,0,10,'#664126','#c9a35e','#eddb9f','#8f612d'),-220,-70,420,79);
  g.save();cast(g,9,2,5);oval(g,-9,-31,64,64,'#bca26a');g.restore();
  oval(g,-9,-31,61,61,grad(g,-50,-80,54,25,'#a4692c','#ffeeb0','#9b6f32'));
  oval(g,-9,-31,53,53,'#b18847');oval(g,-9,-31,50,50,'#dec883');
  g.translate(-9,-31);
  for(let i=0;i<36;i++){g.rotate(pi/18);box(g,'#997c3c',0,16,1.4,26)}
  g.restore();

  // Two passes create a broad penumbra and a contact shadow.
  g.save();g.translate(895,534);g.rotate(-.217);g.scale(1,.86);
  const ratio=img.naturalWidth/img.naturalHeight;
  const W=Math.round(Math.min(897,793*ratio)), H=Math.round(W/ratio);
  const x=-W/2-60,y=-H/2-60,X=-x,Y=-y,dx=96,dy=137;
  for(const [blur,a,d,f] of [[90,55,68,'#35251985'],[21,7,12,'#190e0685']] as const){
    g.save();cast(g,blur,a,d,f);
    poly(g,'#443425',x,y,X,y,X+dx,y+dy,X+dx,Y+dy,x+dx,Y+dy,x,Y);g.restore();
  }
  poly(g,grad(g,X,0,X+dx,0,'#5b4234','#6b4c35','#553c2b'),X,y,X+dx,y+dy,X+dx,Y+dy,X,Y);
  poly(g,grad(g,x,Y,X,Y+dy,'#75563e','#806243','#483729'),x,Y,X,Y,X+dx,Y+dy,x+dx,Y+dy);
  const gold=grad(g,x,0,X+dx,0,'#c99d5e','#ffeaa6','#c39055','#fbedc0','#b88447','#80592d');
  for(const [k,m,p] of [[.9,.92,gold],[.24,.28,'#170e09'],[.18,.2,gold],[.015,.034,gold]] as const){
    poly(g,p,x+k*dx,Y+k*dy,X+k*dx,Y+k*dy,X+m*dx,Y+m*dy,x+m*dx,Y+m*dy);
    poly(g,p,X+k*dx,y+k*dy,X+m*dx,y+m*dy,X+m*dx,Y+m*dy,X+k*dx,Y+k*dy);
  }
  // Recessed drawer pull, with a short doubled ribbon.
  const tabY=Y+.262*dy;
  g.save();cast(g,8,4,5);
  g.beginPath();g.moveTo(-8,tabY);g.bezierCurveTo(-34,tabY+96,106,tabY+96,61,tabY);
  g.closePath();g.fillStyle=grad(g,0,tabY,0,tabY+73,'#5b3017','#d6a35c','#fff3b9','#94632c','#492612');g.fill();g.restore();
  box(g,grad(g,x,y,X,Y,'#564239','#33251c','#594132'),x,y,X*2,Y*2);
  for(const inset of [16,21,47,58]){
    g.strokeStyle=gold;g.lineWidth=inset===16||inset===58?3:1;
    g.strokeRect(x+inset,y+inset,(X-inset)*2,(Y-inset)*2);
  }
  for(let i=0;i<4;i++){
    g.save();g.scale(i%2?-1:1,i>=2?-1:1);
    for(let a=0;a<5;a++){
      g.beginPath();g.arc(x+22,y+22,14+a*7,0,pi/2);g.stroke();
    }
    g.restore();
  }
  g.drawImage(img,-W/2,-H/2,W,H);
  box(g,grad(g,x,y,X,Y,'#fffde810','#fdf4de05','#00000006'),x,y,2*X,2*Y);
  g.restore();
  // Folded ribbon running off the right edge of the backdrop.
  g.save();cast(g,14,8,11,'#62452455');
  g.beginPath();g.moveTo(1810,742);g.bezierCurveTo(1566,755,1431,987,1644,1026);
  g.bezierCurveTo(1772,1050,1812,920,1710,900);g.bezierCurveTo(1589,881,1511,1060,1355,1210);
  g.lineWidth=48;g.strokeStyle=grad(g,0,737,0,1190,'#754826','#ebd099','#ffe5a7','#a26d34','#81552c','#f3ce8a','#935f32','#ffecad','#9a713a');
  g.stroke();g.restore();
  grain(g);
}
