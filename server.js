'use strict';
const express=require('express'),path=require('path'),crypto=require('crypto'),{db,SCHEMA,all,q,run,hash,check,enc,dec}=require('./db');
const {handleUpload}=require('@vercel/blob/client'),{head,del}=require('@vercel/blob');
const MAX=(+process.env.MAX_UPLOAD_GB||0)*2**30||Infinity,bad=(res,c,m)=>res.status(c).json({error:m}),str=v=>String(v||'').trim();
const ready=(async()=>{await db.executeMultiple(SCHEMA);
  if(!await q("SELECT 1 FROM users WHERE role='admin'")){const u=process.env.ADMIN_USER||'admin',p=process.env.ADMIN_PASSWORD;if(!p&&process.env.VERCEL)throw Error('Set ADMIN_PASSWORD');const pw=p||crypto.randomBytes(9).toString('base64url');
    await run("INSERT OR IGNORE INTO users(name,email,hash,pw,role,created) VALUES(?,?,?,?,'admin',?)",u,u+'@localhost',hash(pw),enc(pw),Date.now());if(!p)console.log(`\n  ADMIN LOGIN  user: ${u}  password: ${pw}  (shown once)\n`)}
  await run('DELETE FROM sessions WHERE exp<?',Date.now())})();
ready.catch(e=>console.error(e));

const app=express();app.disable('x-powered-by');app.set('trust proxy',1);
app.use(async(req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});
  if(!['GET','HEAD'].includes(req.method)&&req.path!=='/api/blob'&&req.headers['x-inhub']!=='1')return bad(res,403,'Forbidden'); // CSRF guard (cookies are SameSite=Strict too)
  await ready;next()});
app.use(express.json({limit:'64kb'}));app.use((req,res,next)=>{req.body??={};next()});
// Vercel serves public/ from its CDN; locally Express serves it. On Vercel, send / to the CDN's index page.
if(process.env.VERCEL)app.get('/',(req,res)=>res.redirect('/index.html'));else app.use(express.static(path.join(__dirname,'public')));
app.get('/api/health',(_,res)=>res.json({ok:1}));

const sid=r=>(/(?:^|; )sid=([\w-]+)/.exec(r.headers.cookie||'')||[])[1];
const need=async(req,res,next)=>{const t=sid(req),u=t&&await q('SELECT u.id,u.name,u.role,u.banned,u.email FROM sessions s JOIN users u ON u.id=s.uid WHERE s.token=? AND s.exp>?',t,Date.now());if(!u)return bad(res,401,'Not signed in');if(u.banned)return bad(res,403,'Your account is banned');req.user=u;next()};
const adminOnly=(req,res,next)=>req.user.role==='admin'?next():bad(res,403,'Admins only');
const startSession=async(req,res,uid)=>{const t=crypto.randomBytes(32).toString('base64url');await run('INSERT INTO sessions VALUES(?,?,?)',t,uid,Date.now()+7*864e5);res.set('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${req.secure?'; Secure':''}`)};
const hits=new Map(),limited=ip=>{const n=(hits.get(ip)||0)+1;hits.set(ip,n);if(hits.size>5e3)hits.clear();return n>20}; // per-instance, best effort
const NAME=/^[a-z0-9_-]{3,24}$/,MAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

app.post('/api/login',async(req,res)=>{if(limited(req.ip))return bad(res,429,'Too many attempts, try again later');
  const u=await q('SELECT id,hash,banned FROM users WHERE name=?',str(req.body.name).toLowerCase());
  if(!u||!check(String(req.body.password||''),u.hash))return bad(res,401,'Wrong username or password');if(u.banned)return bad(res,403,'Your account is banned');await startSession(req,res,u.id);res.json({ok:1})});
app.post('/api/logout',need,async(req,res)=>{await run('DELETE FROM sessions WHERE token=?',sid(req));res.set('Set-Cookie','sid=; Max-Age=0; Path=/').json({ok:1})});
app.get('/api/me',need,(req,res)=>res.json(req.user));
app.post('/api/password',need,async(req,res)=>{const cur=String(req.body.current||''),pw=String(req.body.password||''),u=await q('SELECT hash FROM users WHERE id=?',req.user.id);
  if(!check(cur,u.hash))return bad(res,401,'Current password is wrong');if(pw.length<8)return bad(res,400,'New password must be at least 8 characters');if(pw===cur)return bad(res,400,'Choose a different password');
  await run('UPDATE users SET hash=?,pw=? WHERE id=?',hash(pw),enc(pw),req.user.id);await run('DELETE FROM sessions WHERE uid=? AND token!=?',req.user.id,sid(req));res.json({ok:1})});

const peerOf=async(req,res,n=req.params.peer)=>{const p=await q('SELECT id,name FROM users WHERE name=? AND banned=0',String(n||'').toLowerCase());if(!p||p.id===req.user.id){bad(res,404,'User not found');return}return p};
app.get('/api/users/:peer',need,async(req,res)=>{const p=await peerOf(req,res);if(p)res.json({name:p.name})});
app.get('/api/chats',need,async(req,res)=>{const i=req.user.id;res.json(await all('SELECT u.name,MAX(m.id) last,(SELECT COUNT(*) FROM messages x WHERE x.src=u.id AND x.dst=? AND x.id>COALESCE((SELECT last FROM reads WHERE uid=? AND peer=u.id),0)) unread FROM messages m JOIN users u ON u.id=CASE WHEN m.src=? THEN m.dst ELSE m.src END WHERE m.src=? OR m.dst=? GROUP BY u.id ORDER BY last DESC',i,i,i,i,i))});
app.get('/api/messages/:peer',need,async(req,res)=>{const p=await peerOf(req,res);if(!p)return;const i=req.user.id;
  await run('INSERT INTO reads(uid,peer,last) SELECT ?,?,COALESCE(MAX(id),0) FROM messages WHERE (src=? AND dst=?) OR (src=? AND dst=?) ON CONFLICT(uid,peer) DO UPDATE SET last=excluded.last',i,p.id,i,p.id,p.id,i);
  res.json((await all('SELECT m.id,m.src=? mine,m.body,m.ts,m.file fid,m.fname,f.size FROM messages m LEFT JOIN files f ON f.id=m.file WHERE ((m.src=? AND m.dst=?) OR (m.src=? AND m.dst=?)) AND m.id>? ORDER BY m.id DESC LIMIT 200',i,i,p.id,p.id,i,+req.query.after||0)).reverse().map(m=>({...m,mine:!!m.mine})))});
app.post('/api/messages/:peer',need,async(req,res)=>{const p=await peerOf(req,res);if(!p)return;const body=str(req.body.body).slice(0,4000);if(!body)return bad(res,400,'Empty message');
  await run('INSERT INTO messages(src,dst,body,ts) VALUES(?,?,?,?)',req.user.id,p.id,body,Date.now());res.json({ok:1})});

// Files: the browser uploads straight to Vercel Blob (multipart, any size, parallel parts); the function only issues a token and records the result.
app.post('/api/blob',need,async(req,res)=>{try{res.json(await handleUpload({body:req.body,request:req,onBeforeGenerateToken:async(pathname,payload)=>{
  if(!pathname.startsWith(`u${req.user.id}/`))throw Error('Bad upload path');const p=await q('SELECT id FROM users WHERE name=? AND banned=0',str(payload).toLowerCase());if(!p||p.id===req.user.id)throw Error('User not found');
  return{addRandomSuffix:true,...(MAX<Infinity&&{maximumSizeInBytes:MAX})}}}))}catch(e){bad(res,400,e.message)}});
app.post('/api/files',need,async(req,res)=>{const p=await peerOf(req,res,req.body.peer);if(!p)return;const url=str(req.body.url);
  if(!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//.test(url))return bad(res,400,'Bad file URL');
  let b;try{b=await head(url)}catch{return bad(res,400,'File not found in storage')}
  if(!b.pathname.startsWith(`u${req.user.id}/`))return bad(res,403,'Not your upload');if(await q('SELECT 1 FROM files WHERE url=?',url))return bad(res,409,'Already registered');
  const name=path.basename(str(req.body.name)).slice(0,200)||'file',now=Date.now(),f=await run('INSERT INTO files(owner,name,size,url,ts) VALUES(?,?,?,?,?)',req.user.id,name,b.size,url,now);
  await run('INSERT INTO messages(src,dst,file,fname,ts) VALUES(?,?,?,?,?)',req.user.id,p.id,f.id,name,now);res.json({ok:1})});
app.get('/api/files/:id',need,async(req,res)=>{const f=await q('SELECT * FROM files WHERE id=?',+req.params.id),i=req.user.id;
  if(!f||!(req.user.role==='admin'||f.owner===i||await q('SELECT 1 FROM messages WHERE file=? AND (src=? OR dst=?)',f.id,i,i)))return bad(res,404,'File not found');
  res.redirect(f.url+'?download=1')}); // served by Blob/CDN: fast, resumable

// Admin: storage
const rm=async f=>{try{await del(f.url)}catch{}await run('UPDATE messages SET file=NULL WHERE file=?',f.id);await run('DELETE FROM files WHERE id=?',f.id)};
app.get('/api/admin/stats',need,adminOnly,async(req,res)=>{const t=await q('SELECT COUNT(*) n,COALESCE(SUM(size),0) b FROM files');
  res.json({count:t.n,used:t.b,dupBytes:(await q('SELECT COALESCE(SUM(size),0) b FROM files WHERE id NOT IN (SELECT MIN(id) FROM files GROUP BY name,size)')).b,
    users:await all('SELECT u.name,COUNT(*) n,SUM(f.size) bytes FROM files f JOIN users u ON u.id=f.owner GROUP BY u.id ORDER BY bytes DESC'),
    files:await all('SELECT f.id,f.name,f.size,f.ts,u.name owner,(SELECT COUNT(*) FROM files g WHERE g.name=f.name AND g.size=f.size) copies FROM files f JOIN users u ON u.id=f.owner ORDER BY f.size DESC LIMIT 200')})});
app.delete('/api/admin/files/:id',need,adminOnly,async(req,res)=>{const f=await q('SELECT * FROM files WHERE id=?',+req.params.id);if(!f)return bad(res,404,'File not found');await rm(f);res.json({ok:1})});
app.post('/api/admin/dedupe',need,adminOnly,async(req,res)=>{let freed=0;
  for(const g of await all('SELECT MIN(id) keep,name,size FROM files GROUP BY name,size HAVING COUNT(*)>1'))for(const d of await all('SELECT * FROM files WHERE name=? AND size=? AND id!=?',g.name,g.size,g.keep)){await run('UPDATE messages SET file=? WHERE file=?',g.keep,d.id);freed+=d.size;await rm(d)}
  res.json({freed})});

// Admin: accounts (only the admin creates them), passwords, bans, reviewing conversations
app.get('/api/admin/users',need,adminOnly,async(req,res)=>res.json((await all('SELECT id,name,email,role,banned,pw FROM users ORDER BY id')).map(u=>({...u,pw:u.pw?dec(u.pw):null}))));
app.post('/api/admin/users',need,adminOnly,async(req,res)=>{const name=str(req.body.name).toLowerCase(),pw=String(req.body.password||''),email=str(req.body.email).toLowerCase()||name+'@inhub.local';
  if(!NAME.test(name))return bad(res,400,'Username: 3-24 letters, numbers, _ or -');if(!MAIL.test(email))return bad(res,400,'Invalid email address');if(pw.length<8)return bad(res,400,'Password must be at least 8 characters');
  if(await q('SELECT 1 FROM users WHERE name=? OR email=?',name,email))return bad(res,409,'Username or email already in use');
  await run('INSERT INTO users(name,email,hash,pw,created) VALUES(?,?,?,?,?)',name,email,hash(pw),enc(pw),Date.now());res.json({ok:1})});
app.post('/api/admin/users/:id/ban',need,adminOnly,async(req,res)=>{const u=await q('SELECT id,role FROM users WHERE id=?',+req.params.id);if(!u||u.role==='admin')return bad(res,404,'User not found');const b=req.body.banned?1:0;
  await run('UPDATE users SET banned=? WHERE id=?',b,u.id);if(b)await run('DELETE FROM sessions WHERE uid=?',u.id);res.json({ok:1})});
app.delete('/api/admin/users/:id',need,adminOnly,async(req,res)=>{const u=await q('SELECT id,role FROM users WHERE id=?',+req.params.id);if(!u||u.role==='admin')return bad(res,404,'User not found');
  for(const f of await all('SELECT DISTINCT f.* FROM files f LEFT JOIN messages m ON m.file=f.id WHERE f.owner=? OR m.src=? OR m.dst=?',u.id,u.id,u.id))await rm(f); // their files + files sent to them
  await run('DELETE FROM messages WHERE src=? OR dst=?',u.id,u.id);await run('DELETE FROM reads WHERE uid=? OR peer=?',u.id,u.id);await run('DELETE FROM sessions WHERE uid=?',u.id);await run('DELETE FROM users WHERE id=?',u.id);res.json({ok:1})});
app.get('/api/admin/chats',need,adminOnly,async(req,res)=>res.json(await all('SELECT a.name a,b.name b,COUNT(*) n,MAX(m.ts) ts FROM messages m JOIN users a ON a.id=MIN(m.src,m.dst) JOIN users b ON b.id=MAX(m.src,m.dst) GROUP BY a.id,b.id ORDER BY ts DESC')));
app.get('/api/admin/chat',need,adminOnly,async(req,res)=>{const a=await q('SELECT id FROM users WHERE name=?',str(req.query.a)),b=await q('SELECT id FROM users WHERE name=?',str(req.query.b));if(!a||!b)return bad(res,404,'User not found');
  res.json((await all('SELECT id,src=? fromA,body,file fid,fname,ts FROM messages WHERE (src=? AND dst=?) OR (src=? AND dst=?) ORDER BY id LIMIT 1000',a.id,a.id,b.id,b.id,a.id)).map(m=>({...m,fromA:!!m.fromA})))});

app.use((e,req,res,next)=>{console.error(e);bad(res,e.status||500,e.status?e.message:'Server error')});
if(!process.env.VERCEL)app.listen(+process.env.PORT||5000,()=>console.log('In-hub on :'+(process.env.PORT||5000)));
module.exports=app; // Vercel runs this Express app as a single function
