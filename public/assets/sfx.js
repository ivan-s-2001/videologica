// Короткие немелодические эффекты Kenney (CC0), только на общем экране.
// Звук никогда не включается сам: каждый новый сеанс начинает с тишины.
const FILES={enable:'click1',join:'click2',ready:'party-submission-received',intro:'party-step-open',question:'party-step-open',sealed:'party-step-closed',vote:'party-buzzer-armed',reveal:'party-answer-reveal',miss:'party-buzzer',neutral:'party-scoreboard-shown',final:'party-applause',tick:'party-timer-warning'};
export function cueFor(previous,next){
 if(!previous||!next)return null;
 if(previous.phase!==next.phase||previous.roundId!==next.roundId){
  if(next.phase==='intro'||next.phase==='tie-ready')return 'intro';
  if(next.phase==='question'||next.phase==='tie-question')return 'question';
  if(next.phase==='creative-vote')return 'vote';
  if(next.phase==='creative-ready')return 'sealed';
  if(next.phase==='reveal'){const results=next.players?.map(p=>p.result).filter(result=>result&&result.answer!=null)??[];if(['poll','rating','creative','bluff'].includes(next.question?.input))return 'neutral';if(results.length&&results.every(r=>r.correct===false))return 'miss';return 'reveal';}
  if(next.phase==='tie-reveal')return 'neutral';
  if(next.phase==='final')return 'final';
  return null;
 }
 if(next.phase==='lobby'&&next.players.length>previous.players.length)return 'join';
 if(['question','creative-vote','tie-question'].includes(next.phase)&&next.players.filter(p=>p.done).length>previous.players.filter(p=>p.done).length)return 'ready';
 return null;
}
export class StageAudio {
 constructor(makeAudio=src=>new Audio(src),now=()=>Date.now(),onCue=()=>{}){
  this.enabled=false;this.sounds=new Map();this.makeAudio=makeAudio;this.now=now;this.lastSmall=-Infinity;this.lastTick=null;this.tickSeconds=new Set();this.onCue=onCue;
 }
 setEnabled(enabled){
  this.enabled=!!enabled;
  if(!this.enabled){for(const audio of this.sounds.values()){try{audio.pause();audio.currentTime=0}catch{}}return;}
  for(const name of new Set(Object.values(FILES)))if(!this.sounds.has(name)){
   try{const a=this.makeAudio('/assets/sfx/'+name+'.ogg');a.preload='auto';a.volume=.3;this.sounds.set(name,a)}catch{}
  }
  this.play('enable');
 }
 countdown(roundId,phase,seconds,waiting=true){
  if(!this.enabled||!waiting||!['question','creative-vote'].includes(phase)||seconds<1||seconds>5)return;
  const key=roundId+'|'+phase;if(this.lastTick!==key){this.lastTick=key;this.tickSeconds.clear()}if(this.tickSeconds.has(seconds))return;
  this.tickSeconds.add(seconds);this.play('tick');
 }
 play(cue){
  if(!this.enabled||!Object.hasOwn(FILES,cue))return;
  const small=cue==='join'||cue==='ready',now=this.now();
  if(small&&now-this.lastSmall<170)return;
  if(small)this.lastSmall=now;
  const sound=this.sounds.get(FILES[cue]);if(!sound)return;
  sound.volume=cue==='tick'?.20:small?.28:cue==='enable'?.3:cue==='final'?.33:cue==='miss'?.26:.48;
  // Не смешиваем эффекты, если несколько ответов совпали со сменой фазы.
  for(const a of this.sounds.values())if(a!==sound){try{a.pause();a.currentTime=0}catch{}}
  try{this.onCue(cue);sound.currentTime=0;Promise.resolve(sound.play()).catch(()=>{})}catch{}
 }
}
