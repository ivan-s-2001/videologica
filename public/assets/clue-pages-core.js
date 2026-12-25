(()=>{
// Материал задания остаётся целым: телевизор разбивает только слишком плотные подсказки на читаемые кадры.
const picture=t=>t.startsWith('@')||t.startsWith('data:image/')||t.startsWith('!photo:');
const ownPhoto=t=>t.startsWith('data:image/')||t.startsWith('!photo:');
const cost=t=>ownPhoto(t)?2:picture(t)?1:Math.max(1,Math.min(5.5,1+(t.length-3)/22));
function visualCluePages(rows){
 const all=rows.map((tokens,row)=>({tokens,row,start:0})).filter(x=>x.tokens.length);
 if(!all.length)return {pages:[[]],compact:false};
 const flattened=all.flatMap(x=>x.tokens);
 // Four full-size user photos per frame; preserve authored rows and positions.
 if(flattened.length&&flattened.every(ownPhoto)&&flattened.length>4){
  const pages=[];let page=[],n=0;
  for(const r of all){let offset=0;while(offset<r.tokens.length){
   const count=Math.min(4-n,r.tokens.length-offset);
   page.push({row:r.row,start:offset,tokens:r.tokens.slice(offset,offset+count)});offset+=count;n+=count;
   if(n===4){pages.push(page);page=[];n=0}
  }}
  if(page.length)pages.push(page);return {pages,compact:true};
 }
 const compact=flattened.some(t=>!picture(t)&&t.length>28)||all.some(r=>r.tokens.length>6)||flattened.length>18||flattened.filter(ownPhoto).length>4;
 if(!compact)return {pages:[all],compact:false};
 const chunks=[];
 for(const r of all){
  let group=[],width=0,start=0;
  const flush=()=>{if(group.length)chunks.push({tokens:group,row:r.row,start,width});group=[];width=0};
  for(const [i,t] of r.tokens.entries()){
   const w=cost(t);if(group.length&&(group.length>=6||width+w>7.5))flush();
   if(!group.length)start=i;group.push(t);width+=w;
  }
  flush();
 }
 const pages=[];let page=[],width=0;
 const flush=()=>{if(page.length)pages.push(page);page=[];width=0};
 for(const c of chunks){
  // Две короткие строки, но не два абзаца один над другим.
  if(page.length&&(page.length>=2||width+c.width>10||c.width>5.5||page[0].width>5.5))flush();
  page.push(c);width+=c.width;
 }
 flush();return {pages,compact:true};
}

globalThis.VideologicaCluePages=visualCluePages;
})();
