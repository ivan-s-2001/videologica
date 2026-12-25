const stand=document.querySelector("#stand"),status=document.querySelector("#status");
function screen(label,src,width,height){
 const section=document.createElement("section");section.className="screen";
 const title=document.createElement("label");title.textContent=label;
 const holder=document.createElement("div");holder.className="holder";
 const device=document.createElement("div");device.className="device";
 const frame=document.createElement("iframe");frame.title=label;frame.src=src;frame.width=width;frame.height=height;
 // Внутренний viewport всегда соответствует реальному ТВ/телефону; меняется лишь масштаб.
 device.append(frame);holder.append(device);section.append(title,holder);
 new ResizeObserver(()=>{const scale=Math.min(holder.clientWidth/width,holder.clientHeight/height);device.style.width=width*scale+"px";device.style.height=height*scale+"px";frame.style.transform="scale("+scale+")"}).observe(holder);
 return section;
}
try{
 const res=await fetch("/api/lobby",{cache:"no-store"}),room=await res.json();
 if(!res.ok||!room.testMode)throw Error("Откройте приложение с параметром --test-mode.");
 const tv=screen("ТЕЛЕВИЗОР · 1920 × 1080","/?lobby=1",1920,1080);
 const phones=document.createElement("div");phones.className="phones";
 for(let i=1;i<=5;i++)phones.append(screen("ПУЛЬТ "+i+" · 390 × 844","http://127.0.0.1:"+room.testPorts[(i-1)%2]+"/join?room="+encodeURIComponent(room.code)+"&slot="+i,390,844));
 stand.append(tv,phones);status.textContent="Комната "+room.code+" · Подключите пять игроков по одному. Обычная игра работает независимо.";
}catch(e){stand.className="error";stand.textContent=e.message;status.textContent="Тестовый стенд не запущен";}
