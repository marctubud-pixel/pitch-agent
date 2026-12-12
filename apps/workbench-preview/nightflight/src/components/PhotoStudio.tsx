import {useEffect,useMemo,useRef,useState} from 'react';
import {api} from '../live';
import {B,message,type Target} from './brainstormTypes';
import {BrainstormDialog} from './BrainstormDialog';
import {sceneNames,type Scene} from './brainstormCanvas';
import {PhotoCorners} from './PhotoCorners';
import {PhotoMask,maskAlpha,type Stroke} from './PhotoMask';
import {boxFaces,lid,panelNames,type Panels,availableScenes,generatedBlob,included,loadPlate,proof,readFile,type Original,type Plate} from './photoAssets';
import {fullFrame,type Form,type Panel,type PrintRecord,type PhotoProof,type Quad} from './photoPrint';
import './PhotoStudio.css';

type Props={
  close:()=>void; source?:Original; initial?:Target; initialForm?:Form; allowed?:Scene[]; suggested?:Scene;
  approved?:Partial<Record<Scene,PhotoProof>>;
  add?:(scene:Scene,result:PhotoProof)=>void;
};
type Tab='result'|'source'|'plate'|'mask';
type Face='front'|Panel;
type Setup={plate:Plate;surface:Quad;edges:Quad;strokes:Stroke[];editing:boolean};
const formNames={pouch:'自立袋',bottle:'瓶身',box:'礼盒'};
const templateNames={pouch:'手提自立袋',bottle:'手持瓶',box:'桌面礼盒'};
const accept='image/png,image/jpeg,image/webp';
function initialPrint(img:Original):Quad {
  // A horizontal product photograph usually includes props. Show a suggested
  // face for confirmation instead of printing the entire photograph on a bag.
  const half=.32*img.height/img.width;
  return [[.5-half,.16],[.5+half,.16],[.5+half,.93],[.5-half,.93]];
}
function useUrl(blob?:Blob){
  const [url,set]=useState<{blob:Blob;url:string}>();
  useEffect(()=>{
    if(!blob)return;
    const u=URL.createObjectURL(blob);
    set({blob,url:u});
    return ()=>URL.revokeObjectURL(u);
  },[blob]);
  return url&&url.blob===blob?url.url:undefined;
}

export default function PhotoStudio({close,source,initial='kv',initialForm='pouch',allowed,suggested,approved,add}:Props){
  const [target,setTarget]=useState<Target>(initial);
  const options=allowed??availableScenes[target];
  const [form,setForm]=useState<Form>(initialForm);
  const preset=included(target,form),pack=target==='packaging',box=pack&&form==='box',bottle=pack&&form==='bottle';
  const [face,setFace]=useState<Face>('front'),[panels,setPanels]=useState<Panels>({});
  const [edges,hinge]=useState<Quad>(()=>lid(false)),[strokes,paint]=useState<Stroke[]>([]);
  const [angle,turn]=useState(130),[photograph,setPhoto]=useState(!!source&&bottle);
  const extra=face!=='front'?panels[face]:undefined;
  const extraInput=useRef<HTMLInputElement>(null);
  const [scene,setScene]=useState<Scene>(()=>suggested&&options.includes(suggested)?suggested:options.includes(preset)?preset:options[0]);
  const [art,setArt]=useState<Original|undefined>(source);
  const [plate,setPlate]=useState<Plate>();
  const cache=useRef(new Map<string,Setup>());
  const selections=useRef(new Map<Form|'kv',Quad>());
  const cropAtStart=pack&&!box&&source&&source.width>source.height;
  const [print,select]=useState<Quad>(()=>cropAtStart?initialPrint(source):fullFrame()),[surface,align]=useState<Quad>(fullFrame);
  const [tab,view]=useState<Tab>(cropAtStart||photograph?'source':'result'),[light,reflect]=useState(true);
  const [busy,wait]=useState(''),[error,fail]=useState(''),[issue,warn]=useState('');
  const [generate,ask]=useState(false),[description,describe]=useState('');
  const [output,ready]=useState<Awaited<ReturnType<typeof proof>>>();
  const request=useRef<AbortController|null>(null),artInput=useRef<HTMLInputElement>(null),plateInput=useRef<HTMLInputElement>(null);
  const mask=useMemo(()=>{
    if(!plate||(!plate.grip&&!strokes.length))return;
    const data=maskAlpha(plate.width,plate.height,strokes,plate.grip);
    let pixels=0;
    for(const alpha of data)if(alpha)pixels++;
    return {data,stats:{preset:!!plate.grip,edits:strokes.length,pixels}};
  },[plate,strokes]);
  const record=useMemo<PrintRecord|undefined>(()=>{
    if(!art||!plate||plate.scene!==scene)return;
    const faces=boxFaces(edges,surface);
    return {
      target,source:print,surface,plate:plate.kind,sourceSha256:art.hash,plateSha256:plate.hash,light,
      curved:pack&&form==='pouch'&&plate.kind==='included'&&surface===plate.initial,
      form:pack?form:undefined,foreground:mask?.stats,
      ...(bottle?{angle,photograph}:{}),
      ...(box?{panels: (['right','top'] as const).flatMap(key=>{
        const panel=panels[key];
        return panel?[{face:key,sourceSha256:panel.art.hash,source:panel.source,surface:faces[key]}]:[];
      })}:{}),
    };
  },[art,plate,print,surface,target,scene,light,pack,form,panels,edges,mask,bottle,box,angle,photograph]);
  const active=face==='front'?art:extra?.art;
  const region=face==='front'?print:extra?.source??fullFrame();
  const plane=face==='front'?surface:boxFaces(edges,surface)[face];
  function setRegion(q:Quad){
    if(face==='front')select(q);
    else if(extra)setPanels({...panels,[face]:{...extra,source:q}});
  }
  function setPlane(q:Quad){
    if(face==='front')align(q);
    else if(face==='top'){
      hinge([q[0],q[1],edges[2]]);align([q[3],q[2],surface[2],surface[3]]);
    }else{
      hinge([edges[0],q[1],q[2]]);align([surface[0],q[0],q[3],surface[3]]);
    }
  }
  const current=output?.result.record===record?output:undefined;
  const artUrl=useUrl(active?.blob),plateUrl=useUrl(plate?.blob),imageUrl=useUrl(current?.result.blob);
  const pending=!!busy;
  const editing=tab!=='result';

  useEffect(()=>()=>{
    request.current?.abort();request.current=null;
  },[]);
  useEffect(()=>{
    ready(undefined);warn('');
    if(!record||!art||!plate||editing)return;
    const token=new AbortController();
    proof(art,plate,record,token.signal,panels,mask?.data).then(value=>{
      if(!token.signal.aborted)ready(value);
    }).catch(e=>{if(!token.signal.aborted)warn(message(e))});
    return ()=>token.abort();
  },[record,art,plate,editing,panels,mask]);

  async function run(title:string,work:(signal:AbortSignal)=>Promise<()=>void>){
    if(request.current)return;
    const c=new AbortController();request.current=c;
    wait(title);fail('');
    try{const apply=await work(c.signal);if(!c.signal.aborted)apply()}
    catch(e){if(!c.signal.aborted)fail(message(e))}
    finally{if(request.current===c){request.current=null;wait('')}}
  }
  function install(p:Plate){
    setPlate(p);align(p.initial);hinge(lid(p.kind==='included'));paint([]);setFace('front');
    // A suggested crop is never approved by the asynchronous template load.
    view(v=>p.kind!=='included'?'plate':v==='source'&&face==='front'?'source':'result');ask(false);
  }
  function useTemplate(t:Target=target,s:Scene=scene,f:Form=form){
    return run('载入底图…',async()=>{const p=await loadPlate(t,s,'included',undefined,f);return ()=>install(p)});
  }
  useEffect(()=>{
    if(scene===preset)void useTemplate();
  },[]);
  function choose(next:Scene,t:Target,f:Form=form){
    if(target!==t||form!==f){
      selections.current.set(pack?form:'kv',print);
      select(selections.current.get(t==='kv'?'kv':f)??fullFrame());
    }
    const key=(type:Target,shape:Form,s:Scene)=>(type==='kv'?'kv':shape)+'/'+s;
    if(plate)cache.current.set(key(target,form,scene),{plate,surface,edges,strokes,editing:tab==='plate'});
    const id=key(t,f,next),saved=cache.current.get(id);
    cache.current.delete(id);
    setTarget(t);setScene(next);setForm(f);setFace('front');setPlate(saved?.plate);
    view(saved?.editing?'plate':'result');ask(false);fail('');
    paint(saved?.strokes??[]);hinge(saved?.edges??lid(false));
    if(saved)align(saved.surface);
    else if(next===included(t,f))void useTemplate(t,next,f);
  }
  function file(kind:'art'|'plate'|'extra',f?:File){
    if(!f)return;
    void run('正在读取…',async()=>{
      if(kind==='extra'&&face!=='front'){
        const img=await readFile(f);
        return ()=>{setPanels({...panels,[face]:{art:img,source:fullFrame()}});view('result')};
      }
      if(kind==='art'){
        const img=await readFile(f);
        const needsCrop=pack&&img.width>img.height&&!box;
        return ()=>{
          selections.current.clear();setArt(img);setPanels({});setFace('front');
          select(needsCrop?initialPrint(img):fullFrame());view(needsCrop||(bottle&&photograph)?'source':'result');
        };
      }
      const img=await loadPlate(target,scene,'imported',f,form);
      return ()=>install(img);
    });
  }
  function create(){
    void run('正在生成 1 张空白底图…',async signal=>{
      const {dataUrl}=await api<{dataUrl:string}>(B+'/photo-scene',{target,scene,description,confirm:true,...(pack?{form}:{})},signal);
      const img=await loadPlate(target,scene,'generated',generatedBlob(dataUrl),form);
      return ()=>install(img);
    });
  }
  function crop(){
    if(face==='front'&&!box&&art&&art.width>art.height&&print[0][0]===0&&print[2][0]===1){
      select(initialPrint(art));
    }
    view('source');
  }
  const previewError=error||issue;
  return <BrainstormDialog title="摄影样机" kind="pf-studio" close={close}>
    <div className="pf-grid">
      <section className="pf-stage">
        <div className="bs-line"><strong>{tab==='mask'?'画出要保留的前景':tab==='plate'?'校准底图'+(box?' · '+panelNames[face]:''):tab==='source'?bottle&&photograph?'框选瓶身标签，避开瓶盖和背景':'框选原稿'+panelNames[face]:sceneNames[scene]}</strong>
          {plate&&<small>{plate.width} × {plate.height} px</small>}</div>
        <div className="pf-view">
          {tab==='mask'&&plateUrl?<PhotoMask url={plateUrl} initial={plate?.grip} strokes={strokes} onChange={paint}/>:
            tab==='source'&&artUrl?<PhotoCorners label="原稿" url={artUrl} points={region} onChange={setRegion}/>:
            tab==='plate'&&plateUrl?<PhotoCorners label="底图" url={plateUrl} points={plane} onChange={setPlane}/>:
            imageUrl?<img src={imageUrl} alt="摄影样机预览"/>:
            plateUrl&&!art?<img src={plateUrl} alt="空白摄影底图"/>:
            <span>{busy||previewError||(plate?'正在贴合原稿…':'生成或导入一张空白底图')}</span>}
        </div>
        {editing?<div className="bs-line pf-edit">
          {tab==='mask'?<small>标记处保留底图，适合遮在包装前的手指或提绳。</small>:
          <button className="link-btn" disabled={pending} onClick={()=>{
            if(tab==='source')setRegion(fullFrame());
            else if(plate){align(plate.initial);hinge(lid(plate.kind==='included'))}
          }}>{tab==='source'?'使用整张原稿':box?'重置三面位置':'重置四角'}</button>}
          <button className="btn btn-dark" disabled={pending} onClick={()=>view('result')}>查看合成</button>
        </div>:<p className="bs-muted">{!art?'选择设计原稿，底图中的留白区域将用于贴图。':
          !plate?'选用无文字、无遮挡的平面作为贴合区域。':
          current&&current.fill<.94?'两幅比例不同，已完整保留所选设计。可校准底图，缩小留白。':
          box?'按所选四角铺满每个盒面。请用对应比例的展开稿，未指定的面保留空白。':
          bottle?'瓶身照片请框选标签区域，避开瓶盖、瓶底与背景。':
          pack?'商品照片请框选袋面，避开封口、侧边与背景。':'原稿完整贴入灯箱或屏幕，标题和品牌直接取自原文件。'}</p>}
      </section>
      <aside className="pf-tools">
        <fieldset disabled={pending}>
          <div className="bs-line"><h3>设计原稿</h3>
          {!source&&<div className="bs-toggle">{(['kv','packaging'] as const).map(t=>
            <button key={t} aria-pressed={target===t} onClick={()=>{if(t!==target)choose(included(t,form),t)}}>{t==='kv'?'KV':'包装'}</button>)}</div>}</div>
          {pack&&<div className="bs-line"><span>包装形态</span><div className="bs-toggle">
            {(['pouch','bottle','box'] as const).map(f=><button key={f} aria-pressed={form===f} onClick={()=>{
              if(f===form)return;
              const s=included(target,f);
              choose(options.includes(s)?s:scene,target,f);
            }}>{formNames[f]}</button>)}
          </div></div>}
          {box&&<div className="bs-line"><span>贴图面</span><div className="bs-toggle">
            {(['front','right','top'] as const).map(f=><button key={f} disabled={!art&&f!=='front'} aria-pressed={face===f}
              onClick={()=>{setFace(f);view('result')}}>{panelNames[f]}</button>)}
          </div></div>}
          {artUrl&&active&&<div className="pf-original"><img src={artUrl} alt="设计原图"/><div>
            {box?panelNames[face]+' · ':''}原稿已锁定<br/><small>{active.width} × {active.height} px</small></div></div>}
          <div className="bs-row">
            {face==='front'?<>
              {!source&&<button className="bs-outline" onClick={()=>artInput.current?.click()}>{art?'更换原稿':'导入原稿'}</button>}
              {art&&pack&&<button className="bs-outline" onClick={crop}>框选正面</button>}
            </>:<>
              <button className="bs-outline" onClick={()=>extraInput.current?.click()}>{extra?'更换':'导入'}{panelNames[face]}稿</button>
              {extra?<><button className="bs-outline" onClick={crop}>框选{panelNames[face]}</button>
                <button className="link-btn" onClick={()=>{setPanels({...panels,[face]:undefined});view('result')}}>留白</button></>:
                <button className="bs-outline" disabled={!art} onClick={()=>{
                  if(art){setPanels({...panels,[face]:{art,source:fullFrame()}});view('source')}
                }}>从正面稿框选</button>}
            </>}
          </div>
          {face==='front'&&!source&&(panels.right||panels.top)&&<small>更换原稿会同时清空礼盒右侧与顶面。</small>}
          {!source&&<input hidden aria-label="导入原稿" type="file" ref={artInput} accept={accept} onChange={e=>{file('art',e.target.files?.[0]);e.target.value=''}}/>}
          {box&&<input hidden aria-label="导入盒面稿" type="file" ref={extraInput} accept={accept} onChange={e=>{file('extra',e.target.files?.[0]);e.target.value=''}}/>}
          {bottle&&<div className="pf-curve">
            <div className="bs-line"><span>原稿类型</span><div className="bs-toggle">
              {[false,true].map(x=><button key={String(x)} aria-pressed={photograph===x} onClick={()=>{
                setPhoto(x);
                if(x&&art)crop();
                if(!x&&tab==='source')view('result');
              }}>{x?'瓶身照片':'平面标签'}</button>)}
            </div></div>
            <label>可见角度<input type="range" min="30" max="165" step="5" value={angle} onChange={e=>turn(Number(e.target.value))}/><output>{angle}°</output></label>
          </div>}
          <div className="pf-rule bs-line"><h3>摄影底图</h3>
            <select aria-label="摄影场景" value={scene} onChange={e=>choose(e.target.value as Scene,target)}>
              {options.map(s=><option key={s} value={s}>{sceneNames[s]}</option>)}
            </select></div>
          {plate&&<div className="bs-line pf-meta">
            <span>{plate.kind==='included'?(pack?'内置 · '+templateNames[form]:'内置 · 站台灯箱'):plate.kind==='generated'?'AI 生成':'本机导入'}</span>
            <button className="link-btn" onClick={()=>view('plate')}>校准底图</button></div>}
          <div className="bs-row">
            <button className="bs-outline" aria-expanded={generate} onClick={()=>ask(!generate)}>AI 生成底图</button>
            <button className="bs-outline" onClick={()=>plateInput.current?.click()}>导入底图</button>
            {scene===preset&&plate?.kind!=='included'&&<button className="link-btn" onClick={()=>useTemplate()}>用内置底图</button>}
          </div>
          <input hidden aria-label="导入底图" type="file" ref={plateInput} accept={accept} onChange={e=>{file('plate',e.target.files?.[0]);e.target.value=''}}/>
          {generate&&<div className="pf-generate">
            <textarea rows={2} maxLength={240} aria-label="场景补充" value={description} onChange={e=>describe(e.target.value)}
              placeholder={box?'选填，例如茶室桌面，展示礼盒正面、右侧和顶面':bottle?'选填，例如树荫下，手握一瓶冷饮':pack?'选填，例如年轻顾客手提一袋猫粮，午后街头':'选填，例如傍晚的出发大厅，暖光'} />
            <small>只发送场景类型和补充文字，使用已配置的生图模型，可能消耗额度。请勿填写客户隐私。</small>
            <button className="bs-active" onClick={create}>确认生成 1 张</button>
          </div>}
          {plateUrl&&plate&&plate.kind==='generated'&&<a className="pf-save" href={plateUrl} download={'空白底图-'+sceneNames[scene]+'.'+plate.blob.type.slice(6)}>下载空白底图</a>}
          <div className="pf-rule bs-line"><h3>贴合方式</h3>
            <div className="bs-toggle">{[true,false].map(flag=><button key={String(flag)} aria-pressed={flag===light} onClick={()=>reflect(flag)}>{flag?'保留光影':'原稿色彩'}</button>)}</div>
          </div>
          {plate&&<div className="bs-line pf-meta"><button className="bs-outline" onClick={()=>view('mask')}>编辑遮挡</button>
            <span>{mask?.stats.pixels?(strokes.length?'已保留前景':'已保护手指'):'可保留手指、提绳'}</span></div>}
          <small>{tab==='mask'?'涂抹或擦除后可撤销。':editing&&box?'拖动四角或用方向键微调。相邻盒面共享折边。':editing?'拖动四角或用方向键微调。将选区放在可见正面，避开手指和外框。':
            '本机直接贴入原稿，不用 AI 重画设计。可切换原稿色彩核对图案。'}</small>
        </fieldset>
      </aside>
    </div>
    <div className="pf-bottom bs-line">
      <div aria-live="polite">{busy||<span className={previewError?'bs-warning':'bs-muted'}>{previewError||
        (editing?'校准后点击「查看合成」。':current?(add?'请在关闭前下载或加入交付包。':'已锁定设计 · 关闭前请下载 PNG。'):'支持 PNG、JPEG、WebP')}</span>}</div>
      <div className="bs-row">
        {pending?<button onClick={()=>{request.current?.abort();wait('');request.current=null}}>取消</button>:
          <>{imageUrl&&<a className={'btn '+(add?'':'btn-dark')} href={imageUrl} download={'摄影样机-'+sceneNames[scene]+'.png'}>下载 PNG</a>}
          {add&&<button className="btn btn-dark" disabled={!current||!imageUrl} onClick={()=>current&&add(scene,current.result)}>{approved?.[scene]?'替换同场景摄影稿':'加入交付包'}</button>}</>}
      </div>
    </div>
  </BrainstormDialog>;
}
