// Настройки персонажа: только локальные, лицензированные части Open Peeps.
export const HEADS=Object.freeze([
 ['short1','Короткие'],['short2','Короткие с пробором'],['short3','Взъерошенные'],['short4','Уложенные'],['short5','Короткие волны'],['pomp','Помпадур'],['flatTop','Площадка'],['mohawk2','Ирокез'],['shaved1','Очень короткие'],['noHair1','Без волос'],
 ['medium1','Средние'],['mediumStraight','Каре'],['mediumBangs2','Чёлка'],['long','Длинные'],['longBangs','Длинные с чёлкой'],['longCurly','Длинные локоны'],['longAfro','Длинные кудри'],['afro','Афро'],['bun2','Пучок'],['buns','Два пучка'],['dreads1','Дреды'],['cornrows','Косички'],['grayMedium','Седые'],['hatBeanie','Шапка'],['hatHip','Шапка набок'],['hijab','Платок'],['turban','Тюрбан'],['bear','Мишка']
]);
export const ACCESSORIES=Object.freeze([['none','Без очков'],['glasses','Тонкая оправа'],['glasses2','Круглые очки'],['glasses3','Классическая оправа'],['glasses4','Широкая оправа'],['glasses5','Прямоугольные очки'],['sunglasses','Солнцезащитные'],['sunglasses2','Тёмные очки'],['eyepatch','Повязка']]);
export const FACIAL_HAIR=Object.freeze([['none','Без бороды'],['chin','На подбородке'],['full','Борода'],['full2','Густая борода'],['goatee1','Эспаньолка'],['moustache1','Усы'],['moustache6','Пышные усы']]);
export const SKINS=Object.freeze([['ffdbb4','Светлый'],['edb98a','Тёплый'],['d08b5b','Загорелый'],['ae5d29','Смуглый'],['694d3d','Тёмный']]);
export const HAIRS=Object.freeze([['2c1b18','Чёрный'],['353442','Графитовый'],['4a312c','Тёмно-каштановый'],['724133','Каштановый'],['a55728','Рыжий'],['b58143','Русый'],['d6b370','Блонд'],['e8e1e1','Седой'],['c93305','Красный'],['f59797','Розовый']]);
export const SHIRTS=Object.freeze([['e9b56b','Горчичный'],['353442','Графитовый'],['dce0bb','Шалфейный'],['d46c51','Терракотовый'],['b5c5b5','Мятный'],['6b90ac','Голубой'],['7d6598','Сиреневый'],['b75e77','Малиновый'],['f4ede0','Молочный'],['315b54','Зелёный']]);
const raw=[
 ['short1','glasses','e9b56b','353442','edb98a'],['longCurly','none','e9b56b','724133','ffdbb4'],['pomp','none','dce0bb','2c1b18','edb98a'],['mediumBangs2','sunglasses','d46c51','2c1b18','ffdbb4'],
 ['flatTop','glasses2','b5c5b5','2c1b18','d08b5b'],['bun2','none','d46c51','a55728','edb98a'],['mohawk2','none','b5c5b5','2c1b18','ffdbb4'],['short4','none','e9b56b','724133','ae5d29'],
 ['hatBeanie','glasses3','d46c51','2c1b18','edb98a'],['grayMedium','none','dce0bb','e8e1e1','ffdbb4'],['mediumStraight','none','b5c5b5','b58143','ffdbb4'],['longBangs','glasses4','e9b56b','2c1b18','d08b5b'],
 ['short3','glasses5','d46c51','4a312c','edb98a'],['afro','none','dce0bb','2c1b18','694d3d'],['hatHip','none','e9b56b','a55728','ffdbb4'],['longAfro','none','b5c5b5','2c1b18','ae5d29']
];
export const PRESET_LOOKS=Object.freeze(raw.map(([head,accessory,shirt,hair,skin])=>Object.freeze({head,accessory,shirt,hair,skin,beard:'none'})));
const options={head:HEADS,accessory:ACCESSORIES,shirt:SHIRTS,hair:HAIRS,skin:SKINS,beard:FACIAL_HAIR};
export const FACES=Object.freeze({idle:'smile',think:'serious',ready:'cheeky',cheer:'smileBig',miss:'tired'});
export function validateLook(raw){
 if(raw===undefined||raw===null)return null;
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==Object.keys(options).length||Object.keys(raw).some(k=>!Object.hasOwn(options,k)))throw Error('Некорректные настройки персонажа');
 const look={};for(const k of Object.keys(options)){if(typeof raw[k]!=='string'||!options[k].some(([v])=>v===raw[k]))throw Error('Недоступная настройка персонажа');look[k]=raw[k];}return look;
}
export function normalizeLook(avatar,raw){
 const look=validateLook(raw);if(!look)return null;
 const preset=PRESET_LOOKS[avatar];if(!preset)throw Error('Неизвестный персонаж');
 return Object.keys(look).every(k=>look[k]===preset[k])?null:look;
}
export function customAvatarUrl(avatar,pose,look){
 if(!look)return './assets/characters/'+avatar+'-'+pose+'.svg';
 return '/api/avatar.svg?'+new URLSearchParams({base:String(avatar),pose,...look}).toString();
}
