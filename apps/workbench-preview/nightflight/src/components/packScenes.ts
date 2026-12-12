import {packSubject} from './packSceneMask';

export const packSceneNames={carry:'年轻人手提',use:'日常取用',store:'便利店货架',cooler:'便利店冷藏柜',shelf:'零售陈列',gifting:'节日赠礼'} as const;
export type PackScene=keyof typeof packSceneNames;
type Ctx=CanvasRenderingContext2D;
type Paint=string|CanvasGradient;
const tau=2*Math.PI;
function grad(g:Ctx,x:number,y:number,X:number,Y:number,...colors:string[]) {
  const m=g.createLinearGradient(x,y,X,Y);colors.forEach((s,i)=>m.addColorStop(i/(colors.length-1),s));return m;
}
function cast(g:Ctx,blur:number,x:number,y:number,color='#1f130a66'){
  g.shadowColor=color;g.shadowBlur=blur;g.shadowOffsetX=x;g.shadowOffsetY=y;
}
function rect(g:Ctx,p:Paint,x:number,y:number,w:number,h:number,r=0){
  g.fillStyle=p;
  if(!r)g.fillRect(x,y,w,h);else{g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
}
function fill(g:Ctx,p:Paint,path:string){g.fillStyle=p;g.fill(new Path2D(path))}
function line(g:Ctx,p:Paint,width:number,path:string) {
  g.lineWidth=width;g.strokeStyle=p;g.stroke(new Path2D(path));
}
function oval(g:Ctx,p:Paint,x:number,y:number,w:number,h:number) {
  g.beginPath();g.ellipse(x,y,w,h,0,0,tau);g.fillStyle=p;g.fill();
}
function noise(seed=71){
  let k=seed;
  return ()=>{k=(Math.imul(k,1664525)+1013904223)>>>0;return k/4294967296};
}
type Subject=HTMLCanvasElement;
function product(g:Ctx,a:Subject,x:number,y:number,h:number,w:number,shadow=true) {
  const r=Math.min(w/a.width,h/a.height),W=a.width*r,H=a.height*r;
  g.save();
  if(shadow)cast(g,22,7,13);
  g.drawImage(a,x-W/2,y-H,W,H);g.restore();
  return {w:W,h:H};
}
export function drawPackScene(g:Ctx,img:HTMLImageElement,scene:PackScene):void {
  g.save();
  const a=packSubject(img);
  g.lineJoin='round';g.lineCap='round';
  if(scene==='carry') carry(g,a);
  else if(scene==='use'||scene==='gifting') home(g,a,scene==='gifting');
  else retail(g,a,scene);
  g.restore();
  const grain=g.getImageData(0,0,1800,1200),p=grain.data,r=noise();
  for(let i=0;i<p.length;i+=4){
    const s=(r()+r()-1)*12;
    p[i]+=s;p[i+1]+=s;p[i+2]+=s;
  }
  g.putImageData(grain,0,0);
}

// Unbranded neighbours establish shelf scale without generating competitor copy.
function neighbour(g:Ctx,x:number,y:number,h:number,w:number,c:string,bottle:boolean) {
  g.save();g.translate(x,y);g.scale(w/200,h/560);
  cast(g,18,-3,7);
  const body=new Path2D(bottle?'M-38 -522 L38 -522 L38 -469 Q40 -453 62 -425 Q91 -400 91 -350 L91 -25 Q91 0 62 0 L-62 0 Q-91 0 -91 -25 L-91 -350 Q-91 -400 -62 -425 Q-40 -453 -38 -469Z':'M-91 -546 L91 -546 L82 -451 L99 -24 Q95 -4 87 -2 L-84 0 Q-99 -2 -96 -24 L-84 -452 Z');
  g.fillStyle=c;g.fill(body);g.shadowColor='transparent';
  g.save();g.clip(body);
  rect(g,'#fbf7e7da',-98,-394,196,264);
  oval(g,c,0,-311,45,51);
  for(const [i,w] of [99,71,58].entries())rect(g,c,-w/2,-230+i*15,w,5);
  rect(g,grad(g,-100,0,100,0,'#0d211684','#fff7e852','#ffffff11','#ffffff00','#130f1d48','#040a0c8a'),-101,-560,202,560);
  if(!bottle){
    rect(g,'#e5dcbe9b',-92,-515,184,3);
    fill(g,'#1a181629','M60 -520 L97 -531 L100 0 L55 -23Z');
  }
  g.restore();
  if(bottle)rect(g,grad(g,-45,0,45,0,'#393529','#ebe7d9','#c6c6bd','#5e5648'),-46,-558,92,49,7);
  g.restore();
}
function retail(g:Ctx,a:Subject,scene:'store'|'cooler'|'shelf'){
  const cold=scene==='cooler',shop=scene==='store',bottle=cold||shop;
  const colors=cold?['#e0a04a','#284c38','#317087','#943117']:['#c4914f','#963a18','#316250','#a0b3ab'];
  const rnd=noise();
  rect(g,grad(g,0,0,0,1200,...(cold?['#0b131b','#1b3846','#64a7b6','#0b1824']:shop?['#77968e','#d7e6d6','#fcf9ed','#4c6a65']:['#594338','#dfb780','#6e5135'])),0,0,1800,1200);
  if(cold||shop)for(let x=3;x<1800;x+=19){
    rect(g,cold?'#112d3f4a':'#889c9138',x,21,4,1155);
    rect(g,cold?'#def5ff29':'#fff7cf98',x+4,21,4,1155);
  }
  else for(let y=0;y<1200;y+=4){
    rect(g,'#40220918',rnd()*700,y,rnd()*1150,1);
  }
  g.save();g.filter='blur(4px)';
  for(let i=-1;i<12;i++){
    const h=420+rnd()*95;
    neighbour(g,i*190,70,h,186,colors[Math.floor((i+1)/3)%4],bottle);
    neighbour(g,i*190,1560,h,186,colors[Math.floor((i+3)/3)%4],bottle);
  }
  g.restore();
  // Counter lip and under-shelf lighting.
  const facing=shop?['#087864','#24a676','#0b6d57']:cold?['#1a3241','#365262','#0c1621']:['#b6794b','#daab78','#673d26'];
  rect(g,grad(g,0,64,0,147,...facing),0,64,1800,80);
  rect(g,'#fffee85c',0,65,1800,4);
  if(shop)rect(g,'#f4be4b',0,123,1800,13);
  rect(g,grad(g,0,143,0,266,'#19180ba1','#302c0d00'),0,143,1800,150);
  g.save();cast(g,44,0,10,cold?'#b8ecff':'#ffeda6');
  rect(g,cold?'#e2f8ff':'#fffbdc',0,144,1800,11);g.restore();
  rect(g,grad(g,0,897,0,1002,cold?'#38687a':shop?'#dfdfd4':'#9c6c48',cold?'#b1ced1':shop?'#fffdf8':'#efd3ad'),0,897,1800,113);
  for(let i=-20;i<20;i++){
    line(g,'#1a0c1622',2,'M'+(900+i*60)+' 897L'+(900+i*77)+' 1009');
  }
  const count=clampCount(a,bottle);
  const gap=bottle?26:40;
  const available=bottle?1180:1390,cap=bottle?718:744;
  const w=Math.min((available-gap*(count-1))/count,cap*a.width/a.height),h=w*a.height/a.width;
  const span=count*w+gap*(count-1);
  const space=(1800-span)/2;
  for(let i=0;i<6;i++){
    g.save();g.filter='blur(1.3px)';
    const shift=i*(bottle?229:355),W=bottle?231:346;
    neighbour(g,space-37-shift-W*.5,958,603+rnd()*116,W,colors[1],bottle);
    neighbour(g,1800-space+37+shift+W*.5,958,598+rnd()*104,W,colors[0],bottle);
    g.restore();
  }
  for(let i=0;i<count;i++){
    const x=space+w/2+i*(w+gap),y=967;
    g.save();g.filter='blur(12px)';
    oval(g,'#1512179e',x,y-4,w*.51,24);g.restore();
    g.save();g.filter='blur(1px) brightness(.73)';
    product(g,a,x+34,y-50,h*.95,w*.95,false);
    g.restore();
    g.save();g.translate(x,y);
    product(g,a,0,0,h,w);
    g.restore();
  }
  rect(g,grad(g,0,998,0,1090,...facing),0,997,1800,101);
  rect(g,grad(g,0,995,0,1019,'#ffffe8','#b1b9b9','#4c4a45','#151c1c'),0,995,1800,15);
  rect(g,'#0c151e99',0,1099,1800,9);
  if(shop)rect(g,'#f6bc4c',0,1082,1800,12);
  for(const x of [166,900,1634]){
    rect(g,'#1021278c',x-100,1013,200,76,7);
    rect(g,'#eceadf',x-96,1016,192,66,5);
    rect(g,shop?'#17866e':'#d59955',x-87,1024,39,49,2);
    for(let j=-37;j<78;){
      const width=1+rnd()*3;
      rect(g,'#3b4549',x+j,1028,width,30);j+=width+2+rnd()*3;
    }
    rect(g,'#677472',x-37,1066,73,4,1);
  }
  if(cold){
    for(const left of [true,false]){
      g.save();if(!left){g.translate(1800,0);g.scale(-1,1)}
      rect(g,grad(g,0,0,87,0,'#0d151f','#24313a','#0d222b','#527680','#122336'),0,0,87,1200);
      cast(g,40,8,0,'#a9e8ff');
      rect(g,'#d4f9ff',86,0,13,1200);
      g.restore();
    }
    g.save();g.beginPath();g.rect(97,0,1606,1200);g.clip();
    fill(g,grad(g,0,0,1300,1200,'#e6ffff46','#ebffff04','#c5edff1f'),'M470 0H1240L340 1200H-430Z M1330 0H1460L560 1200H430Z M1900 310V1200H1280 Z');
    // Fine beads on the glass stay mostly at the edge, off the central label.
    for(let i=0;i<1300;i++){
      const x=104+rnd()*1592,y=1200*rnd();
      if(Math.abs(900-x)<550&&rnd()>.08)continue;
      const r=.6+rnd()**4*5.2;
      oval(g,'#0723325c',x,y,r,r*1.22);
      oval(g,'#edfcff87',x-.15*r,y+.36*r,r*.8,r*.64);
      oval(g,'#ffffffa0',x-.26*r,y-.63*r,r*.25,r*.21);
    }
    g.restore();
  }else if(!shop){
    fill(g,grad(g,0,0,1150,1200,'#fff0d880','#fff5c520'),'M150 0H830L1660 1200H980Z');
  }
}
function clampCount(a:Subject,drink:boolean){
  const w=Math.min(drink?1180:1390,730*a.width/a.height);
  return Math.min(drink?5:3,Math.max(1,Math.round((drink?1180:1390)/(w+20))));
}

// Overhand grip. Bind the product top to the wrist, keeping the lower seam in frame.
function carry(g:Ctx,a:Subject) {
  rect(g,grad(g,0,0,1720,1200,'#d8c5a5','#f2e4cf','#bb9e7e'),0,0,1800,1200);
  fill(g,'#eae8e1','M0 745 L1800 546 V1200 H0Z');
  fill(g,'#b5ad9f','M1110 0H1800V548L1455 584Z');
  fill(g,'#8a8070','M0 957 L1800 761V802L0 1018Z');
  fill(g,'#fff8e4','M0 954 L1800 758V765L0 966Z');
  fill(g,'#fffcdf90','M1320 0 H1505 L1800 360 V588Z');
  fill(g,'#37475028','M1690 0 H1800 V1200H1530L1310 583Z');
  fill(g,'#bba375','M73 0H154V701L73 718Z');
  // Walking pose with contrasting indigo seams.
  fill(g,grad(g,92,680,824,1250,'#445360','#243c51','#162d44','#4b6474'),
    'M225 323L791 116Q923 525 1012 758L1210 1240H811L491 848L367 1230L-58 1258L114 705Z');
  fill(g,grad(g,145,742,659,1029,'#223948','#688398','#415969','#16252e'),
    'M267 276L751 391Q606 631 534 866L377 1201H0L163 524Z');
  line(g,'#c8a777b3',3,'M257 590Q252 777 45 1210 M270 590Q265 777 58 1210');
  fill(g,'#13315166','M442 1055L627 607L558 853L414 1200H350Z');
  fill(g,'#08273d4f','M55 1046L345 974L32 1081Z');
  fill(g,'#8ca3b533','M302 716L221 1002L510 761Z M91 1110L330 1021L60 1186Z');
  fill(g,grad(g,79,381,902,70,'#1f3c36','#43624f','#657660','#405643','#172f2d'),
    'M319 -118H914L887 393Q835 509 768 548Q497 648 202 573L134 485Q221 240 319 -118Z');
  fill(g,'#18292455','M146 473Q359 349 491 306Q372 368 310 418Q508 353 639 241Q312 504 148 516Z');
  line(g,'#9caa8799',3,'M314 0L158 467 M422 425Q253 455 176 565');
  fill(g,grad(g,81,656,796,372,'#203931','#405841','#647a61','#1b3529'),
    'M149 506Q536 572 773 406L799 519Q470 696 174 590Z');
  for(let j=0;j<88;j++){
    const x=169+j*7,y=522+136*(j/88)-232*(j/88)**2;
    line(g,'#24322c55',3,'M'+x+' '+y+'l18 65');
  }
  g.save();g.translate(1007,325);g.rotate(.12);
  const ratio=Math.min(765/a.height,816/a.width),height=ratio*a.height;
  const offset=a.width/a.height<.47?-67:-42;
  const skin=grad(g,-108,-155,111,32,'#82472b','#c68050','#efae7a','#f3b986','#b96b42');
  fill(g,skin,'M-186 -228L-6 -275Q-6 -201 59 -151Q108 -87 109 -9Q120 31 75 47L-51 36Q-122 -2 -127 -91Z');
  g.save();cast(g,48,-14,25,'#21180766');
  product(g,a,0,offset+height,height,816,false);
  g.restore();
  g.save();cast(g,12,2,8,'#40200f75');
  fill(g,skin,'M-158 -179L33 -177Q113 -126 108 -12Q77 1 32 -10L-90 -23Q-137 -39 -158 -179Z');
  fill(g,'#89492e','M-91 23Q-5 11 85 19L76 44L-57 49Z');
  g.restore();
  for(let i=0;i<4;i++){
    g.save();g.translate(-89+i*48,20+[1,13,12,2][i]);g.rotate(-.12+i*.034);
    cast(g,6,1,4,'#6526096b');
    const flesh=grad(g,-13,-86,31,13,'#d48b5d','#e9a276','#fbc195','#d58b61','#8b4b2d');
    fill(g,flesh,'M-23 -67Q-22 -87 -7 -89Q15 -92 21 -69L24 -10Q25 18 0 18Q-21 17 -23 -6Z');
    line(g,'#9a4e323e',2,'M-13 -36Q0 -40 13 -36 M-8 -30Q-4 -33 11 -31');
    g.restore();
  }
  g.save();cast(g,8,-3,7,'#79341d61');
  fill(g,grad(g,73,-98,32,11,'#efa772','#efb888','#b7714e'),
    'M63 -129Q123 -61 118 -36Q112 -22 93 -13Q54 3 30 -13Q23 -29 39 -41L63 -59Q45 -84 46 -106Z');
  g.restore();
  fill(g,'#ffd4aa8a','M40 -15Q57 -8 75 -24Q70 -43 58 -42Q28 -27 40 -15');
  // Ribbed knit cuff on the varsity sleeve.
  g.save();g.translate(-105,-125);g.rotate(-.395);
  cast(g,11,0,8,'#6c391b55');
  rect(g,grad(g,-144,0,135,0,'#152d28','#53644a','#7e8667','#385442'),-124,-153,248,146,14);
  for(let i=0;i<33;i++)rect(g,'#223a3254',-118+i*7.3,-145,3,129);
  rect(g,'#ece0c0',-124,-53,248,15);rect(g,'#ece0c0',-124,-78,248,6);
  fill(g,grad(g,-126,0,144,0,'#193e32','#738360','#647552','#234936'),'M-117 -126Q-184 -153 -167 -226L-146 -522H173L153 -233Q165 -179 118 -126Z');
  g.restore();
  g.restore();
}
// Fingers wrap behind one side of a product. The exposed thumb is intentionally
// short so the viewer can still read the central marks and product name.
function grip(g:Ctx,x:number,y:number,left=false) {
  g.save();g.translate(x,y);g.scale(left?-1:1,1);
  const palm=grad(g,31,-118,7,168,'#f6ca9e','#efb282','#cb8357','#954d34');
  fill(g,palm,'M8 -145Q55 -124 146 -63Q221 -19 371 -19L693 5L739 244L293 218Q200 204 141 198Q40 196 11 152L-9 121Z');
  g.save();cast(g,13,-8,9,'#633a2626');
  fill(g,grad(g,258,0,225,226,'#ece8d9','#cbb696','#9e8d73','#63503b'),
    'M251 -41L841 -26L839 263L213 248Q178 178 198 59Q209 -30 251 -41Z');
  fill(g,'#9a775539','M337 -12L380 196L491 58L407 200L723 224L356 236Z');
  line(g,'#765b432b',5,'M269 -30Q210 51 241 245 M323 49L331 200');
  line(g,'#fff4ce8a',3,'M267 -30Q207 51 237 245');
  g.restore();
  g.save();cast(g,20,-6,10,'#76423268');
  const thumb=grad(g,-116,-143,-115,-49,'#ffe2bd','#f1bb89','#db8d62','#bb6b4b');
  fill(g,thumb,'M95 -77Q51 -120 12 -132Q-39 -159 -114 -156Q-167 -158 -177 -126Q-193 -93 -147 -76Q-71 -48 -43 -21Q-19 20 65 57L131 17Z');
  g.restore();
  fill(g,grad(g,-50,-120,67,32,'#edaa78','#e6a475','#d68f61'),'M-49 -112Q-41 -136 -27 -139Q49 -133 115 -78Q161 -50 202 -42L190 101Q36 77 -39 -21Q-57 -37 -92 -53Q-60 -72 -49 -112Z');
  fill(g,grad(g,-154,-131,-143,-96,'#ffe9d0','#df9e7e'),
    'M-166 -125Q-152 -151 -117 -142Q-91 -136 -94 -111Q-101 -88 -136 -96Q-164 -102 -166 -125Z');
  line(g,'#99422042',3,'M-59 -121Q-61 -108 -69 -95 M-48 -125Q-52 -111 -55 -108');
  g.restore();
}
function home(g:Ctx,a:Subject,gift:boolean) {
  const colors=gift?['#8a3019','#e1a66d','#96381e']:['#afa995','#f7ede0','#d0c4ab'];
  rect(g,grad(g,0,865,1800,117,...colors),0,0,1800,1200);
  fill(g,'#fff6dd49','M240 0 H655L47 897H-376Z M731 0H1181L541 900H118Z');
  if(gift){
    oval(g,grad(g,98,0,870,432,'#fcc67f','#fee3b0','#f4bf78'),420,278,283,283);
    for(let i=0;i<5;i++){
      g.beginPath();g.arc(420,278,299+i*8,0,tau);g.strokeStyle='#ffdc9291';g.lineWidth=1;g.stroke();
    }
  }else{
    g.save();g.filter='blur(7px)';
    for(let i=0;i<6;i++){
      g.save();g.translate(213,658);g.rotate(-.92+i*.35);
      fill(g,grad(g,-15,0,10,-412,'#46573a','#809361','#40553d'),'M0 0 Q-114 -250 -10 -463Q101 -279 0 0');
      line(g,'#ddde9492',5,'M0 0L-10 -398');g.restore();
    }
    fill(g,grad(g,58,0,394,0,'#908775','#f5efda','#cfbfa4','#655956'),'M124 523H300Q258 568 369 683Q429 796 322 900H83Q-10 764 76 647Q166 552 124 523');
    g.restore();
  }
  rect(g,grad(g,0,820,0,1200,...(gift?['#a35727','#623321']:['#c99862','#f9e4c7'])),0,853,1800,347);
  const rnd=noise();
  for(let y=865;y<1200;y+=3)rect(g,'#7c451d18',rnd()*1300-200,y,rnd()*1325,1);
  if(gift) {
    const cx=912,base=993,h=748,span=Math.max(620,Math.min(912,h*a.width/a.height+130));
    const x=cx-span/2;
    g.save();cast(g,43,0,32);
    rect(g,'#7c271d',x,148,span,860,12);g.restore();
    rect(g,grad(g,x,0,x+span,700,'#9b431d','#f1c278','#ffe4a8','#c47939'),x+8,155,span-16,842,9);
    rect(g,grad(g,cx,163,cx,base,'#692216','#c06635','#833115'),x+23,173,span-46,813,6);
    g.restore();
  for(let i=0;i<4;i++){
      g.lineWidth=1.8;g.strokeStyle='#f6bd6c96';g.strokeRect(x+31+5*i,181+5*i,span-62-10*i,798-10*i);
    }
    product(g,a,cx,base-97,h-62,span-110);
    rect(g,grad(g,x,0,x+span,0,'#651211','#942219','#c3412d','#75160d'),x-12,899,span+24,128,8);
    rect(g,grad(g,x,0,x+span,0,'#edc374','#fff4cc','#cc9944'),x-12,906,span+24,8);
    for(let i=0;i<3;i++){
      g.beginPath();g.arc(cx,962,34-i*5,0,tau);g.strokeStyle='#f8cf8a';g.lineWidth=2;g.stroke();
    }
    grip(g,x,806,true);grip(g,x+span,685);
  }else{
    const h=838,w=Math.min(781,a.width/a.height*h),x=885,bottom=1018;
    g.save();g.filter='blur(18px)';oval(g,'#55391ece',x+54,bottom,w*.59,30);g.restore();
    product(g,a,x,bottom,h,w);
    const narrow=w/h<.43;
    grip(g,x+w/2+(narrow?23:-8),bottom-Math.min(h,w*a.height/a.width)*(narrow ? .21 : .48));
    // Ceramic catch-all dish and linen.
    fill(g,'#76836e','M0 960L462 920L823 1200H0Z');
    line(g,'#cdd9b8',3,'M0 987 L449 940 L786 1200 M0 995 L445 949 L760 1200');
    g.save();cast(g,22,5,21);
    fill(g,grad(g,134,0,516,0,'#ab997a','#ede4ce','#f9f3de','#917d5f'),'M116 958H540Q524 1087 440 1109Q310 1141 197 1100Q127 1074 116 958Z');
    g.restore();
    oval(g,'#f9f5e6',328,955,213,67);
    oval(g,grad(g,318,904,333,1006,'#746249','#b29c7f','#dbceb4','#f0e3cc'),328,955,201,60);
  }
}
