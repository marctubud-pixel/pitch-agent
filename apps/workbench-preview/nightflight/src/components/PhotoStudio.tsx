import {useEffect,useMemo,useRef,useState} from 'react';
import {api} from '../live';
import {B,message,type Target} from './brainstormTypes';
import {BrainstormDialog} from './BrainstormDialog';
import {sceneNames,type Scene} from './brainstormCanvas';
import {PhotoCorners} from './PhotoCorners';
import {availableScenes,generatedBlob,included,loadPlate,proof,readFile,type Original,type Plate} from './photoAssets';
import {fullFrame,type PhotoProof,type Quad} from './photoPrint';
import './PhotoStudio.css';

type Props={
  close:()=>void; source?:Original; initial?:Target; allowed?:Scene[]; suggested?:Scene;
  approved?:Partial<Record<Scene,PhotoProof>>;
  add?:(scene:Scene,result:PhotoProof)=>void;
};
type Tab='result'|'source'|'plate';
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

export default function PhotoStudio({close,source,initial='kv',allowed,suggested,approved,add}:Props){
  const [target,setTarget]=useState<Target>(initial);
  const options=allowed??availableScenes[target];
  const preset=included[target],pack=target==='packaging';
  const [scene,setScene]=useState<Scene>(()=>suggested&&options.includes(suggested)?suggested:options.includes(preset)?preset:options[0]);
  const [art,setArt]=useState<Original|undefined>(source);
  const [plate,setPlate]=useState<Plate>();
  const cache=useRef(new Map<Scene,{plate:Plate;surface:Quad;editing:boolean}>());
  const [print,select]=useState<Quad>(()=>pack&&source&&source.width>source.height?initialPrint(source):fullFrame()),[surface,align]=useState<Quad>(fullFrame);
  const [tab,view]=useState<Tab>(pack&&source&&source.width>source.height?'source':'result'),[light,reflect]=useState(true);
  const [busy,wait]=useState(''),[error,fail]=useState(''),[issue,warn]=useState('');
  const [generate,ask]=useState(false),[description,describe]=useState('');
  const [output,ready]=useState<Awaited<ReturnType<typeof proof>>>();
  const request=useRef<AbortController|null>(null),artInput=useRef<HTMLInputElement>(null),plateInput=useRef<HTMLInputElement>(null);
  const record=useMemo(()=>art&&plate&&plate.scene===scene?{
    target,source:print,surface,plate:plate.kind,sourceSha256:art.hash,plateSha256:plate.hash,light,
    curved:pack&&plate.kind==='included'&&surface===plate.initial,
  }:undefined,[art,plate,print,surface,target,scene,light,pack]);
  const current=output?.result.record===record?output:undefined;
  const artUrl=useUrl(art?.blob),plateUrl=useUrl(plate?.blob),imageUrl=useUrl(current?.result.blob);
  const pending=!!busy;
  const editing=tab!=='result';

  useEffect(()=>()=>{
    request.current?.abort();request.current=null;
  },[]);
  useEffect(()=>{
    ready(undefined);warn('');
    if(!record||!art||!plate||editing)return;
    const token=new AbortController();
    proof(art,plate,record,token.signal).then(value=>{
      if(!token.signal.aborted)ready(value);
    }).catch(e=>{if(!token.signal.aborted)warn(message(e))});
    return ()=>token.abort();
  },[record,art,plate,editing]);

  async function run(title:string,work:(signal:AbortSignal)=>Promise<()=>void>){
    if(request.current)return;
    const c=new AbortController();request.current=c;
    wait(title);fail('');
    try{const apply=await work(c.signal);if(!c.signal.aborted)apply()}
    catch(e){if(!c.signal.aborted)fail(message(e))}
    finally{if(request.current===c){request.current=null;wait('')}}
  }
  function install(p:Plate){
    cache.current.delete(p.scene);setPlate(p);align(p.initial);view(v=>p.kind==='included'?v:'plate');ask(false);
  }
  function useTemplate(t:Target=target,s:Scene=scene){
    return run('载入底图…',async()=>{const p=await loadPlate(t,s,'included');return ()=>install(p)});
  }
  useEffect(()=>{
    if(scene===preset)void useTemplate();
  },[]);
  function choose(scene:Scene,t:Target){
    if(plate)cache.current.set(plate.scene,{plate,surface,editing:tab==='plate'});
    const saved=cache.current.get(scene);
    setTarget(t);setScene(scene);setPlate(saved?.plate);view(saved?.editing?'plate':'result');ask(false);fail('');
    if(saved)align(saved.surface);
    else if(scene===included[t])void useTemplate(t,scene);
  }
  function file(kind:'art'|'plate',f?:File){
    if(!f)return;
    void run('正在读取…',async()=>{
      if(kind==='art'){
        const img=await readFile(f);
        const needsCrop=pack&&img.width>img.height;
        return ()=>{setArt(img);select(needsCrop?initialPrint(img):fullFrame());view(needsCrop?'source':'result')};
      }
      const img=await loadPlate(target,scene,'imported',f);
      return ()=>install(img);
    });
  }
  function create(){
    void run('正在生成 1 张空白底图…',async signal=>{
      const {dataUrl}=await api<{dataUrl:string}>(B+'/photo-scene',{target,scene,description,confirm:true},signal);
      const img=await loadPlate(target,scene,'generated',generatedBlob(dataUrl));
      return ()=>install(img);
    });
  }
  function crop(){
    if(art&&art.width>art.height&&print[0][0]===0&&print[2][0]===1){
      select(initialPrint(art));
    }
    view('source');
  }
  const previewError=error||issue;
  return <BrainstormDialog title="摄影样机" kind="pf-studio" close={close}>
    <div className="pf-grid">
      <section className="pf-stage">
        <div className="bs-line"><strong>{tab==='plate'?'校准底图':tab==='source'?'框选原稿正面':sceneNames[scene]}</strong>
          {plate&&<small>{plate.width} × {plate.height} px</small>}</div>
        <div className="pf-view">
          {tab==='source'&&artUrl?<PhotoCorners label="原稿" url={artUrl} points={print} onChange={select}/>:
            tab==='plate'&&plateUrl?<PhotoCorners label="底图" url={plateUrl} points={surface} onChange={align}/>:
            imageUrl?<img src={imageUrl} alt="摄影样机预览"/>:
            plateUrl&&!art?<img src={plateUrl} alt="空白摄影底图"/>:
            <span>{busy||previewError||(plate?'正在贴合原稿…':'生成或导入一张空白底图')}</span>}
        </div>
        {editing?<div className="bs-line pf-edit">
          <button className="link-btn" disabled={pending} onClick={()=>tab==='source'?select(fullFrame()):plate&&align(plate.initial)}>{tab==='source'?'使用整张原稿':'重置四角'}</button>
          <button className="btn btn-dark" disabled={pending} onClick={()=>view('result')}>查看合成</button>
        </div>:<p className="bs-muted">{!art?'选择设计原稿，底图中的留白区域将用于贴图。':
          !plate?'选用无文字、无遮挡的平面作为贴合区域。':
          current&&current.fill<.94?'两幅比例不同，已完整保留所选设计。可校准底图，缩小留白。':
          pack?'商品照片请框选袋面，避开封口、侧边与背景。':'原稿完整贴入灯箱或屏幕，标题和品牌直接取自原文件。'}</p>}
      </section>
      <aside className="pf-tools">
        <fieldset disabled={pending}>
          <div className="bs-line"><h3>设计原稿</h3>
          {!source&&<div className="bs-toggle">{(['kv','packaging'] as const).map(t=>
            <button key={t} aria-pressed={target===t} onClick={()=>{if(t!==target){select(fullFrame());choose(included[t],t)}}}>{t==='kv'?'KV':'包装'}</button>)}</div>}</div>
          {artUrl&&art&&<div className="pf-original"><img src={artUrl} alt="设计原图"/><div>原稿已锁定<br/><small>{art.width} × {art.height} px</small></div></div>}
          <div className="bs-row">
            {!source&&<button className="bs-outline" onClick={()=>artInput.current?.click()}>{art?'更换原稿':'导入原稿'}</button>}
            {art&&pack&&<button className="bs-outline" onClick={crop}>框选正面</button>}
          </div>
          {!source&&<input hidden aria-label="导入原稿" type="file" ref={artInput} accept={accept} onChange={e=>{file('art',e.target.files?.[0]);e.target.value=''}}/>}
          <div className="pf-rule bs-line"><h3>摄影底图</h3>
            <select aria-label="摄影场景" value={scene} onChange={e=>choose(e.target.value as Scene,target)}>
              {options.map(s=><option key={s} value={s}>{sceneNames[s]}</option>)}
            </select></div>
          {plate&&<div className="bs-line pf-meta">
            <span>{plate.kind==='included'?(pack?'内置 · 手提自立袋':'内置 · 站台灯箱'):plate.kind==='generated'?'AI 生成':'本机导入'}</span>
            <button className="link-btn" onClick={()=>view('plate')}>校准底图</button></div>}
          <div className="bs-row">
            <button className="bs-outline" aria-expanded={generate} onClick={()=>ask(!generate)}>AI 生成底图</button>
            <button className="bs-outline" onClick={()=>plateInput.current?.click()}>导入底图</button>
            {scene===preset&&plate?.kind!=='included'&&<button className="link-btn" onClick={()=>useTemplate()}>用内置底图</button>}
          </div>
          <input hidden aria-label="导入底图" type="file" ref={plateInput} accept={accept} onChange={e=>{file('plate',e.target.files?.[0]);e.target.value=''}}/>
          {generate&&<div className="pf-generate">
            <textarea rows={2} maxLength={240} aria-label="场景补充" value={description} onChange={e=>describe(e.target.value)}
              placeholder={pack?'选填，例如年轻顾客手提一袋猫粮，午后街头':'选填，例如傍晚的出发大厅，暖光'} />
            <small>只发送场景类型和补充文字，使用已配置的生图模型，可能消耗额度。请勿填写客户隐私。</small>
            <button className="bs-active" onClick={create}>确认生成 1 张</button>
          </div>}
          {plateUrl&&plate&&plate.kind==='generated'&&<a className="pf-save" href={plateUrl} download={'空白底图-'+sceneNames[scene]+'.'+plate.blob.type.slice(6)}>下载空白底图</a>}
          <div className="pf-rule bs-line"><h3>贴合方式</h3>
            <div className="bs-toggle">{[true,false].map(flag=><button key={String(flag)} aria-pressed={flag===light} onClick={()=>reflect(flag)}>{flag?'保留光影':'原稿色彩'}</button>)}</div>
          </div>
          <small>{editing?'拖动四角或用方向键微调。将选区放在可见正面，避开手指和外框。':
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
