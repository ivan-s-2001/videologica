/* Формат медиа в переносимом наборе. Никаких внешних ссылок и сетевых зависимостей. */
(()=>{
 const MiB=1024*1024,MAX_PHOTOS=8,MAX_PHOTO_BYTES=128*1024,MAX_PHOTO_CHARS=4*Math.ceil(MAX_PHOTO_BYTES/3)+23,MAX_CLIP_BYTES=8*MiB,MAX_PACK_BYTES=32*MiB,MAX_DRAFT_BYTES=96*MiB;
 const mime=/^data:video\/(mp4|webm);base64,([A-Za-z0-9+/]+={0,2})$/;
 const photo=t=>typeof t==="string"&&t.length<=MAX_PHOTO_CHARS&&/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(t);
 function clip(c){
  if(!c||typeof c!=="object"||Array.isArray(c)||typeof c.data!=="string"||c.data.length>4*Math.ceil(MAX_CLIP_BYTES/3)+24||!mime.test(c.data)||typeof c.name!=="string"||!c.name.trim()||c.name.length>100)return false;
  return Number.isFinite(c.duration)&&c.duration>=.25&&c.duration<=180&&Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end<=c.duration+.02&&c.end-c.start>=.25&&c.end-c.start<=30.02;
 }
 globalThis.VideologicaMedia=Object.freeze({MAX_PHOTOS,MAX_PHOTO_BYTES,MAX_PHOTO_CHARS,MAX_CLIP_BYTES,MAX_PACK_BYTES,MAX_DRAFT_BYTES,photo,clip});
})();
