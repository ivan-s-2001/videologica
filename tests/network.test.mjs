import test from 'node:test';
import assert from 'node:assert/strict';
import {networkInfo} from '../src/network.mjs';
test('локальные сети: физический Wi-Fi раньше VPN и виртуальных адаптеров, исключаем loopback',()=>{
 const ip=(address,family='IPv4',internal=false)=>({address,family,internal});
 const {addresses,networks}=networkInfo({
  'wg1.int': [ip('10.42.1.5')],
  'Ethernet 2':[ip('192.168.56.1')],
  'vEthernet (Default Switch)':[ip('172.25.16.1')],
  'Беспроводная сеть':[ip('192.168.8.237'),ip('fe80::a','IPv6')],
  'Wi-Fi duplicate':[ip('192.168.8.237')],
  'Loopback':[ip('127.0.0.1','IPv4',true),ip('127.0.0.2'),ip('0.0.0.0'),ip('224.0.0.1'),ip('169.254.1.2')],
 });
 assert.deepEqual(addresses,['192.168.8.237','192.168.56.1','172.25.16.1','10.42.1.5']);
 assert.equal(networks[0].address,'192.168.8.237');
 assert.deepEqual(networkInfo({}),{addresses:[],networks:[]});
});
