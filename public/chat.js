const c=new URLSearchParams(location.search).get('c');if(!c)location.href='home.html';
$('#t').textContent=c;document.title='In-hub | chat : '+c;
let last=0;const seen=new Set();
function bubble(m){const d=h('div',{className:'chatuser '+(m.mine?'mine':'other')},h('h6',{},m.mine?'you':c));
  if(m.body)d.append(h('h4',{style:'white-space:pre-wrap;overflow-wrap:anywhere'},m.body));
  if(m.fname)d.append(m.fid?h('h4',{},h('a',{href:'/api/files/'+m.fid,download:m.fname},'📎 '+m.fname+' · '+fmt(m.size))):h('h4',{},'📎 '+m.fname+' (removed)'));return d}
async function load(){const b=$('#chat'),first=!last,near=b.scrollTop<150;try{for(const m of await api(`/api/messages/${encodeURIComponent(c)}?after=${last}`)){if(seen.has(m.id))continue;seen.add(m.id);last=Math.max(last,m.id);b.prepend(bubble(m))}}catch{location.href='home.html'}if(first||near)b.scrollTop=0}
let me;needLogin().then(m=>{me=m;load();setInterval(()=>document.hidden||load(),2000)});
$('#send').onsubmit=async e=>{e.preventDefault();const t=$('#text'),body=t.value.trim();if(!body)return;t.value='';try{await api('/api/messages/'+encodeURIComponent(c),'POST',{body});load()}catch(x){t.value=body;alert(x.message)}};
$('#text').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#send').requestSubmit()}};
// big files go straight from the browser to Vercel Blob (multipart, parallel parts)
$('#clip').onclick=()=>$('#file').click();$('#file').onchange=e=>{for(const f of e.target.files)up(f);e.target.value=''};
async function up(f){const fill=h('i'),txt=h('span',{},f.name),bar=h('div',{className:'up'},fill,txt),t0=performance.now();$('#ups').append(bar);
  try{const r=await InhubBlob.upload(`u${me.id}/${f.name}`,f,{access:'public',handleUploadUrl:'/api/blob',clientPayload:c,multipart:true,
    onUploadProgress:p=>{fill.style.width=p.percentage+'%';txt.textContent=`${f.name} · ${fmt(p.loaded/((performance.now()-t0)/1000))}/s · ${Math.round(p.percentage)}%`}});
    await api('/api/files','POST',{url:r.url,name:f.name,peer:c});bar.remove();load()}catch(e){bar.style.color='red';txt.textContent=f.name+' · '+e.message}}
