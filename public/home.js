(async()=>{const me=await needLogin();$('#me').textContent=me.name;$('#adm').hidden=me.role!=='admin';
const load=async()=>{const l=await api('/api/chats'),n=l.reduce((a,c)=>a+c.unread,0);document.title=(n?`(${n}) `:'')+'In-hub | home';$('#cl').replaceChildren(...l.map(c=>h('a',{href:'chat.html?c='+encodeURIComponent(c.name),className:c.unread?'new':''},c.name,c.unread?h('span',{className:'dot',title:'new messages'},c.unread):'')))};
load();setInterval(()=>document.hidden||load(),3000);
$('#s').onsubmit=e=>{e.preventDefault();if($('#sh').value.trim())openChat($('#sh').value,$('#err'))};
$('#out').onclick=async()=>{await api('/api/logout','POST');location.href='/'}})();
