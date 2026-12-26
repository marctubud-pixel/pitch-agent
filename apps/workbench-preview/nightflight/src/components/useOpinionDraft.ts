import {useEffect,useRef,useState} from 'react';
import {api,endpoint,type Project} from '../live';

type Draft=NonNullable<Project['opinionDraft']>;
// An interrupted local write can be recovered on SPA navigation. Never copy it to
// the browser's permanent storage or silently overwrite a newer window.
const pending=new Map<string,Draft>();

export function useOpinionDraft(p:Project){
  const source=p.opinionDraft;
  const prior=source && pending.get(source.token);
  const doc=useRef({...prior??source??{token:'',version:0,text:''}}).current;
  const [draft,setDraft]=useState(doc.text);
  const [failure,fail]=useState(prior?'有未保存的意见，请重试或先复制意见':'');
  const [saving,setSaving]=useState(false);
  const sending=useRef(false);
  useEffect(()=>{
    if(!saving && !failure)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[saving,failure]);
  async function flush(){
    if(!doc.token || sending.current)return;
    sending.current=true;
    fail('');setSaving(true);
    try{
      // Coalesce IME/keyboard input while a previous request is in flight.
      for(;;){
        const text=doc.text;
        const result=await api<{version:number}>(endpoint(p.id)+'/opinion-draft',
          {...doc,expectedRevision:p.revision},undefined,true);
        doc.version=result.version;
        if(text===doc.text){
          if(pending.get(doc.token)===doc)pending.delete(doc.token);
          break;
        }
      }
    }catch(err){
      fail(err instanceof Error ? err.message : '请先复制意见再刷新');
    }finally{
      sending.current=false;
      setSaving(false);
    }
  }
  function write(text:string){
    doc.text=text;
    setDraft(text);
    if(doc.token)pending.set(doc.token,doc);
    void flush();
  }
  return {draft,write,saving,failure,retry:()=>{pending.set(doc.token,doc);void flush();}};
}
