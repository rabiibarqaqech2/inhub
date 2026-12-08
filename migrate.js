// Usage: npm run migrate -- <old "accents" folder>   (uses the same database as the app: Turso if TURSO_* are set)
'use strict';
const fs=require('fs'),path=require('path'),{db,SCHEMA,q,run,hash,enc}=require('./db');
(async()=>{const src=process.argv[2];if(!src)throw Error('usage: npm run migrate -- <old accents folder>');await db.executeMultiple(SCHEMA);
  for(const l of fs.readFileSync(path.join(src,'emails.csv'),'utf8').split(/\r?\n/)){const[n,e,...p]=l.split(',');if(n&&e){const pw=p.join(',').trim();await run('INSERT OR IGNORE INTO users(name,email,hash,pw,created) VALUES(?,?,?,?,?)',n.trim().toLowerCase(),e.trim().toLowerCase(),hash(pw),enc(pw),Date.now())}}
  let n=0;for(const a of fs.readdirSync(src,{withFileTypes:true}).filter(d=>d.isDirectory()))for(const f of fs.readdirSync(path.join(src,a.name))){
    const b=f.replace(/\.txt$/,'');if(a.name>b&&fs.existsSync(path.join(src,b,a.name+'.txt')))continue;const A=await q('SELECT id FROM users WHERE name=?',a.name),B=await q('SELECT id FROM users WHERE name=?',b);if(!A||!B)continue;
    for(const line of fs.readFileSync(path.join(src,a.name,f),'utf8').split(/\r?\n/)){const[who,...r]=line.split('|||'),body=r.join('|||').replace(/<br>/g,'\n').trim();if(!who||!body)continue;who==='user'?await run('INSERT INTO messages(src,dst,body,ts) VALUES(?,?,?,?)',A.id,B.id,body,Date.now()):await run('INSERT INTO messages(src,dst,body,ts) VALUES(?,?,?,?)',B.id,A.id,body,Date.now());n++}}
  console.log('migrated users + '+n+' messages')})().catch(e=>{console.error(e.message);process.exit(1)});
