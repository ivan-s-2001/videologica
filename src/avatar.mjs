import {createAvatar} from '@dicebear/core';
import * as peeps from '@dicebear/open-peeps';
import {FACES,PRESET_LOOKS,validateLook,HEADS,ACCESSORIES,FACIAL_HAIR,COLORABLE_HEADWEAR} from '../public/assets/avatar-options.js';
const cache=new Map(), limit=128;
export function renderAvatar(base,pose,raw){
 if(!Number.isInteger(base)||!PRESET_LOOKS[base]||!Object.hasOwn(FACES,pose))throw Error('Неизвестный персонаж');
 const look=validateLook(raw);if(!look)throw Error('Выберите настройки персонажа');
 const key=JSON.stringify([base,pose,look]);
 let svg=cache.get(key);
 if(svg){cache.delete(key);cache.set(key,svg);return svg}
 // Open Peeps использует чёрную заливку для волос большинства причёсок.
 // Меняем только слой головы/бороды, сохраняя тёмный контур и все черты лица.
 const ink='#201b19',colored=`fill="#${look.hair}" stroke="${ink}" stroke-width="5.6" stroke-linejoin="round"`;
 const noHair=new Set(['noHair1','hatBeanie','hatHip','hijab','turban','bear','grayMedium']);
 const colorLayer=(body,start,end,replace=segment=>segment.replaceAll('fill="#000"',colored))=>{
  const a=body.indexOf(start),b=body.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Не найден слой Open Peeps');
  return body.slice(0,a)+replace(body.slice(a,b))+body.slice(b);
 };
 const style={...peeps,create(args){const r=peeps.create(args);let body=r.body;
  if(!noHair.has(look.head))body=colorLayer(body,'<g transform="matrix(.99789 0 0 1 156 62)">','<g transform="translate(315 248)">');
  if(look.headwear&&COLORABLE_HEADWEAR.includes(look.head))body=colorLayer(body,'<g transform="matrix(.99789 0 0 1 156 62)">','<g transform="translate(315 248)">',segment=>segment.replaceAll(`fill="#${look.shirt}"`,`fill="#${look.headwear}"`));

  if(look.beard!=='none')body=colorLayer(body,'<g transform="translate(279 400)">','<g transform="translate(179 343)">');
  return {...r,body};
 }};
 svg=createAvatar(style,{seed:'videologica-hero-'+base,size:256,head:[look.head],face:[FACES[pose]],accessories:look.accessory==='none'?[]:[look.accessory],accessoriesProbability:look.accessory==='none'?0:100,facialHair:look.beard==='none'?[]:[look.beard],facialHairProbability:look.beard==='none'?0:100,maskProbability:0,clothingColor:[look.shirt],skinColor:[look.skin],headContrastColor:[look.hair],backgroundColor:['transparent']}).toString();
 cache.set(key,svg);if(cache.size>limit)cache.delete(cache.keys().next().value);return svg;
}

// Один локальный sprite вместо 44 запросов и 44 генераций при каждом открытии редактора.
let previewSprite;
export function renderAvatarPreviewSprite(){
 if(previewSprite)return previewSprite;
 const neutral={...PRESET_LOOKS[0],head:"short1",accessory:"none",beard:"none",hair:"4a312c",skin:"edb98a",shirt:"b5c5b5"};
 const symbols=[];
 for(const [key,values] of Object.entries({head:HEADS,accessory:ACCESSORIES,beard:FACIAL_HAIR})){
  for(const [value] of values){const svg=renderAvatar(0,"idle",{...neutral,[key]:value});const body=svg.slice(svg.indexOf(">")+1,svg.lastIndexOf("</svg>")).replace(/<metadata[\s\S]*?<\/metadata>/g,"");symbols.push(`<symbol id="${key}-${value}" viewBox="0 0 704 704" fill="none">${body}</symbol>`)}
 }
 previewSprite=`<svg xmlns="http://www.w3.org/2000/svg"><desc>Open Peeps by Pablo Stanley · CC0. Local feature previews.</desc>${symbols.join("")}</svg>`;return previewSprite;
}
