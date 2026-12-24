// Воспроизводимая сборка векторных ассетов, без генеративного ИИ.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const root=process.env.VIDEOLOGICA_ART_MODULES||path.resolve("scripts/art-tools/node_modules");
const mod=(n)=>root?path.join(root,n):n;
const {createAvatar}=await import(root?path.join(root,'@dicebear/core/lib/index.js'):'@dicebear/core');
const peeps=await import(root?path.join(root,'@dicebear/open-peeps/lib/index.js'):'@dicebear/open-peeps');
const park=require(mod('@icon-park/svg'));
const lucide=root?path.join(root,'lucide-static/icons'):path.join(path.dirname(require.resolve('lucide-static/package.json')),'icons');
const tabler=root?path.join(root,'@tabler/icons/icons/outline'):path.join(path.dirname(require.resolve('@tabler/icons/package.json')),'icons/outline');
const people=[
 ['Профи','short1','glasses','e9b56b','353442','edb98a'],['Мечтатель','longCurly',null,'e9b56b','724133','ffdbb4'],['Озорник','pomp',null,'dce0bb','2c1b18','edb98a'],['Стиляга','mediumBangs2','sunglasses','d46c51','2c1b18','ffdbb4'],
 ['Умник','flatTop','glasses2','b5c5b5','2c1b18','d08b5b'],['Артист','bun2',null,'d46c51','a55728','edb98a'],['Рокер','mohawk2',null,'b5c5b5','2c1b18','ffdbb4'],['Сосед','short4',null,'e9b56b','724133','ae5d29'],
 ['Мастер','hatBeanie','glasses3','d46c51','2c1b18','edb98a'],['Философ','grayMedium',null,'dce0bb','e8e1e1','ffdbb4'],['Звезда','mediumStraight',null,'b5c5b5','b58143','ffdbb4'],['Спутник','longBangs','glasses4','e9b56b','2c1b18','d08b5b'],
 ['Дэнди','short3','glasses5','d46c51','4a312c','edb98a'],['Везунчик','afro',null,'dce0bb','2c1b18','694d3d'],['Капитан','hatHip',null,'e9b56b','a55728','ffdbb4'],['Легенда','longAfro',null,'b5c5b5','2c1b18','ae5d29']
];
const faces={idle:'smile',think:'serious',ready:'cheeky',cheer:'smileBig',miss:'tired'};
fs.mkdirSync('public/assets/characters',{recursive:true});
for(const [id,p] of people.entries())for(const [state,face] of Object.entries(faces)){
 const [name,head,accessory,clothing,hair,skin]=p;const svg=createAvatar(peeps,{seed:'videologica-hero-'+id,size:256,head:[head],face:[face],accessories:accessory?[accessory]:[],accessoriesProbability:accessory?100:0,facialHairProbability:0,maskProbability:0,clothingColor:[clothing],skinColor:[skin],headContrastColor:[hair],backgroundColor:['transparent']}).toString();
 fs.writeFileSync(`public/assets/characters/${id}-${state}.svg`,svg);
}
const map={
 'hedgehog':'custom:hedgehog','christmas-tree':'park:ChristmasTree','tree':'park:ChristmasTree','avocado':'park:Avocado','bus':'park:Bus','drum':'lucide:drum','ticket':'park:Ticket','hiking-boot':'park:Boots','gem-stone':'park:Diamond','alarm-clock':'park:AlarmClock','clock':'park:AlarmClock','fork-and-knife':'park:KnifeFork','water-wave':'lucide:waves','sunrise':'park:Sunrise','guitar':'lucide:guitar','dove':'park:Pigeon','pear':'park:Pear','door':'park:OpenDoor','deciduous-tree':'lucide:tree-deciduous','house':'park:Home','castle':'park:Castle','tooth':'tabler:dental','calendar':'park:Calendar','droplet':'lucide:droplet','film-frames':'lucide:film','musical-keyboard':'park:Piano','key':'park:Key','open-book':'lucide:book-open','book':'lucide:book-open','koala':'park:KoalaBear','bell':'lucide:bell-ring','compass':'park:Compass','computer-mouse':'lucide:mouse','candy':'park:Candy','candycane':'lucide:candy-cane','chest':'park:TreasureChest','crown':'park:Crown','cat':'park:Cat','red-square':'custom:red-square','red-circle':'custom:red-circle','ornament':'tabler:christmas-ball','rabbit':'park:Rabbit','hot-beverage':'lucide:coffee','mug':'lucide:coffee','chicken':'park:Chicken','ribbon':'custom:ribbon','lemon':'park:Lemon','fox':'custom:fox','spoon':'park:Spoon','bow-and-arrow':'lucide:bow-arrow','tangerine':'park:Orange','performing-arts':'lucide:drama','money-bag':'tabler:moneybag','coin':'tabler:coin','carrot':'park:Carrot','fly':'custom:fly','mouse':'park:MouseZodiac','headphone':'lucide:headphones','night-with-stars':'lucide:moon-star','fire':'lucide:flame','orange-circle':'custom:orange-circle','chestnut':'custom:chestnut','tear-off-calendar':'custom:tear-off-calendar','office-building':'park:BuildingOne','coat':'park:ClothesWindbreaker','panda':'park:Panda','hot-springs':'custom:hot-springs','feather':'lucide:feather','gloves':'park:ClothesGloves','hourglass-done':'park:Hourglass','cookie':'lucide:cookie','carpentry-saw':'custom:carpentry-saw','penguin':'custom:penguin','wrapped-gift':'park:GiftBox','gift':'park:GiftBox','train':'park:Train','package':'park:MailPackage','film-projector':'park:ProjectorOne','rocket':'park:Rocket','hand':'lucide:hand','fish':'park:Fish','airplane':'park:Airplane','sled':'custom:sled','candle':'park:SpaCandle','stopwatch':'park:Stopwatch','red-heart':'custom:red-heart','blue-circle':'custom:blue-circle','cooking':'custom:cooking','stove':'custom:cooking','elephant':'park:Elephant','snowman':'park:Snowman','snowflake':'park:Snowflake','dog':'park:Dog','owl':'park:Owl','fork-and-knife-with-plate':'custom:plate','mobile-phone':'park:Iphone','telephone':'park:PhoneTelephone','phone':'park:PhoneTelephone','high-heeled-shoe':'park:HighHeeledShoes','fireworks':'park:Fireworks','skull':'park:Skull','turtle':'lucide:turtle','scarf':'custom:scarf','chess-pawn':'lucide:chess-pawn','thong-sandal':'park:Sandals'
};
// Точные недостающие предметы и цветовые фигуры — простые авторские SVG в той же толщине линии.
const custom={
 'hedgehog':'<path d="M8 31 5 21l8 3-2-9 10 5 2-10 7 8 8-2 2 9 5 7-7 6H14Z"/><circle cx="37" cy="28" r="1.7" fill="currentColor"/><path d="M12 38v3m14-3v3"/>',
 'fox':'<path d="m5 7 16 8h6l16-8-4 22-15 13L9 29Z" fill="#d46c51"/><path d="m9 29 15 13 15-13-15 4Z" fill="#f2eadc"/><path d="m15 24 4 1m10 0 4-1"/><circle cx="24" cy="32" r="2" fill="currentColor"/>',
 'fly':'<ellipse cx="24" cy="28" rx="6" ry="13"/><ellipse cx="13" cy="18" rx="8" ry="12" transform="rotate(-35 13 18)"/><ellipse cx="35" cy="18" rx="8" ry="12" transform="rotate(35 35 18)"/><path d="m19 37-6 7m16-7 6 7m-17-20-9 7m21-7 9 7"/><circle cx="24" cy="12" r="5"/>',
 'chestnut':'<path d="M24 7c14 6 19 18 17 26-2 8-11 10-17 10S9 41 7 33C5 25 10 13 24 7Z" fill="#c78243"/><path d="M8 33q16-10 32 0m-16-26 5-4"/>',
 'tear-off-calendar':'<rect x="7" y="7" width="34" height="34" rx="3"/><path d="M7 16h34M15 4v7m18-7v7M13 23h21m-21 7h15m-4 11 17-11v11"/>',
 'hot-springs':'<path d="M11 25q-7-8 0-16m13 16q-7-8 0-16m13 16q-7-8 0-16M5 33q5 7 10 0t10 0 10 0 8 0M5 40q5 6 10 0t10 0 10 0 8 0"/>',
 'carpentry-saw':'<path d="m7 29 24-19 9 9-21 22-3-7-6 2 1-7Z" fill="#e9b56b"/><path d="m30 11 7-7 9 9-7 7-4-4 3-3-2-2-3 3Z"/>',
 'penguin':'<ellipse cx="24" cy="24" rx="15" ry="20" fill="#17252f"/><ellipse cx="24" cy="29" rx="10" ry="13" fill="#f2eadc"/><path d="m20 16 4 5 4-5Z" fill="#e9b56b"/><path d="M12 44h7m10 0h7"/><circle cx="19" cy="13" r="1.5" fill="#f2eadc"/><circle cx="29" cy="13" r="1.5" fill="#f2eadc"/>',
 'sled':'<path d="M8 10h26v12H8Zm0 12v15m26-15v15M4 37h35q5-1 5-7m-34 7v4h28M15 10v12m12-12v12"/>',
 'scarf':'<path d="M10 8c0-4 6-5 14-5s14 1 14 5v10H10Zm4 10v24l7-3 5 3V18m3 0v15l5 3 4-3V18" fill="#d46c51"/><path d="M14 24h12m3 3h9"/>',
 'cooking':'<path d="M5 22h28c0 12-6 19-14 19S5 34 5 22Zm28 4h11v5H32M13 16q-4-5 0-11m10 11q-4-5 0-11"/>',
 'ribbon':'<path d="M7 12q-4-9 5-5l12 10 12-10q9-4 5 5l-11 11 7 17-10-5-3 7-3-7-10 5 7-17Z" fill="#d46c51"/><rect x="20" y="15" width="8" height="9" rx="2" fill="#e9b56b"/>',
 'plate':'<circle cx="24" cy="24" r="13"/><circle cx="24" cy="24" r="8"/><path d="M6 7v14m-3-14v9q3 6 6 0V7M6 21v20m36-34v34m0-34q-6 9-6 15h6"/>',
 'red-square':'<rect x="6" y="6" width="36" height="36" rx="2" fill="#c32e30" stroke="none"/>','red-circle':'<circle cx="24" cy="24" r="18" fill="#c32e30" stroke="none"/>','orange-circle':'<circle cx="24" cy="24" r="18" fill="#eb851f" stroke="none"/>','blue-circle':'<circle cx="24" cy="24" r="18" fill="#2860d4" stroke="none"/>','red-heart':'<path d="M24 42 7 25C-5 11 13-1 24 13 35-1 53 11 41 25Z" fill="#c32e30" stroke="none"/>'
};
const entries=JSON.parse(fs.readFileSync('public/assets/logic/catalog.json'));
const ink='#17252f';
const imported=fs.existsSync('public/assets/logic/illustrations-sources.json')?new Set(JSON.parse(fs.readFileSync('public/assets/logic/illustrations-sources.json')).map(e=>e.slug)):new Set();
for(const e of entries){if(imported.has(e.slug)){if(!fs.existsSync('public/assets/logic/'+e.slug+'.svg'))throw Error('Отсутствует лицензированный рисунок '+e.slug);continue;}const [lib,id]=(map[e.slug]??'').split(':');let svg;if(lib==='park'){if(typeof park[id]!=='function')throw Error('Нет IconPark '+id);svg=park[id]({theme:'two-tone',size:256,strokeWidth:2.7,fill:[ink,'#e9b56b', '#e9b56b',ink]});}else if(lib==='lucide'||lib==='tabler'){const folder=lib==='lucide'?lucide:tabler;svg=fs.readFileSync(path.join(folder,id+'.svg'),'utf8').replace(/width="24"/,'width="256"').replace(/height="24"/,'height="256"').replaceAll('currentColor',ink).replace(/stroke-width="2"/,'stroke-width="1.45"');}else if(lib==='custom'&&custom[id])svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="256" height="256" fill="none" color="${ink}" stroke="${ink}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${custom[id]}</svg>`;else throw Error('Нет иллюстрации для '+e.slug);fs.writeFileSync(`public/assets/logic/${e.slug}.svg`,svg);e.legacySource=e.legacySource??e.source;e.vectorSource=map[e.slug];e.source=map[e.slug];}
fs.writeFileSync('public/assets/logic/catalog.json',JSON.stringify(entries,null,2)+'\n');
fs.writeFileSync('public/assets/avatar-roster.js',`// Стабильные ID персонажей и лицензированные SVG Open Peeps.\nexport const AVATARS=Object.freeze(${JSON.stringify(people.map((p,id)=>({name:p[0],asset:String(id)})),null,2)});\nexport const answerLetter=i=>"АБВГДЕ"[i]??String(i+1);\n`);
console.log(`Подготовлено ${entries.length} подсказок и ${people.length*Object.keys(faces).length} состояний героев.`);
