/* One motion rhythm for the show. No animation changes the document flow. */
const KEY="videologica-motion-v1";
export const MOTION=Object.freeze({tap:150,move:360,scene:420,hero:520,portrait:160,ease:"cubic-bezier(.18,.76,.22,1)"});
let enabled=true;
export function motionPreference(){return enabled}
export function motionAllowed(){return enabled&&!matchMedia("(prefers-reduced-motion: reduce)").matches}
function sync(){try{enabled=localStorage.getItem(KEY)!=="off"}catch{}document.documentElement.dataset.motion=enabled?"on":"off"}
sync();
window.addEventListener("storage",e=>{if(e.key===KEY)sync()});
export function setMotionEnabled(value){enabled=!!value;try{localStorage.setItem(KEY,enabled?"on":"off")}catch{}document.documentElement.dataset.motion=enabled?"on":"off"}
export function animateMove(element,from,to){
 if(!motionAllowed()||!element?.animate||!from.width||!from.height||!to.width||!to.height)return;
 const x=from.left-to.left,y=from.top-to.top;if(Math.abs(x)<.5&&Math.abs(y)<.5)return;
 element.animate([{translate:x+"px "+y+"px"},{translate:"0px 0px"}],{duration:MOTION.move,easing:MOTION.ease});
}
export function animateArrival(element){if(motionAllowed()&&element?.animate)element.animate([{opacity:.12,translate:"0px 12px",scale:"0.96"},{opacity:1,translate:"0px 0px",scale:"1"}],{duration:MOTION.hero,easing:MOTION.ease})}
export function animatePortrait(element){if(motionAllowed()&&element?.animate)element.animate([{opacity:.65},{opacity:1}],{duration:MOTION.portrait,easing:"ease-out"})}
