import {createAvatar} from '@dicebear/core';
import * as peeps from '@dicebear/open-peeps';
import {FACES,PRESET_LOOKS,validateLook} from '../public/assets/avatar-options.js';
const cache=new Map(), limit=128;
export function renderAvatar(base,pose,raw){
 if(!Number.isInteger(base)||!PRESET_LOOKS[base]||!Object.hasOwn(FACES,pose))throw Error('Неизвестный персонаж');
 const look=validateLook(raw);if(!look)throw Error('Выберите настройки персонажа');
 const key=JSON.stringify([base,pose,look]);
 let svg=cache.get(key);
 if(svg){cache.delete(key);cache.set(key,svg);return svg}
 // Open Peeps использует чёрную заливку для волос большинства причёсок.
 // Меняем только слой головы/бороды, сохраняя тёмный контур и все черты лица.
 const ink='#201b19',colored=`fill="#${look.hair}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"`;
 const noHair=new Set(['noHair1','hatBeanie','hatHip','hijab','turban','bear','grayMedium']);
 const colorLayer=(body,start,end)=>{
  const a=body.indexOf(start),b=body.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Не найден слой Open Peeps');
  return body.slice(0,a)+body.slice(a,b).replaceAll('fill="#000"',colored)+body.slice(b);
 };
 const style={...peeps,create(args){const r=peeps.create(args);let body=r.body;
  if(!noHair.has(look.head))body=colorLayer(body,'<g transform="matrix(.99789 0 0 1 156 62)">','<g transform="translate(315 248)">');
  if(look.beard!=='none')body=colorLayer(body,'<g transform="translate(279 400)">','<g transform="translate(179 343)">');
  return {...r,body};
 }};
 svg=createAvatar(style,{seed:'videologica-hero-'+base,size:256,head:[look.head],face:[FACES[pose]],accessories:look.accessory==='none'?[]:[look.accessory],accessoriesProbability:look.accessory==='none'?0:100,facialHair:look.beard==='none'?[]:[look.beard],facialHairProbability:look.beard==='none'?0:100,maskProbability:0,clothingColor:[look.shirt],skinColor:[look.skin],headContrastColor:[look.hair],backgroundColor:['transparent']}).toString();
 cache.set(key,svg);if(cache.size>limit)cache.delete(cache.keys().next().value);return svg;
}
