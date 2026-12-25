import '../public/assets/media-spec.js';
export const MEDIA=globalThis.VideologicaMedia;
export function decodeData(data){
 const header=data.slice(0,data.indexOf(',')),payload=data.slice(header.length+1),bytes=Buffer.from(payload,'base64');
 if(bytes.toString('base64')!==payload)throw Error('Повреждённые медиафайлы');
 return {mime:header.slice(5,header.indexOf(';')),bytes};
}
// Проверяем структуру контейнера до передачи браузеру; полноценный декодер
// и фактическую длину проверяет сам HTMLVideoElement. Файлы не исполняются.
function mp4(bytes){
 let at=0,ftyp=false,moov=false,mdat=false;
 while(at+8<=bytes.length){
  let size=bytes.readUInt32BE(at),head=8;const type=bytes.subarray(at+4,at+8).toString();
  if(size===1){if(at+16>bytes.length)return false;const long=bytes.readBigUInt64BE(at+8);if(long>BigInt(bytes.length))return false;size=Number(long);head=16}
  else if(size===0)size=bytes.length-at;
  if(size<head||at+size>bytes.length)return false;
  if(at===0){if(type!=="ftyp"||size<16)return false;ftyp=true}
  if(type==="moov")moov=true;if(type==="mdat"&&size>head)mdat=true;
  at+=size;
 }
 return ftyp&&moov&&mdat&&at===bytes.length;
}
function webm(bytes){
 if(!bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])))return false;
 const limit=Math.min(bytes.length,4096);return bytes.subarray(0,limit).includes(Buffer.from("webm"))&&bytes.indexOf(Buffer.from([0x18,0x53,0x80,0x67]),4)!==-1&&bytes.indexOf(Buffer.from([0x1f,0x43,0xb6,0x75]),4)!==-1;
}
export function validateClip(c){
 if(!MEDIA.clip(c))throw Error('Видео: MP4 или WebM до 8 МБ, фрагмент от 0,25 до 30 секунд');
 const {bytes,mime}=decodeData(c.data);
 if(bytes.length<16||bytes.length>MEDIA.MAX_CLIP_BYTES||!(mime==="video/mp4"?mp4(bytes):mime==="video/webm"&&webm(bytes)))throw Error('Неверный контейнер видео');
 return {name:c.name.trim(),data:c.data,duration:c.duration,start:c.start,end:Math.min(c.end,c.duration)};
}
