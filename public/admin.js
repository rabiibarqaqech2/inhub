api('/api/me').then(m=>{if(m.role!=='admin')location.href='home.html'},()=>location.href='/');
const fail=e=>alert(e.message);
async function users(){const l=await api('/api/admin/users');$('#ul').replaceChildren(...l.map(u=>{const pw=h('code',{},'••••••'),sh=h('button',{className:'ghost'},'show');sh.onclick=()=>{pw.textContent=pw.textContent==='••••••'?(u.pw??'(unknown)'):'••••••'};
  const r=h('div',{className:'row'},h('span',{},u.name+(u.role==='admin'?' (admin) ':' '),u.banned?h('b',{className:'tag'},'banned'):''),pw,sh);
  if(u.role!=='admin'){const b=h('button',{className:u.banned?'ghost':'danger'},u.banned?'unban':'ban');b.onclick=()=>api(`/api/admin/users/${u.id}/ban`,'POST',{banned:!u.banned}).then(users,fail);r.append(b)}return r}))}
$('#gen').onclick=()=>{$('#np').value=[...crypto.getRandomValues(new Uint8Array(12))].map(x=>'abcdefghjkmnpqrstuvwxyz23456789'[x%31]).join('')};
$('#nu').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/users','POST',{name:$('#nn').value,password:$('#np').value});$('#nn').value=$('#np').value='';$('#uerr').textContent='';users()}catch(x){$('#uerr').textContent=x.message}};
async function chats(){const l=await api('/api/admin/chats');$('#cc').replaceChildren(...l.map(c=>{const b=h('button',{className:'ghost'},'open');b.onclick=()=>view(c);return h('div',{className:'row'},h('span',{},`${c.a} ↔ ${c.b}`),h('small',{},c.n+' msgs'),b)}))}
async function view(c){const l=await api(`/api/admin/chat?a=${encodeURIComponent(c.a)}&b=${encodeURIComponent(c.b)}`);
  $('#cv').replaceChildren(h('b',{},`${c.a} ↔ ${c.b}`),...l.map(m=>h('div',{className:'row'},h('small',{},new Date(m.ts).toLocaleString()),h('span',{},h('b',{},(m.fromA?c.a:c.b)+': '),m.body||'',m.fname?(m.fid?h('a',{href:'/api/files/'+m.fid,download:m.fname},'📎 '+m.fname):'📎 '+m.fname+' (removed)'):''))))}
async function storage(){const s=await api('/api/admin/stats'),d=h('button',{},`remove probable duplicates (frees ${fmt(s.dupBytes)})`);d.disabled=!s.dupBytes;d.onclick=()=>api('/api/admin/dedupe','POST').then(storage,fail);
  $('#ab').replaceChildren(h('p',{},`Stored files: ${s.count} · ${fmt(s.used)}`),h('small',{},s.users.map(u=>`${u.name}: ${fmt(u.bytes)} (${u.n})`).join(' · ')||'No uploads yet'),d,h('h3',{},'largest files'),
    ...s.files.map(f=>{const x=h('button',{className:'danger'},'delete');x.onclick=()=>{if(confirm('Delete '+f.name+' for everyone?'))api('/api/admin/files/'+f.id,'DELETE').then(storage,fail)};return h('div',{className:'row'},h('span',{},f.name),h('small',{},`${f.owner} · ${fmt(f.size)}${f.copies>1?' · probable duplicate':''}`),x)}))}
users();chats();storage();
