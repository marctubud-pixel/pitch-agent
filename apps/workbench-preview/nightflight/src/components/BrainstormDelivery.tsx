import { useEffect, useMemo, useRef, useState } from 'react';
import { BrainstormDialog } from './BrainstormDialog';
import { message } from './brainstormTypes';
import { renderDesign,sceneNames,type Scene } from './brainstormCanvas';
import {
  buildDelivery, pendingPhotos, dimensions, duplicates, finishes, formatMB, localAsset, maxCount, outputLabel,
  presets, readSources, sizeError, withImage, deliveryPlan, planError, profileOptions, sceneProfiles,
  type Choices,type Profile,type Photos,
  type Entry, type Finish, type Output, type Source
} from './brainstormArchive';
import './BrainstormDelivery.css';
import type {PhotoProof} from './photoPrint';
import PhotoStudio from './PhotoStudio';

function thumb(url?:string){
  try{return localAsset(url||'')}catch{return undefined}
}
const defaults:Output[]=[{width:1080,height:1920},{width:1920,height:1080},{width:1080,height:1080}];

export default function BrainstormDelivery({entries,close}:{entries:Entry[];close:()=>void}) {
  const [chosen,choose]=useState(()=>entries.slice(0,maxCount));
  const [inputs,loaded]=useState<Source[]>([]);
  const [failed,fail]=useState(''),[attempt,refresh]=useState(0);
  const [sizes,setSizes]=useState(defaults);
  const [choices,configure]=useState<Choices>({});
  const [studio,openStudio]=useState(false);
  const [closing,confirmClose]=useState<string[]>([]);
  const downloaded=useRef(new WeakSet<PhotoProof>());
  const [photos,attach]=useState<Photos>({});
  const plan=useMemo(()=>deliveryPlan(chosen,sizes,choices,photos),[chosen,sizes,choices,photos]);
  const [width,W]=useState(''),[height,H]=useState('');
  const [format,setFormat]=useState<Finish>('tone');
  const [selected,focus]=useState(entries[0]?.n);
  const [view,show]=useState('');
  const [progress,count]=useState<number|null>(null);
  const [download,ready]=useState<{url:string;size:number;packed:PhotoProof[]}>();
  const [layout,describe]=useState('');
  const [previewError,previewFail]=useState('');
  const controller=useRef<AbortController|undefined>(undefined);
  const canvas=useRef<HTMLCanvasElement>(null);
  const source=inputs.find(s=>s.n===selected)||inputs[0];
  const index=Math.max(0,chosen.findIndex(e=>e.n===selected));
  const current=plan[index];
  const outputs=current?.outputs ?? sizes;
  const active=outputs.find(o=>outputLabel(o)===view) ?? (view==='原图'?undefined:outputs.find(o=>o.scene));
  const group=current?plan.filter(p=>p.key===current.key):[];
  const running=progress!==null;
  const total=plan.reduce((n,item)=>n+item.outputs.length+1,0);
  const errors=planError(plan);
  const repeats=useMemo(()=>duplicates(inputs),[inputs]);
  const custom={width:Number(width),height:Number(height)};
  const invalid=sizeError(custom);
  const unsafe=!!(width||height);
  const label=active?outputLabel(active):'原图';
  const originalCount=entries.length;
  useEffect(()=>{
    const request=new AbortController();
    loaded([]);fail('');ready(undefined);
    if(chosen.length)readSources(chosen,request.signal)
      .then(items=>{if(!request.signal.aborted)loaded(items)})
      .catch(e=>{if(!request.signal.aborted)fail(message(e))});
    return ()=>request.abort();
  },[chosen,attempt]);
  useEffect(()=>{
    previewFail('');describe('');
    const node=canvas.current;
    if(!node||!source)return;
    let alive=true;
    withImage(active?.photo?.blob??source.blob,img=>{
      if(!alive)return;
      // Render detached, just like the ZIP, so surrounding styles and font
      // metrics cannot change the preview.
      const proof=document.createElement('canvas');
      try{
        if(active?.photo){
          proof.width=img.naturalWidth;proof.height=img.naturalHeight;
          proof.getContext('2d')!.drawImage(img,0,0);
        }else describe(renderDesign(proof,img,active||source,active?format:'mat',source)||'');
        node.width=proof.width;node.height=proof.height;
        const g=node.getContext('2d',{alpha:false});
        if(!g)throw Error('无法预览，请缩小尺寸。');
        g.drawImage(proof,0,0);
      }finally{proof.width=proof.height=1}
    }).catch(e=>{if(alive)previewFail(message(e))});
    return ()=>{alive=false;node.width=node.height=1};
  },[source,active,format]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>()=>{if(download)URL.revokeObjectURL(download.url)},[download]);
  function invalidate(){ready(undefined);if(inputs.length)fail('')}
  function toggle(output:Output){
    const name=outputLabel(output);
    if(sizes.some(o=>outputLabel(o)===name)){
      setSizes(sizes.filter(o=>outputLabel(o)!==name));
      if(view===name)show('原图');
    }else{setSizes([...sizes,output]);show(name)}
    invalidate();
  }
  function changeProfile(value:string){
    if(!current)return;
    const choice=value?{profile:value as Profile}:{};
    configure({...choices,[current.key]:choice});
    show('');invalidate();
  }
  function toggleScene(scene:Scene){
    if(!current)return;
    const {key,picks:selected}=current;
    const off=selected.includes(scene);
    const picks=off?selected.filter(x=>x!==scene):[...selected,scene];
    configure({...choices,[key]:{...choices[key],picks}});
    if(!off)show(sceneNames[scene]);
    else if(active?.scene===scene)show('');
    invalidate();
  }
  function drop(scene:Scene){
    if(!source||!current)return;
    const other={...photos[source.n]};
    delete other[scene];attach({...photos,[source.n]:other});
    show('');invalidate();
  }
  function add(){
    if(invalid)return;
    const name=outputLabel(custom);
    if(outputs.some(o=>outputLabel(o)===name))show(name);
    else toggle(custom);
    W('');H('');
  }
  const blocked=running||!!errors||!!previewError||unsafe||inputs.length!==chosen.length;
  async function pack(){
    if(blocked||controller.current)return;
    const request=new AbortController();controller.current=request;
    count(0);invalidate();
    try {
      const {blob,packed}=await buildDelivery(inputs,sizes,format,request.signal,count,choices,photos);
      if(!request.signal.aborted)ready({url:URL.createObjectURL(blob),size:blob.size,packed});
    }catch(e){if(!request.signal.aborted)fail(message(e))}
    finally{controller.current=undefined;count(null)}
  }
  function dismiss(){
    const pending=pendingPhotos(photos,downloaded.current);
    if(pending.length){confirmClose(pending);return}
    controller.current?.abort();close();
  }
  function option(o:Output,text:string){
    return <label key={outputLabel(o)}><input type="checkbox" checked={outputs.some(v=>outputLabel(v)===outputLabel(o))} onChange={()=>toggle(o)}/>
      <span>{text}</span><small>{dimensions(o)}</small></label>;
  }
  return <BrainstormDialog title="延展与打包" kind="bs-delivery" close={dismiss}>
    <div className="bd-body">
      <section className="bd-review">
        <div className="bd-caption bs-line"><strong>{source?source.n+'　'+source.piece.title:'作品预览'}</strong>
          {source&&<small>{dimensions(active||source)} px</small>}</div>
        <div className="bd-preview">
          {source?<canvas ref={canvas} aria-label={source.n+' '+label}/>:<span>{failed?'无法读取原图':chosen.length?'正在校验原图…':'请选择作品'}</span>}
          {previewError&&<span role="alert">{previewError}</span>}
        </div>
        <div className="bd-tabs" aria-label="切换预览">
          {['原图',...outputs.map(outputLabel)].map(name=>
            <button key={name} aria-pressed={label===name} onClick={()=>show(name)}>{name}</button>)}
        </div>
        <p className="bs-muted">
          {active?.photo?'已用原稿贴合。交付包保留这张摄影样机及原图校验值。':active?.scene?(source?.round.target==='packaging'?
            '包装为本地合成示意。多件或复杂背景请检查轮廓，建议使用单品透明底图。':
            '投放效果为本地合成示意，保留原画面。'):
            active&&format==='proposal'?layout.startsWith('纸白')?'图文空间有限，已用纸白留边保留原图，详见创意说明。':
              layout.includes('标题版')?'完整原图配标题，较长的阐释保留在创意说明中。':'完整原图配标题和创意思路。比例相近或空间不足时会精简文字或改为纸白留边。':
            active?format==='cover'?'居中裁切可能截断主体或文字，请逐张查看。':'完整保留原图比例，多出的区域使用'+finishes[format]+'。':
            '原图按原始文件格式打包，不改动像素和元数据。'}
        </p>
      </section>
      <fieldset disabled={running} className="bd-options">
        <div className="bs-line"><h3>交付作品</h3>
          <small>已选 {chosen.length} / {originalCount}　每包最多 {maxCount} 张</small></div>
        <div className="bd-works">{entries.map(entry=>{
          const on=chosen.includes(entry);
          return <div key={entry.n} className={source?.n===entry.n?'bd-focus':''}>
            <button aria-label={'预览作品 '+entry.n} disabled={!on} onClick={()=>{focus(entry.n);if(active?.scene)show('')}}>
              <img alt="" src={thumb(entry.piece.url)} loading="lazy"/></button>
            <label><input type="checkbox" aria-label={'打包作品 '+entry.n} checked={on} disabled={!on&&chosen.length>=maxCount}
              onChange={()=>{
                choose(on?chosen.filter(e=>e!==entry):entries.filter(e=>chosen.includes(e)||e===entry));
                if(!on)focus(entry.n);invalidate();
              }}/>{entry.n}</label>
          </div>
        })}</div>
        {!!repeats.length&&<p role="alert" className="bs-warning">原图重复　{repeats.map(g=>g.join(' / ')).join('，')}。保留勾选会分别打包。</p>}
        {current&&<section className="bd-scene-choice" aria-label="场景样机">
          <div className="bs-line"><h3>场景样机</h3>
            <select aria-label="场景类型" value={choices[current.key]?.profile??''} onChange={e=>changeProfile(e.target.value)}>
              <option value="">自动 · {current.autoLabel}</option>
              {profileOptions[chosen[index].round.target].map(k=><option key={k} value={k}>{sceneProfiles[k]}</option>)}
            </select>
          </div>
          <p className="bs-muted">{current.reason}</p>
          <div className="bd-scenelist">
            {[...new Set([...current.recommended,...current.available])].map(key=>
              <label key={key}>
                <input type="checkbox" checked={current.picks.includes(key)} onChange={()=>toggleScene(key)}/>
                <span>{sceneNames[key]}</span>
              </label>)}
          </div>
          <div className="bs-line bd-scope">
            <span>{group.length===chosen.length?'应用到已选 '+group.length+' 张':'仅应用到 '+group.map(g=>g.n).join('、')+' 号'}</span>
            {choices[current.key]?.picks&&<button className="link-btn" onClick={()=>changeProfile(choices[current.key]?.profile||'')}>恢复推荐</button>}
          </div>
        </section>}
        {source&&current&&current.available.length>0&&<section className="pf-photos">
          <div className="bs-line">
            <button className="bs-outline" onClick={()=>openStudio(true)}>摄影样机</button>
            <small>仅对 {source.n} 号贴合原稿</small>
          </div>
          {outputs.some(o=>o.photo)&&<small>已替换同一场景的示意图，取消示意图仍会保留摄影稿。</small>}
          {outputs.filter(o=>o.photo).map(o=><div key={outputLabel(o)} className="bs-line">
            <button className="link-btn" onClick={()=>show(outputLabel(o))}>{outputLabel(o)}</button>
            <button className="link-btn" onClick={()=>drop(o.scene!)}>移除摄影稿</button>
          </div>)}
        </section>}
        <h3>尺寸适配</h3>
        <div className="bd-sizes">
          {presets.map(([text,width,height])=>option({width,height},text))}
          {outputs.filter(o=>!o.scene&&!presets.some(([,w,h])=>w===o.width&&h===o.height)).map(o=>option(o,'自定义'))}
        </div>
        <div className="bd-custom">
          <input aria-label="自定义宽度" inputMode="numeric" type="number" min={1} max={8192} placeholder="宽" value={width} onChange={e=>{W(e.target.value);invalidate()}}/>×
          <input aria-label="自定义高度" inputMode="numeric" type="number" min={1} max={8192} placeholder="高" value={height} onChange={e=>{H(e.target.value);invalidate()}}/>px
          <button className="bs-outline" disabled={!!invalid} onClick={add}>添加尺寸</button>
        </div>
        {unsafe&&<small>{invalid||'请点击「添加尺寸」或清空输入。'}</small>}
        <div className="bs-toggle">{(Object.keys(finishes) as Finish[]).map(f=>
          <button key={f} aria-pressed={f===format} onClick={()=>{invalidate();setFormat(f);if(!active||active.scene)show(sizes.length?outputLabel(sizes[0]):'原图')}}>{finishes[f]}</button>)}</div>
        <p className="bs-muted">打包在本机完成，不调用模型。每包附创意说明和校验清单，不附完整简报或参考图库。</p>
      </fieldset>
    </div>
    <div className="bd-bottom bs-line">
      <div aria-live="polite">{(errors||failed)?<p className="bs-warning">{errors||failed}</p>:
        running?'正在打包　'+progress+' / '+total+' 张':chosen.length+' 件作品　'+total+' 张图片　2 份说明文件'}
        {download&&<small>　已打包 {formatMB(download.size)}</small>}</div>
      {failed&&!inputs.length?<button className="bs-outline" onClick={()=>refresh(n=>n+1)}>重新读取</button>:
        running?<button className="bs-outline" onClick={()=>controller.current?.abort()}>中止打包</button>:
        download?<a className="btn btn-dark" href={download.url} onClick={()=>download.packed.forEach(photo=>downloaded.current.add(photo))} download={'夜航-交付-'+chosen.map(v=>v.n).join('-')+'.zip'}>下载 ZIP</a>:
        <button className="btn btn-dark" disabled={blocked} onClick={pack}>生成交付包</button>}
    </div>
    {closing.length>0&&<BrainstormDialog title="摄影样机尚未下载" close={()=>confirmClose([])}>
      <div className="bs-pad"><p>还有 {closing.length} 张摄影稿未随 ZIP 下载，关闭后会丢失。原始作品会保留。</p>
        <p>{closing.slice(0,4).join('、')}{closing.length>4?' 等':''}</p>
        <p>请返回打包，勾选对应作品并选回原场景。</p>
        <div className="bs-row"><button className="btn btn-dark" onClick={()=>confirmClose([])}>返回打包</button>
          <button className="bs-outline" onClick={()=>{controller.current?.abort();close()}}>放弃并关闭</button></div>
      </div>
    </BrainstormDialog>}
    {studio&&source&&current&&<PhotoStudio initial={source.round.target} source={source} allowed={current.available}
      initialForm={current.profile==='beverage'?'bottle':current.profile==='present'?'box':'pouch'}
      approved={photos[source.n]}
      suggested={view&&active?.scene?active.scene:
        current.profile==='festival'&&current.recommended.includes('rail')?'rail':
        current.profile==='beverage'?'use':current.profile==='present'?'gift':current.recommended[0]}
      close={()=>openStudio(false)} add={(scene,result)=>{
        attach({...photos,[source.n]:{...photos[source.n],[scene]:result}});
        show('摄影 · '+sceneNames[scene]);invalidate();openStudio(false);
      }}/>}
  </BrainstormDialog>;
}
