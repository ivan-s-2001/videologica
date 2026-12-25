// Только добровольно выбранный пользователем локальный аудиофайл.
export class StageMusic {
 constructor(makeAudio=()=>new Audio(),urls=URL){this.makeAudio=makeAudio;this.urls=urls;this.audio=null;this.url=null;this.name='';this.volume=.23;this.error='';this.duckTimer=null;this.ducked=false;}
 select(file){
  if(!file||!file.type?.startsWith('audio/')&&!/\.(?:mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(file.name))return false;
  this.clear();
  try{const audio=this.makeAudio();const url=this.urls.createObjectURL(file);this.url=url;this.audio=audio;this.name=file.name;audio.src=url;audio.loop=true;audio.volume=this.volume;audio.preload='metadata';return true}catch{this.clear();this.error='Не удалось открыть аудиофайл.';return false}
 }
 async play(){if(!this.audio)return false;try{await this.audio.play();this.error='';return true}catch{this.error='Не удалось воспроизвести файл. Попробуйте другой формат.';return false}}
 pause(){try{this.audio?.pause()}catch{}}
 get playing(){return !!this.audio&&!this.audio.paused}
 setVolume(value){this.volume=Math.max(0,Math.min(1,Number(value)||0));if(this.audio)this.audio.volume=this.volume*(this.ducked?.6:1)}
 duck(ms=420){if(!this.playing)return;clearTimeout(this.duckTimer);this.ducked=true;this.audio.volume=this.volume*.6;this.duckTimer=setTimeout(()=>{this.ducked=false;if(this.audio)this.audio.volume=this.volume},ms)}
 clear(){clearTimeout(this.duckTimer);this.ducked=false;if(this.audio){this.pause();this.audio.removeAttribute?.('src');this.audio.load?.()}if(this.url)this.urls.revokeObjectURL(this.url);this.audio=null;this.url=null;this.name='';this.error=''}
}
