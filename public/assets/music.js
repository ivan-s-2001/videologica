// Только добровольно выбранные локальные аудиофайлы. Ничего не отправляется по сети.
export const MUSIC_SCENES=[["all","Общий фон"],["lobby","Сбор игроков"],["intro","Заставка раунда"],["question","Вопрос"],["creative-vote","Голосование"],["reveal","Раскрытие ответа"],["final","Финал"]];
const supported=new Set(MUSIC_SCENES.map(([id])=>id));
export class StageMusic {
 constructor(makeAudio=()=>new Audio(),urls=URL){this.makeAudio=makeAudio;this.urls=urls;this.tracks=new Map();this.currentScene="lobby";this.active=null;this.enabled=false;this.volume=.23;this.error="";this.duckTimer=null;this.ducked=false;}
 get audio(){return this.active?.audio??this.tracks.get(this.currentScene)?.audio??this.tracks.get("all")?.audio??null}
 get name(){return this.active?.name??this.tracks.get(this.currentScene)?.name??this.tracks.get("all")?.name??""}
 nameFor(scene){return this.tracks.get(scene)?.name??""}
 get playing(){return !!this.active&&!this.active.audio.paused}
 get hasTracks(){return this.tracks.size>0}
 select(file,scene="all"){
  if(!supported.has(scene)||!file||!file.type?.startsWith("audio/")&&!/\.(?:mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(file.name))return false;
  this.pause();
  this.remove(scene);
  let url=null;
  try{const audio=this.makeAudio();url=this.urls.createObjectURL(file);audio.src=url;audio.loop=true;audio.volume=this.volume;audio.preload="metadata";this.tracks.set(scene,{audio,url,name:file.name});this.error="";return true}catch{if(url)this.urls.revokeObjectURL(url);this.error="Не удалось открыть аудиофайл.";return false}
 }
 async play(){if(!this.hasTracks)return false;this.enabled=true;return this.switchTrack()}
 async switchTrack(){
  if(this.currentScene==="media"){try{this.active?.audio.pause()}catch{}this.active=null;return false}
  const target=this.tracks.get(this.currentScene)??this.tracks.get("all")??null,old=this.active;
  if(old&&old!==target){try{old.audio.pause();old.audio.currentTime=0}catch{}}
  this.active=target;
  if(!target||!this.enabled)return false;
  try{target.audio.volume=this.volume*(this.ducked?.6:1);await target.audio.play();if(this.active!==target||!this.enabled)target.audio.pause();this.error="";return true}catch{if(this.active===target){this.error="Не удалось воспроизвести файл. Попробуйте другой формат.";this.enabled=false}return false}
 }
 setScene(phase){
  const scene=phase==="tie-ready"?"intro":phase==="tie-question"?"question":phase==="tie-reveal"?"reveal":phase==="media"?"media":supported.has(phase)?phase:phase==="creative-ready"?"reveal":"question";
  if(scene===this.currentScene)return;
  this.currentScene=scene;
  if(this.enabled)this.switchTrack();
 }
 pause(){this.enabled=false;try{this.active?.audio.pause()}catch{}}
 setVolume(value){this.volume=Math.max(0,Math.min(1,Number(value)||0));for(const {audio} of this.tracks.values())audio.volume=this.volume*(this.ducked?.6:1)}
 duck(ms=420){if(!this.playing)return;clearTimeout(this.duckTimer);this.ducked=true;this.active.audio.volume=this.volume*.6;this.duckTimer=setTimeout(()=>{this.ducked=false;this.setVolume(this.volume)},ms)}
 remove(scene){
  const track=this.tracks.get(scene);if(!track)return;
  if(this.active===track){this.pause();this.active=null}
  try{track.audio.pause();track.audio.removeAttribute?.("src");track.audio.load?.()}catch{}
  this.urls.revokeObjectURL(track.url);this.tracks.delete(scene);this.error="";
 }
 clear(){this.pause();clearTimeout(this.duckTimer);this.ducked=false;for(const scene of [...this.tracks.keys()])this.remove(scene);this.active=null;this.error=""}
}
