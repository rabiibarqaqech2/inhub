'use strict';
const $=s=>document.querySelector(s),h=(t,a={},...k)=>{const e=Object.assign(document.createElement(t),a);e.append(...k);return e};
const api=async(url,method='GET',json)=>{const r=await fetch(url,{method,headers:{'x-inhub':'1',...(json&&{'content-type':'application/json'})},body:json&&JSON.stringify(json)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||r.statusText);return d};
const fmt=b=>{const u=['B','KB','MB','GB','TB'];let i=0;b=b||0;while(b>=1024&&i<4){b/=1024;i++}return b.toFixed(i?1:0)+' '+u[i]};
const needLogin=()=>api('/api/me').catch(()=>{location.href='/';return new Promise(()=>{})});
const openChat=async(n,err)=>{n=n.trim().toLowerCase();try{await api('/api/users/'+encodeURIComponent(n));location.href='chat.html?c='+encodeURIComponent(n)}catch(e){err.textContent=e.message}};
