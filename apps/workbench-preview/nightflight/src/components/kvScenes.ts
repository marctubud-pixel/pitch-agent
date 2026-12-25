// Local placement studies. Each scene uses a 1800 x 1200 stage. The artwork
// is fitted as a whole and never serves as the surface of a different product.
export const kvSceneNames = {
  phone: '手机开屏', elevator: '电梯广告', mall: '商场大屏', outdoor: '户外大屏', highway: '公路高炮',
  station: '火车站候车厅', airport: '机场出发厅', bus: '公交站牌', rail: '高铁站台',
} as const;
export type KvScene = keyof typeof kvSceneNames;
type Paint=string|CanvasGradient;
type G=CanvasRenderingContext2D;

export function drawKvScene(g:G, img:HTMLImageElement, scene:KvScene) {
  const W=1800,H=1200,ratio=img.naturalWidth/img.naturalHeight;
  const wide=ratio>1, tau=2*Math.PI;
  let seed=405;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function gradient(x:number,y:number,X:number,Y:number,...colors:string[]){
    const p=g.createLinearGradient(x,y,X,Y);
    colors.forEach((color,i)=>p.addColorStop(i/(colors.length-1),color));
    return p;
  }
  const across=(x:number,w:number,...colors:string[])=>gradient(x,0,x+w,0,...colors);
  const down=(y:number,h:number,...colors:string[])=>gradient(0,y,0,y+h,...colors);
  const steel=(x:number,w:number)=>across(x,w,'#283334','#abab9d','#efeee3','#79796f','#343435');
  const brass=(x:number,w:number)=>across(x,w,'#624127','#ccab72','#ffebba','#9e7346','#543821');
  function rect(p:Paint,x:number,y:number,w:number,h:number,r=0){
    g.fillStyle=p;
    if(!r){g.fillRect(x,y,w,h);return}
    g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
  }
  function oval(p:Paint,x:number,y:number,w:number,h=w){
    g.fillStyle=p;g.beginPath();g.ellipse(x,y,w,h,0,0,tau);g.fill();
  }
  function poly(p:Paint,...a:number[]){
    g.beginPath();g.moveTo(a[0],a[1]);
    for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1]);g.closePath();g.fillStyle=p;g.fill();
  }
  function path(p:Paint,d:string,w=0){
    const obj=new Path2D(d);
    if(w){g.lineWidth=w;g.strokeStyle=p;g.stroke(obj)}
    else {g.fillStyle=p;g.fill(obj)}
  }
  function type(text:string,x:number,y:number,size:number,color='#fafbf2'){
    g.fillStyle=color;g.font='600 '+size+'px "Helvetica Neue","PingFang SC",sans-serif';g.fillText(text,x,y);
  }
  function cast(blur:number,x:number,y:number,color='#050c17a8'){
    g.shadowBlur=blur;g.shadowOffsetX=x;g.shadowOffsetY=y;g.shadowColor=color;
  }
  function glow(x:number,y:number,r:number,color:string){
    const light=g.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,color);light.addColorStop(1,'#ffffff00');
    rect(light,x-r,y-r,r*2,r*2);
  }
  function sky(y:number,...colors:string[]){rect(down(0,y,...colors),0,0,W,H)}
  function city(bottom:number,scale:number,dark:string,light:string){
    for(let x=-55;x<W;){
      const h=100+rnd()*scale,w=70+rnd()*180,t=bottom-h;
      rect(across(x,w,dark,light),x,t,w,h);
      rect(dark,x+w*.74,t,w*.26,h);
      if(rnd()<.5)rect(dark,x+w*.32,t-18,45,20);
      for(let y=t+16;y<bottom;y+=24)
        for(let i=x+5;i<x+w-11;i+=16){
          const lit=rnd()<.22;
          rect(lit?'#ffe1a470':'#acd1df1a',i,y,10,13);
        }
      x+=w+6;
    }
  }
  function floor(y:number,first:string,last:string){
    const h=H-y;
    rect(down(y,h,first,last),0,y,W,h);
    for(let i=-10;i<11;i++){
      const x=750+i*178;poly('#08091045',x,y,x+1,y,x+i*245+4,H,x+i*245,H);
    }
    for(const k of [.09,.28,.6]){
      rect('#20181857',0,y+k*h,W,2);rect('#ffffed75',0,y+k*h+2,W,2);
    }
  }
  function reflectedImage(cx:number,y:number,w:number,h:number){
    g.save();g.translate(cx,y);g.scale(1,-.42);g.filter='blur(15px)';
    g.globalAlpha=.19;g.drawImage(img,-w/2,-h,w,h);g.restore();
  }
  // The affine shear represents a slight yaw without resampling the image
  // multiple times. The maximum size is a real constraint on both axes.
  function panel(cx:number,cy:number,mw:number,mh:number,slope=0,rim=19,shade='#192633'){
    const w=Math.min(mw,mh*ratio),h=w/ratio,x=-w/2,y=-h/2;
    g.save();g.translate(cx,cy);g.transform(1,slope,0,1,0,0);
    g.save();cast(38,16,21);rect('#11171b',x-rim,y-rim,w+2*rim,h+2*rim,4);g.restore();
    poly('#0c1015',w/2+rim,y-rim,w/2+rim+18,y-rim+9,w/2+rim+18,h/2+rim-7,w/2+rim,h/2+rim);
    rect(down(y,h,'#d1d1ca','#393c38','#171a1b','#8c9190'),x-rim,y-rim,w+2*rim,h+2*rim,4);
    const edge=rim-3;
    rect(shade,x-edge,y-edge,w+2*edge,h+2*edge,3);
    g.save();cast(24,0,0,'#bbebff58');rect('#eeeeec',x-2,y-2,w+4,h+4);g.restore();
    g.drawImage(img,x,y,w,h);
    rect(gradient(x,y,-x,-y,'#ffffff19','#ffffff00','#ffffff00','#fff7f008'),x,y,w,h);
    g.restore();
  }
  function flora(x:number,y:number,scale:number){
    g.save();g.translate(x,y);g.scale(scale,scale);
    for(let k=0;k<32;k++){
      g.save();g.rotate((rnd()-.5)*2.7);g.scale(.65+rnd(),.65+rnd());
      path(k%2?'#183e36':'#405c42','M0 0Q-60 -150 40 -212Q55 -90 0 0');
      path('#d4d59664','M0 0Q8 -130 40 -212',1.4);
      g.restore();
    }
    poly(across(-117,234,'#282727','#626562','#272b2a'),-117,-42,117,-42,83,132,-83,132);
    rect(brass(-117,234),-117,-46,234,11);
    g.restore();
  }

  function phone(){
    sky(H,'#c9c1ae','#ebdeca','#a6987d');
    g.save();cast(42,0,0,'#5b524955');
    for(let x=-600;x<1700;x+=547)poly('#191c1b1a',x,0,x+91,0,x+991,H,x+900,H);
    g.restore();
    // A coffee cup, saucer and a linen journal on a sunlit work surface.
    g.save();g.translate(1657,135);cast(54,36,65,'#32251680');
    oval('#bdb3a0',0,0,251);cast(0,0,0,'#0000');
    oval(gradient(-150,-190,154,168,'#fffef7','#b8ac9c','#fcfaf6'),0,-9,250);
    g.rotate(-.63);
    path('#ede9df','M-13 153Q-24 294 13 288Q40 288 19 153',26);
    g.save();cast(29,16,23,'#402e13bb');oval('#fff9e9',0,0,159);g.restore();
    oval(down(-147,294,'#9e8975','#fbf6eb'),0,0,148);
    oval(across(-133,270,'#63351f','#a86935','#643619'),0,7,139);
    oval('#4e240f',-2,5,128);
    for(let k=0;k<500;k++){
      const a=rnd()*tau,r=122+rnd()*13;
      oval('#ffd98787',Math.sin(a)*r,6+Math.cos(a)*r,rnd()*2.8);
    }
    g.restore();
    g.save();g.translate(-104,361);g.rotate(-.24);
    cast(31,28,36,'#23180677');rect('#183730',-30,0,563,976,15);cast(0,0,0,'#0000');
    rect('#efdfbe',-30,10,549,935,12);
    rect(across(0,480,'#24463f','#34554b','#274641'),-30,-29,561,966,15);
    for(let i=0;i<550;i++)rect('#eadfb006',rnd()*528,-16,2,939);
    rect('#182a22',424,-26,32,962);rect('#e3d6bb42',427,-26,2,962);
    rect(brass(248,29),248,356,29,517,9);rect('#1f2220',248,421,29,15);
    poly('#d6b975',248,866,277,866,263,918);
    g.restore();
    const horizontal=ratio>1.25;
    const w=horizontal?1320:505,h=horizontal?713:1060;
    g.save();g.translate(898,594);g.rotate(horizontal?-.087:.118);
    const x=-w/2,y=-h/2;
    g.save();cast(48,30,47);rect('#151616',x-13,y-6,w+26,h+29,86);g.restore();
    for(const dy of [172,243,353])rect(steel(x-21,9),x-21,y+dy,9,dy===172?46:81,3);
    rect(steel(w/2+12,8),w/2+12,y+241,8,124,3);
    rect(down(y,h,'#2d2b29','#a89c91','#2b2d33','#968572','#323334'),x-16,y-15,w+32,h+36,84);
    rect('#070a0c',x-11,y-10,w+22,h+23,80);
    rect('#13161a',x+2,y+3,w-4,h-6,69);
    g.save();g.clip();
    const fit=Math.min((w-4)/img.naturalWidth,(h-118)/img.naturalHeight);
    const iw=fit*img.naturalWidth,ih=fit*img.naturalHeight;
    g.save();g.filter='blur(45px)';g.globalAlpha=.58;
    g.drawImage(img,x-60,y-60,w+120,h+120);g.restore();
    g.drawImage(img,-iw/2,-ih/2+6,iw,ih);
    rect(gradient(x,y,-x,-y,'#ffffff29','#ffffff00','#ffffff00'),x,y,w,h);
    rect('#050608',-61,y+20,122,29,16);
    oval('#1c222b',43,y+34,8);oval('#49618b',45,y+32,2.4);
    rect('#ffffffcb',-80,h/2-24,160,5,3);
    g.restore();g.restore();
    g.save();g.translate(1780,1210);g.rotate(-.52);
    cast(24,18,34,'#24150555');
    for(let k=0;k<7;k++){
      g.save();g.rotate((k-3)*.29);g.scale(1,.6+rnd()*.7);
      path(across(-63,185,'#244b2e','#789065','#122d21'),'M0 0Q-108 -149 60 -408Q107 -160 0 0');
      path('#f0e6ac72','M0 0Q34 -172 60 -408',2);g.restore();
    }
    g.restore();
  }
  function elevator(){
    sky(H,'#efd3a9','#886e50');
    const x=wide?286:537,cx=wide?1000:974;
    for(let i=0;i<6;i++){
      const a=x+i*257;
      rect(across(a,257,'#7e5b41','#9c7253','#744a35'),a,0,255,H);
      for(let n=0;n<180;n++)rect(n%3?'#2a20170c':'#f6cf8b17',a+rnd()*255,0,rnd()*2,H);
      glow(a+89,110,349,'#ffdb9997');
    }
    rect('#000',0,0,x,H);
    for(let i=0;i<2;i++){
      const a=i*x*.46;
      rect(gradient(a,40,a+x*.52,900,'#c0ad94','#8e795f','#d0b598','#958471','#5f5040'),a,0,x*.46-4,H);
      for(let k=0;k<540;k++)rect('#22211e0e',a+rnd()*x*.46,0,1,H);
    }
    rect(brass(x-36,42),x-36,0,42,H);
    rect('#563622',x+8,0,9,H);rect('#ffecb8',x+17,0,5,H);
    const a=wide?1554:1446;
    rect(brass(a,204),a,0,204,H);
    rect(across(a,185,'#2f2b27','#1a1819','#383430'),a+10,0,183,H);
    rect('#0e1111',a+24,125,156,170,8);
    poly('#ffdf92',a+57,186,a+100,145,a+143,186,a+128,186,a+100,160,a+72,186);
    type('08',a+63,261,65,'#ffde94');
    for(let i=0;i<12;i++){
      const X=a+60+i%2*85,Y=477+92*Math.floor(i/2);
      oval(i===4?'#ffd579':'#171413',X,Y,34);
      oval(brass(X-33,66),X,Y,30);oval('#262626',X,Y,26);
      type(String(12-i),X-(i<3?13:7),Y+8,23,i===4?'#ffc47d':'#ffefcb');
    }
    rect(down(1088,66,'#584639','#eed5ab','#b19770','#44362c'),x+24,1088,W,66);
    panel(cx,553,wide?1025:760,865,-.025,22,'#362a20');
  }

  function mall(){
    sky(H,'#926543','#281911');
    for(let j=0;j<3;j++){
      const y=112+j*359;
      // Repeated recessed boutiques, display rails and glass balustrades.
      for(let i=0;i<8;i++){
        const x=i*254-116;
        rect(down(y,300,'#76624d','#c6a682','#f4d69a'),x,y,241,292);
        for(let k=0;k<5;k++){
          const a=x+31+k*44;
          poly(['#efdeba','#503f37','#9a5e45','#694231','#b79d80'][k],a-20,y+94,a,y+76,a+23,y+97,a+23,y+215,a-16,y+217);
        }
        rect('#ffeba9',x+20,y+77,213,4);
        rect('#2b211f',x+118,y,6,296);
        glow(x+92,y+61,184,'#ffdfa0a8');
      }
      for(let i=0;i<13;i++)rect('#edeada4e',i*144,y+208,141,103);
      rect('#533d29',0,y+196,W,12);rect('#fff3cb',0,y+196,W,4);
      rect(down(y-76,84,'#ae855a','#e9cd9c','#ebce9a','#aa7446'),0,y-73,W,76);
      rect('#fff3ae',0,y-60,W,8);
      for(let i=0;i<17;i++)oval('#ffeeb5',i*116,y+24,9,4);
    }
    floor(1034,'#ab8f74','#f2dfbf');
    g.save();cast(12,3,13);
    poly('#1a1612',1149,941,1800,430,1800,518,1249,941);
    poly('#5e6768ae',1149,941,1800,430,1800,348,1149,852);
    poly('#322620',1149,852,1800,348,1800,364,1149,868);g.restore();
    for(let i=0;i<25;i++)rect('#ffefbb',1161+i*27,938-i*21,26,4);
    for(const x of [wide?411:625,wide?1330:1080])rect(steel(x,10),x,0,10,560);
    const w=Math.min(1180,860*ratio);
    reflectedImage(851,1128,w,w/ratio);
    flora(132,978,1.18);flora(1658,1008,1.11);
    panel(851,491,1180,860,-.015,14,'#563d2e');
  }

  function highway(){
    sky(850,'#4674a1','#9ebccd','#fff0d8');
    glow(310,520,380,'#fee9bf9e');
    poly('#617574',0,810,300,716,532,787,805,695,1120,810,W,677,W,1000,0,1000);
    rect(down(831,370,'#617855','#303c32'),0,831,W,370);
    poly('#484b4e',360,838,451,838,1480,H,-300,H);
    for(const x of [370,441])poly('#f0e4c9',x,840,x+2,840,x===370?-110:1400,H,x===370?-126:1380,H);
    for(const d of [7,19,42,88,180,335]){
      poly('#faf2e2',405+d*.50,840+d,406+d*.56,840+d,406+d*.72,840+d*1.32,405+d*.66,840+d*1.32);
    }
    const cx=1120,h=Math.min(665,1170/ratio);
    rect(steel(cx-46,92),cx-46,388,92,608);
    rect('#39444c',cx-114,975,228,35,6);
    rect('#343d46',cx-130,388+h/2,260,42);
    poly('#a1a4a4',455,838,W,1024,W,1060,455,842);
    panel(cx,388,1170,665,0,17,'#30383f');
  }

  function outdoor(){
    sky(800,'#304267','#958c98','#ecaa8b','#eeccab');
    city(960,851,'#526173','#73828e');
    const cx=903, w=Math.min(1340,788*ratio), h=w/ratio;
    const left=cx-w/2-50,right=cx+w/2+50;
    rect('#141f2f',left,-20,w+100,1060);
    const limit=Math.min(W+15,right+373);
    poly('#273745',right,-10,limit,135,limit,950,right,1040);
    for(let i=0;i<13;i++){
      const y=64+i*75;
      poly('#0a1425',right,y,limit,128+y*.79,limit,146+y*.79,right,y+22);
      for(let k=0;k<10;k++){
        if(rnd()<.48)rect(rnd()<.42?'#f2b6659e':'#87c1db65',right+4+k*34,y+11+k*(12-y*.018),22,7);
      }
    }
    for(let k=0;k<36;k++){
      const y=k*29;
      poly('#748d9866',left,y+45,right,y-41,right,y-39,left,y+48);
    }
    for(let x=left+7;x<right;x+=28)rect('#090e1855',x,0,3,1012);
    for(let x=left+15;x<right-50;x+=111){
      rect(down(881,150,'#ad6442','#ebbd86','#81402d'),x,881,98,141);
      rect('#ffbc80',x+8,897,81,5);glow(x+49,967,78,'#f4b771aa');
    }
    floor(1035,'#192436','#101a25');reflectedImage(cx,1054,w,h);
    panel(cx,465,1340,788,-.061,13,'#191f2c');
    for(let i=0;i<24;i++){
      const y=1034+rnd()*120,offset=rnd()*300;
      g.save();cast(13,0,0,i%2?'#e84e36':'#ffcc8c');
      poly(i%2?'#ff5c3a90':'#ffdfab9c',-100,y+offset*.28,1850,y-offset*.38,1850,y-offset*.38+2,-100,y+offset*.28+4);
      g.restore();
    }
    for(const x of [61,1719]){
      rect('#151c2b',x,578,14,495);rect('#101926',x-75,585,164,8);
      for(const n of [-75,88]){
        oval('#fff7c6',x+n,594,26,9);glow(x+n,594,88,'#ffc77aaa');
      }
    }
  }

  function bus(){
    sky(820,'#628890','#d4ceb1','#f1dba5');
    city(949,850,'#b6b5a0','#718489');
    rect('#3b4443',0,866,W,167);
    // Distant city bus, behind the glass shelter.
    rect('#1c7771',-60,571,804,318,27);
    rect('#1e3438',-30,606,750,143,15);
    for(let i=0;i<7;i++)rect('#1b7164',i*106,602,6,157);
    for(const x of [85,611]){oval('#192221',x,871,47);oval('#aaa597',x,871,23)}
    rect('#eeebc2',-10,754,721,8);
    rect('#eeecd6',0,940,W,8);
    floor(986,'#c5b697','#827462');
    for(const a of [85,1648]){
      path('#544732','M'+a+' 937q64 -690 -100 -950',63);
      for(let i=0;i<650;i++){
        const x=a+rnd()*830-400,y=rnd()*566-147;
        if(y<489-Math.abs(a-x)*.6)oval(['#173923','#546531','#73814a','#3c522c','#b5ac6a'][i%5]+ 'ab',x,y,9+rnd()*39,6+rnd()*26);
      }
      for(let i=0;i<280;i++)oval('#334a3825',a+rnd()*571-193,1030+rnd()*167,rnd()*78,rnd()*14);
    }
    rect('#5b82796b',199,131,1383,833);
    for(const x of [199,507,793,1411,1553])rect(across(x,38,'#122523','#455450','#182321'),x,120,39,934);
    poly('#33443d',66,83,1587,0,1698,77,190,162);
    rect(down(98,61,'#536153','#26372e','#142620'),132,94,1565,67);
    rect('#e9e1b9',158,152,1480,5);
    for(const x of [257,716])rect('#17251e',x,881,34,170);
    for(let i=0;i<5;i++)rect(down(743+i*27,26,'#ba8450','#5d3a20'),177,743+i*27,672,24,5);
    rect('#18362f',176,873,739,31);
    const cx=wide?885:1187;
    const w=Math.min(1110,771*ratio);
    rect('#1a2926',cx-w/2+11,824,w-22,222);
    rect('#101c18',cx-w/2-16,1038,w+32,13);
    panel(cx,570,1110,771,-.032,31,'#1f322d');
    if(!wide){
      rect('#efebdb',281,272,181,313);
      rect('#2d614d',281,272,181,74);type('28',296,326,50);
      rect('#27877e',318,372,4,178);
      for(let i=0;i<7;i++){oval('#27877e',320,372+i*29,7);rect('#5f6659',340,368+i*29,65+i%3*16,5)}
    }
  }

  function station(){
    sky(700,'#b0c7ce','#e3e1d7','#9da6a4');
    for(let i=0;i<24;i++)rect('#718484',i*81,0,5,930);
    for(let i=0;i<16;i++)rect('#8a9ca1',0,i*66,W,5);
    // Pin-jointed arches and the station concourse.
    for(let i=0;i<6;i++){
      const a=900+165*i;
      g.save();g.translate(900,740);g.scale(a/900,a/900);
      path('#a2a8a2','M-864 0Q-884 -716 0 -716Q884 -716 864 0',65);
      path('#f9f6e9','M-864 0Q-884 -716 0 -716Q884 -716 864 0',44);
      path('#435157','M-864 0Q-884 -716 0 -716Q884 -716 864 0',15);
      g.restore();
    }
    for(let i=0;i<9;i++){
      rect('#41565a',i*211,644,208,203);
      rect('#1e343e',i*211,587,209,54);type('检票口    '+(i+8),i*211+13,622,25);
    }
    floor(845,'#acb7b6','#e1dacf');
    g.save();
    if(wide)g.scale(.59,.86);
    rect('#162a35',-25,236,635,293,5);
    rect('#203b4d',0,249,607,58);type('列车出发   Departures',46,291,29);
    for(let row=0;row<6;row++){
      const y=340+row*33;
      type('G '+(564+row*49),43,y,24,'#f8c562');
      type('1'+(row+2)+' : '+(18+7*row),197,y,24,'#e7eee5');
      type(row<2?'正在检票':'候车',353,y,22,row<2?'#65d994':'#f8c562');
    }
    g.restore();
    for(let row=0;row<3;row++)for(let i=0;i<12;i++){
      const x=(i-1)*226-60*row,y=789+row*116;
      rect(steel(x+27,9),x+24,y+70,11,71);
      rect(steel(x+127,12),x+127,y+70,11,71);
      rect(down(y,97,'#83938f','#374859'),x,y,186,92,17);
      rect('#bccbc1',x-3,y+75,193,10,4);
    }
    const cx=wide?962:1008;
    rect(across(cx-253,506,'#788585','#bdbfb7','#e4e2da','#849291'),cx-253,0,506,1099);
    rect('#263738',cx-266,1078,532,25);
    reflectedImage(cx,1121,Math.min(891,853*ratio),836);
    panel(cx,565,1050,847,-.027,23);
  }
  function airport(){
    sky(788,'#679fc2','#bfd5db','#ffedd1');
    glow(1229,528,479,'#fff8cfed');
    city(781,21,'#8b9e9d','#adc0ba');
    rect(down(781,259,'#c4c0b3','#ebd9c0','#83847d'),0,781,W,234);
    for(let i=0;i<8;i++)rect('#fffde9',817+i*147,894,83,8);
    // A taxiing aircraft behind the terminal glazing.
    g.save();g.translate(wide?1514:1253,wide?651:691);
    const jetScale=wide? .61 : 1.06;g.scale(jetScale,jetScale);
    for(const x of [-199,216]){
      rect('#3d464b',x,31,8,104);oval('#243038',x+3,132,18);
    }
    poly('#214d68',-268,-41,-410,-215,-356,-215,-162,-31);
    poly('#6296a4',-292,-70,-374,-176,-327,-159,-219,-56);
    poly('#8e9b9f',-80,0,-271,-154,-206,-143,79,0);
    path(down(-65,118,'#faf7eb','#fcfeff','#e0e1df','#7c8b90'),
      'M-481 -48L265 -48Q315 -49 345 -18L395 8Q420 29 342 42L-195 42Q-282 35 -481 -48');
    path('#273c47','M302 -36L325 -33L348 -13L302 -14Z');
    for(let i=0;i<25;i++)rect('#3e5359',-185+i*18,-21,9,13,4);
    poly('#9ca6a5',132,19,-57,12,-388,70,-341,84);
    rect(down(30,57,'#fafafa','#859aa9','#414e52'),24,32,119,61,30);
    oval('#3f5158',128,62,18,28);g.restore();
    for(const x of wide?[24,450,876,1252,1733]:[24,450,876,1302,1728]){
      rect('#29404b',x,0,16,996);
      rect(across(x,22,'#485a63','#cfd7d2','#7d8888'),x+16,0,21,996);
    }
    for(const y of [301,933])rect('#314652',0,y,W,14);
    for(const x of [961,1514])rect('#2a3841',x,0,6,151);
    rect('#24303a',872,116,784,154);
    rect('#f5c838',873,116,224,154);
    type('E08',900,230,87,'#131b23');type('登机口',1151,198,44);type('Boarding gate   ↗',1151,239,26,'#f2cd53');
    floor(992,'#819291','#e9dcc3');
    const cx=wide?610:457;
    const w=Math.min(1081,825*ratio);
    rect('#293741',cx-w/2+15,670,w-30,373);
    for(let x=cx-w/2+35;x<cx+w/2-32;x+=18)rect('#101d21',x,968,6,42,3);
    rect(steel(cx-w/2,w),cx-w/2-7,1033,w+14,21);
    reflectedImage(cx,1094,w,w/ratio);
    panel(cx,561,1081,825,.026,22);
    // Cabin bag at foreground.
    for(const x of [1516,1643]){rect(steel(x,12),x,607,15,208);oval('#111e26',x,1165,17)}
    rect('#162126',1502,598,175,26,12);
    rect(across(1447,254,'#223840','#59707c','#415868','#1b303b'),1447,784,260,371,39);
    for(let x=1480;x<1693;x+=34)rect(across(x,16,'#182933','#263539','#748695'),x,811,16,320,6);
  }
  function rail(){
    sky(862,'#6792a2','#adc7cd','#dfdfcb');
    city(820,232,'#879ca0','#becccd');
    rect('#384143',0,800,W,201);
    for(let i=0;i<13;i++){
      const x=136*i;
      rect('#4b5b5b',x,310,7,448);
    }
    for(const y of [450,469])rect('#3a5057',0,y,W,4);
    // Streamlined train nose, windshield and headlamps.
    g.save();
    if(wide){g.translate(-38,316);g.scale(.67,.67)}
    else g.translate(35,0);
    path(down(483,452,'#cdd7d6','#fffefa','#f1f3eb','#a3b3bb','#35455c'),
      'M-332 490L519 490Q694 497 779 604Q880 690 938 739Q1005 826 864 889Q778 923 498 934H-332Z');
    path('#1f3340','M-305 578L364 577L364 692H-305Z');
    for(let i=0;i<6;i++)rect(down(587,85,'#526369','#324957','#9eabac'),i*133-425,588,108,83,10);
    path(down(493,160,'#53636d','#122735','#47606c'),
      'M414 497Q679 458 798 628Q591 638 524 618Q463 597 414 497');
    path('#e1f2f350','M471 508L550 507L637 601L550 585Z');
    path('#e19733','M-900 731H330Q588 722 854 805Q545 742 372 759H-900Z');
    path('#354863','M-900 763H390Q586 754 800 822Q529 788 396 818H-900Z');
    path('#183244','M646 692Q840 706 880 785Q691 767 646 692');
    oval('#fff8c1',724,730,26,16);glow(724,730,69,'#ffe79da1');
    path('#223744','M-900 898H491Q762 902 909 859Q814 963 272 959H-900Z');
    g.restore();
    poly('#364752',0,0,W,0,W,394,0,157);
    for(let i=0;i<15;i++)poly('#859293',0,13*i,W,210+14*i,W,213+14*i,0,16*i);
    poly('#222c34',0,114,W,330,W,390,0,171);
    poly('#fcf6d7',0,90,W,298,W,311,0,99);
    for(const x of [66,468])rect('#202a35',x,114,6,169);
    rect('#123951',12,233,532,153);
    rect('#f3f9ee',26,245,137,129);
    type('06',39,341,88,'#11354e');type('站台',199,302,40);type('Platform    →',199,351,29);
    floor(951,'#a3aaa7','#566261');
    rect('#ede7d2',0,951,W,7);
    poly('#c49f56',0,1002,W,949,W,974,0,1058);
    for(let i=0;i<140;i++)oval('#f4cb73',i*15,1023-i*.54,5,2.7);
    const cx=wide?1178:1346;
    rect(across(cx-203,406,'#384446','#8e9997','#c2c5b8','#656c6c'),cx-203,0,406,1095);
    rect('#293837',cx-217,1058,434,42);
    panel(cx,561,1064,871,-.047,25);
  }

  g.save();
  try{
    ({phone,elevator,mall,outdoor,highway,station,airport,bus,rail})[scene]();
    // A fine surface texture helps printed and illuminated surfaces read at small scale.
    const image=g.getImageData(0,0,W,H),pixels=image.data;
    for(let i=0;i<pixels.length;i+=4){
      const v=(rnd()+rnd()-1)*11;
      pixels[i]+=v;pixels[i+1]+=v;pixels[i+2]+=v;
    }
    g.putImageData(image,0,0);
  } finally {g.restore()}
}
