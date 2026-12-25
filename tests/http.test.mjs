import test from "node:test";
import http from "node:http";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import fs from "node:fs";import os from "node:os";import path from "node:path";
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"video-http-"));
test("real HTTP server: password protection, multiple game packs, QR, 5 player actions and reveal",async()=>{
 const child=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:dir},stdio:["ignore","pipe","pipe"]});
 try {
  const port=await new Promise((resolve,reject)=>{let buf="";const timer=setTimeout(()=>reject(Error("server did not start")),10000);child.stdout.on("data",d=>{buf+=d.toString();const m=buf.match(/ТВ: http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.on("exit",()=>reject(Error("server exited")))});
  const base="http://127.0.0.1:"+port;const api=async(url,token,body)=>{const res=await fetch(base+url,{headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{method:"POST",body:JSON.stringify(body)}:{})});return [res.status,await res.json()]};
  const [status,b]=await api("/api/bootstrap");assert.equal(status,200);
  assert.equal((await fetch(base+"/test")).status,404);assert.equal((await api("/api/lobby"))[1].testMode,undefined);
  assert.equal((await api("/api/logic-editor"))[0],401);
  assert.equal((await api("/api/network"))[0],403);const [netStatus,net]=await api("/api/network",b.hostToken);assert.equal(netStatus,200);assert.deepEqual(net.addresses,net.networks.map(n=>n.address));
  assert.equal(await new Promise((resolve,reject)=>http.get(base+"/api/bootstrap",{headers:{Host:"untrusted.example"}},res=>{res.resume();resolve(res.statusCode)}).on("error",reject)),403);
  assert.equal((await api("/api/session"))[0],401);
  assert.equal((await api("/api/session",b.hostToken))[0],200);
  const q={id:"test-q",mode:"logic",input:"choice",prompt:"2 + 2?",rows:[["2","+","2"]],options:["3","4","5","6"],correct:1,explanation:"2+2=4",seconds:20,points:100};
  for(let i=1;i<=2;i++){const pack={version:1,id:"test-"+i,title:"Моя игра "+i,description:"",theme:"studio",items:[q]};assert.equal((await api("/api/logic-editor",b.editorToken,pack))[0],200)}
  const [,list]=await api("/api/logic-editor?list=1",b.editorToken);assert.equal(list.games.length,5);assert(list.games.some(x=>x.id==="friends-night"&&x.builtin&&x.count===19));assert(list.games.some(x=>x.id==="videologica-studio-demo"&&x.builtin&&x.count===15));assert.equal(list.games.filter(x=>x.id.startsWith("test-")).length,2);
  assert.equal((await api("/api/logic-editor?id=test-1",b.editorToken))[1].items[0].correct,1);assert.equal((await api("/api/games"))[1].games[1].items,undefined);
  const [,qr]=await api("/api/qr?token="+b.hostToken+"&ip=127.0.0.1");assert(qr.qr.startsWith("data:image/png;base64,"));assert.equal(qr.localOnly,true);assert.match(qr.join,/127\.0\.0\.1/);assert.equal((await api("/api/qr?token="+b.hostToken+"&ip=203.0.113.1"))[0],400);
  const players=[];for(let i=0;i<5;i++){const [s,p]=await api("/api/join",null,{code:b.code,name:"Игрок "+i,avatar:i});assert.equal(s,200);players.push(p.token)}
  const [selfStatus,self]=await api("/api/join",null,{code:b.code,name:"Сам вышел",avatar:14});assert.equal(selfStatus,200);
  const [sessionStatus,session]=await api("/api/session",self.token);assert.equal(sessionStatus,200);assert.equal(session.code,b.code);assert.equal(session.player.id,self.id);assert.equal(session.player.name,"Сам вышел");assert.equal(session.player.token,undefined);
  assert.equal((await api("/api/action",self.token,{type:"leave",playerId:"someone-else"}))[0],200);assert.equal((await api("/api/session",self.token))[0],401);
  const [extraStatus,extra]=await api("/api/join",null,{code:b.code,name:"Удаляемый",avatar:15});assert.equal(extraStatus,200);
  const revoked=await fetch(base+"/api/events?token="+extra.token);const revReader=revoked.body.getReader();
  await revReader.read();
  assert.equal((await api("/api/action",b.hostToken,{type:"remove",playerId:extra.id}))[0],200);
  const revEvent=await revReader.read();assert.match(new TextDecoder().decode(revEvent.value),/event: revoked/);
  assert.equal((await api("/api/session",extra.token))[0],401);
  await revReader.cancel();
  const events=await fetch(base+"/api/events?token="+b.hostToken);const reader=events.body.getReader(),decoder=new TextDecoder();let buffer="";
  async function snapshot(){while(!buffer.includes("\n\n")){const {value,done}=await reader.read();if(done)throw Error("SSE ended");buffer+=decoder.decode(value,{stream:true})}const i=buffer.indexOf("\n\n"),line=buffer.slice(0,i);buffer=buffer.slice(i+2);return JSON.parse(line.slice(6))}
  assert.equal((await snapshot()).players.length,5);
  assert.equal((await api("/api/action",b.hostToken,{type:"start",packId:"test-1",limit:99}))[0],200);
  let v=await snapshot();assert.equal(v.phase,"intro");
  assert.equal((await api("/api/action",players[0],{type:"next",phase:"intro",roundId:v.roundId}))[0],200);v=await snapshot();assert.equal(v.phase,"question");assert.equal(v.question.correct,undefined);
  const roundId=v.roundId,correct=v.question.options.indexOf("4");for(const token of players){assert.equal((await api("/api/action",token,{type:"answer",roundId,value:correct}))[0],200)}
  do{v=await snapshot()}while(v.phase!=="reveal");assert.equal(v.question.correct,correct);assert.equal(v.players.every(p=>p.score===100),true);
  assert.equal((await api("/api/action",b.hostToken,{type:"next",phase:v.phase,roundId:v.roundId}))[0],200);v=await snapshot();assert.equal(v.phase,"tie-ready");assert.equal(v.tieBreak.leaders.length,5);assert.equal(v.tieBreak.target,undefined);
  assert.equal((await api("/api/action",b.hostToken,{type:"next",phase:v.phase,roundId:v.roundId}))[0],200);v=await snapshot();assert.equal(v.phase,"tie-question");const tieRound=v.roundId;for(const player of players)assert.equal((await api("/api/action",player,{type:"answer",roundId:tieRound,value:0}))[0],200);do{v=await snapshot()}while(v.phase!=="tie-reveal");assert.equal(v.winnerId,v.players[0].id);assert(v.players.every(p=>p.score===100));
  assert.equal((await api("/api/action",b.hostToken,{type:"next",phase:v.phase,roundId:v.roundId}))[0],200);v=await snapshot();assert.equal(v.phase,"final");assert.equal(v.winnerId,v.players[0].id);
  assert.equal((await api("/api/action",b.hostToken,{type:"finish"}))[0],200);v=await snapshot();
  assert.equal(v.phase,"lobby");assert.equal(v.number,0);assert.equal(v.total,0);assert.equal(v.title,"Видеологика");assert(v.players.every(p=>!p.done&&p.score===0));
  await reader.cancel();
 }finally{child.kill();await new Promise(r=>child.once("exit",r));fs.rmSync(dir,{recursive:true,force:true})}
});
