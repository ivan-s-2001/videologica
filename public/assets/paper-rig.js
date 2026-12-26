import {PAPER_RIGS} from "./paper-rig-data.js";
import {motionAllowed} from "./motion.js";
const root="./assets/paper-rig/",stateMap={idle:"calm",think:"thinking",ready:"answered",cheer:"happy",miss:"sad"};
const ran=new Set(),cache=new Map(),controllers=new WeakMap();
const image=path=>{if(!cache.has(path)){const img=new Image();img.decoding="async";img.src=root+path;cache.set(path,img.decode().then(()=>true,()=>false))}return cache.get(path)};
export const warmRigAvatar=id=>{const rig=PAPER_RIGS[id];if(rig)for(const p of [...Object.values(rig.states),...Object.values(rig.poses)])image(p)};
const attrs=part=>`x="${part.x-part.size[0]*part.pivot[0]}" y="${part.y-part.size[1]*part.pivot[1]}" width="${part.size[0]}" height="${part.size[1]}"`;
export function paperRigHTML(id,pose,label,fallback){
 const r=PAPER_RIGS[id];if(!r)return fallback;
 const mood=stateMap[pose]??"calm",safe=String(label).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
 return `<span class="puppet paper-rig ${pose}" data-rig-avatar="${id}" data-rig-pose="${pose}" style="--rig-idle-delay:-${id%5}s" aria-label="${safe}">${fallback}<svg class="rig-canvas" viewBox="0 0 ${r.canvas.join(" ")}" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false"><image class="rig-body" ${attrs(r.body)} href="${root+r.poses.rest}"/><image class="rig-head" ${attrs(r.head)} href="${root+r.states[mood]}"/></svg></span>`;
}
const mark=key=>{if(ran.has(key))return false;ran.add(key);if(ran.size>240)ran.delete(ran.keys().next().value);return true};
function animate(el,frames,duration,delay=0){
 if(!motionAllowed()||!el?.animate)return;el.animate(frames,{duration,delay,easing:"cubic-bezier(.22,.7,.25,1)"});
}
export function normalizeRigMarkup(node){
 if(!node.querySelector(".paper-rig"))return node.outerHTML;
 const c=node.cloneNode(true);
 for(const r of c.querySelectorAll(".paper-rig")){r.classList.remove("rig-active");r.removeAttribute("data-rig-head");r.removeAttribute("data-rig-body");r.replaceChildren()}
 return c.outerHTML;
}
export function preserveSameRig(prior,next){
 const a=prior?.querySelector(".paper-rig"),b=next?.querySelector(".paper-rig");
 if(a&&b&&a.dataset.rigAvatar===b.dataset.rigAvatar&&a.dataset.rigPose===b.dataset.rigPose)b.replaceWith(a);
}
export function hydratePaperRigs(container,{phase="",round="",animateScene=true,preview=false}={}){
 for(const el of container.querySelectorAll(".paper-rig")){
  if(controllers.has(el))continue;const r=PAPER_RIGS[el.dataset.rigAvatar],mood=stateMap[el.dataset.rigPose]??"calm";if(!r)continue;
  const canvas=el.querySelector(".rig-canvas"),head=el.querySelector(".rig-head"),body=el.querySelector(".rig-body");
  if(!canvas||!head||!body)continue;
  const owner=el.closest("[data-player]")?.dataset.player??"avatar-"+el.dataset.rigAvatar,actionKey=[round,phase,owner,mood].join(":");
  const fresh=mark(actionKey),can=motionAllowed()&&animateScene&&!preview,react=can&&fresh&&["reveal","final","tie-reveal"].includes(phase);
  let generation=0,stopped=false;
  const setHead=v=>{if(!el.isConnected||stopped)return;head.setAttribute("href",root+r.states[v]);el.dataset.rigHead=v};
  const setBody=v=>{if(!el.isConnected||stopped)return;body.setAttribute("href",root+r.poses[v]);el.dataset.rigBody=v};
  const controller={generation};controllers.set(el,controller);
  warmRigAvatar(Number(el.dataset.rigAvatar));
  // Existing composite remains visible until both rig layers are decoded.
  const initial=react?"answered":mood;
  Promise.all([image(r.states[initial]),image(r.poses.rest)]).then(ok=>{
   if(!el.isConnected||!ok.every(Boolean))return;
   setHead(initial);setBody("rest");el.classList.add("rig-active");
   if(react){
    const t=++generation;
    const after=(ms,fn)=>setTimeout(()=>{if(el.isConnected&&generation===t)fn()},ms);
    after(280,()=>{setHead(mood);if(mood==="happy"){setBody("lift");animate(canvas,[{translate:"0 0"},{translate:"0 -7%"},{translate:"0 0"}],490);animate(head,[{rotate:"0deg"},{rotate:"-6deg"},{rotate:"3deg"},{rotate:"0deg"}],490)}
      else if(mood==="sad")animate(head,[{rotate:"0deg"},{rotate:"7deg"},{rotate:"4deg"},{rotate:"0deg"}],450);
    });
    if(mood==="happy"){after(390,()=>setBody("cheer"));after(560,()=>setBody("lift"));after(720,()=>setBody("rest"))}
   }else if(can&&fresh&&mood==="answered"){animate(head,[{rotate:"0deg"},{rotate:"5deg"},{rotate:"-2deg"},{rotate:"0deg"}],270)}
   if(can&&["calm","thinking"].includes(mood)){
    const delay=2200+(Number(el.dataset.rigAvatar)*173)%1600;
    const blink=()=>{if(!el.isConnected||!motionAllowed())return;if(document.hidden){setTimeout(blink,1600);return}
     image(r.states.blink).then(ok=>{if(!ok||!el.isConnected)return;setHead("blink");setTimeout(()=>{if(el.isConnected){setHead(mood);setTimeout(blink,2900+Math.random()*1800)}},120)})
    };setTimeout(blink,delay);
   }
  });
 }
}
