import test from 'node:test';
import assert from 'node:assert/strict';
import {StageMusic} from '../public/assets/music.js';
test('музыка только из явно выбранного файла: не играет сама, регулируется, отзывается URL',async()=>{
 let urls=[],removed=[],opened=0,played=0;
 const a=new StageMusic(()=>{opened++;return{paused:true,play(){played++;this.paused=false;return Promise.resolve()},pause(){this.paused=true},load(){}}},{createObjectURL(f){urls.push(f.name);return'blob:local-'+f.name},revokeObjectURL(u){removed.push(u)}});
 assert.equal(a.select({name:'x.txt',type:'text/plain'}),false);assert.equal(opened,0);
 assert.equal(a.select({name:'my.ogg',type:'audio/ogg'}),true);assert.equal(played,0);assert.equal(a.playing,false);
 assert.equal(await a.play(),true);assert.equal(a.playing,true);assert.equal(played,1);
 a.setVolume(.4);assert.equal(a.audio.volume,.4);a.duck(30);assert.equal(a.audio.volume,.24);
 await new Promise(r=>setTimeout(r,45));assert.equal(a.audio.volume,.4);a.pause();assert.equal(a.playing,false);
 a.select({name:'own.mp3',type:'audio/mpeg'});assert.deepEqual(removed,['blob:local-my.ogg']);assert.equal(a.playing,false);
 a.clear();assert.deepEqual(removed,['blob:local-my.ogg','blob:local-own.mp3']);assert.equal(a.audio,null);assert.equal(played,1);
});
