import {isIPv4} from "node:net";
// Wi-Fi и проводная сеть выше туннелей и виртуальных адаптеров.
// Из os.networkInterfaces нельзя вывести доступность телефона: оставляем выбор сети.
export function listLanInterfaces(interfaces){
 const rank=name=>/wi.?fi|wireless|беспровод|wlan/i.test(name)?0:/vpn|wireguard|wg\d|hyper-v|vmware|virtual|vethernet|virtualbox|vbox|wsl|tun|tap/i.test(name)?3:1;
 const entries=Object.entries(interfaces??{}).flatMap(([name,list])=>(list??[]).map(a=>({...a,name})))
  .filter(a=>!a.internal&&(a.family==="IPv4"||a.family===4)&&isIPv4(a.address)&&!/^127\.|^169\.254\.|^0\./.test(a.address)&&Number(a.address.split(".")[0])<224)
  .sort((a,b)=>rank(a.name)-rank(b.name)||a.name.localeCompare(b.name,"ru")||a.address.localeCompare(b.address));
 const seen=new Set();return entries.filter(a=>{if(seen.has(a.address))return false;seen.add(a.address);return true}).map(a=>({name:a.name,address:a.address}));
}
export const networkInfo=interfaces=>{const networks=listLanInterfaces(interfaces);return {networks,addresses:networks.map(n=>n.address)}};
