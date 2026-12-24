import test from 'node:test';
import assert from 'node:assert/strict';
import {visualCluePages} from '../public/assets/clue-pages.js';
test('Много подсказок разбиваются на последовательные кадры без потери текста и порядка',()=>{
 const rows=Array.from({length:6},(_,r)=>Array.from({length:12},(_,i)=>i%2?'@gem-stone':('Очень длинная строка '+r+':'+i).repeat(4).slice(0,100)));
 const result=visualCluePages(rows);assert(result.compact);assert(result.pages.length>2);
 const flat=result.pages.flatMap(p=>p.flatMap(x=>x.tokens.map((t,i)=>[x.row,x.start+i,t])));
 assert.deepEqual(flat,rows.flatMap((r,i)=>r.map((t,j)=>[i,j,t])));
 assert(result.pages.every(p=>p.length<=2&&p.every(r=>r.tokens.length<=6)));
 assert.deepEqual(visualCluePages([['@key','+','@hand']]),{compact:false,pages:[[{row:0,start:0,tokens:['@key','+','@hand']}]]});
});
