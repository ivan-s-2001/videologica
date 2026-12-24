// Короткие немелодические эффекты Kenney UI Audio (CC0), только на общем экране.
// Звук никогда не включается сам: каждый новый сеанс начинает с тишины.
const FILES={enable:'click1',join:'click2',ready:'click2',question:'switch1',reveal:'switch5',final:'rollover1'};
export function cueFor(previous,next){
 if(!previous||!next)return null;
 if(previous.phase!==next.phase||previous.roundId!==next.roundId){
  if(next.phase==='question'||next.phase==='creative-vote')return 'question';
  if(next.phase==='creative-ready'||next.phase==='reveal')return 'reveal';
  if(next.phase==='final')return 'final';
  return null;
 }
 if(next.phase==='lobby'&&next.players.length>previous.players.length)return 'join';
 if(['question','creative-vote'].includes(next.phase)&&next.players.filter(p=>p.done).length>previous.players.filter(p=>p.done).length)return 'ready';
 return null;
}
export class StageAudio {
 constructor(makeAudio=src=>new Audio(src),now=()=>Date.now()){
  this.enabled=false;this.sounds=new Map();this.makeAudio=makeAudio;this.now=now;this.lastSmall=-Infinity;
 }
 setEnabled(enabled){
  this.enabled=!!enabled;
  if(!this.enabled){for(const audio of this.sounds.values()){try{audio.pause();audio.currentTime=0}catch{}}return;}
  for(const name of new Set(Object.values(FILES)))if(!this.sounds.has(name)){
   try{const a=this.makeAudio('/assets/sfx/'+name+'.ogg');a.preload='auto';a.volume=.3;this.sounds.set(name,a)}catch{}
  }
  this.play('enable');
 }
 play(cue){
  if(!this.enabled||!Object.hasOwn(FILES,cue))return;
  const small=cue==='join'||cue==='ready',now=this.now();
  if(small&&now-this.lastSmall<170)return;
  if(small)this.lastSmall=now;
  const sound=this.sounds.get(FILES[cue]);if(!sound)return;
  // Не смешиваем эффекты, если несколько ответов совпали со сменой фазы.
  for(const a of this.sounds.values())if(a!==sound){try{a.pause();a.currentTime=0}catch{}}
  try{sound.currentTime=0;Promise.resolve(sound.play()).catch(()=>{})}catch{}
 }
}
