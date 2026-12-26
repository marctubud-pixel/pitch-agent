// Local, pre-project state. Save file bytes only when the attachment list changes.
// A stale window must not overwrite a newer draft or resurrect a discarded one.
export function proposalDrafts(db,{check,parseAttachments,now,safeId}) {
  db.exec(`CREATE TABLE IF NOT EXISTS proposal_drafts(
    id TEXT PRIMARY KEY,version INTEGER NOT NULL,title TEXT NOT NULL,
    updatedAt TEXT NOT NULL,fileCount INTEGER NOT NULL,content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS proposal_draft_files(id TEXT PRIMARY KEY,files TEXT NOT NULL);`);
  const head=db.prepare("SELECT version,fileCount,json_extract(content,'$.brainCount') AS brainCount FROM proposal_drafts WHERE id=?");
  const remove=id=>{
    db.prepare('DELETE FROM proposal_draft_files WHERE id=?').run(id);
    db.prepare('DELETE FROM proposal_drafts WHERE id=?').run(id);
  };
  function validate(id,version){
    const row=head.get(id);
    check((row?.version??0)===version,'草稿已更新或已删除，请先复制你的内容再重新打开',409);
    return row;
  }
  function read(id){
    if(id===undefined)return {drafts:db.prepare(
      "SELECT id,version,title,updatedAt,fileCount,json_extract(content,'$.purpose') AS purpose FROM proposal_drafts WHERE title<>'' ORDER BY updatedAt DESC,rowid DESC"
    ).all()};
    check(safeId.test(id),'草稿编号无效');
    const row=db.prepare('SELECT content,version FROM proposal_drafts WHERE id=?').get(id);
    check(row,'草稿已删除或已提交',404);
    const files=db.prepare('SELECT files FROM proposal_draft_files WHERE id=?').get(id);
    const {brief,sprint,outline}=JSON.parse(row.content);
    return {draft:{id,version:row.version,brief,sprint,outline,attachments:files?JSON.parse(files.files):[]}};
  }
  function write(id,input){
    check(typeof id==='string' && safeId.test(id),'草稿编号无效');
    const previous=validate(id,input.version);
    check(!db.prepare('SELECT 1 FROM projects WHERE id=?').get(id),'草稿已提交，请打开对应项目',409);
    const version=input.version+1;
    let record,files;
    if(input.discard!==true){
      const {brief,sprint,outline,attachments}=input;
      check(typeof brief==='string' && brief.length<=64000 && typeof sprint==='boolean','需求最多 64000 字，请检查草稿');
      check(outline && ['','kv','packaging'].includes(outline.kind) && Array.isArray(outline.include) &&
        outline.include.length<=12 && outline.include.every(k=>typeof k==='string' && k.length<=60) &&
        typeof outline.singleTouchpoint==='boolean' && (outline.classic==null || typeof outline.classic==='boolean'),'请检查提案结构');
      const {kind,include,singleTouchpoint,classic}=outline;

      let count=previous?.fileCount??0;
      if(attachments!==undefined){
        check(Array.isArray(attachments)&&attachments.every(f=>typeof f?.name==='string' &&
          (f.direction===undefined || (typeof f.direction==='string' && f.direction.length<=64000))),'请检查附件与说明');
        parseAttachments(attachments);
        files=attachments.map(({name,data,direction})=>({name,data,direction}));
        count=files.length;
      }
      const brainCount=files ? files.filter(f=>f.direction).length : previous?.brainCount??0;
      const purpose=brainCount ? '脑暴 '+brainCount+' 张' : kind==='packaging' ? '包装提案' :
        sprint && !count && !include.length && !singleTouchpoint && !classic ? '10 张 KV' : kind==='kv' ? 'KV 提案' : '简报';
      const content=JSON.stringify({brief,sprint,outline:{kind,include,singleTouchpoint,classic},brainCount,purpose});
      const title=brief.trim().split(/\r?\n/,1)[0].slice(0,70) || (count ? files?.[0]?.name||'含附件的草稿' : '');
      record=[id,version,title,now(),count,content];
    }
    db.exec('BEGIN IMMEDIATE');
    try{
      if(!record)remove(id);
      else{
        db.prepare('INSERT OR REPLACE INTO proposal_drafts VALUES(?,?,?,?,?,?)').run(...record);
        if(files)db.prepare('INSERT OR REPLACE INTO proposal_draft_files VALUES(?,?)').run(id,JSON.stringify(files));
      }
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    return {version};
  }
  return {read,write,remove,checkCreate(id,version){
    if(version!==undefined || head.get(id))validate(id,version);
  }};
}
