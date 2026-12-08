'use strict';
// SQL database: Turso/libSQL (SQLite-compatible, hosted). Without TURSO_DATABASE_URL it uses a local file for development.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
let url=process.env.TURSO_DATABASE_URL;
if(!url){if(process.env.VERCEL)throw Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN');const d=process.env.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(d,{recursive:true});url='file:'+path.join(d,'inhub.db')}
// remote Turso: pure-JS web client over HTTPS (safe on Vercel); local dev file: Node client
const {createClient}=url.startsWith('file:')?require('@libsql/client'):require('@libsql/client/web');
const db=createClient({url:url.replace(/^libsql:/,'https:'),authToken:process.env.TURSO_AUTH_TOKEN});
const SCHEMA=`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL,email TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,pw TEXT,banned INTEGER NOT NULL DEFAULT 0,role TEXT NOT NULL DEFAULT 'user',created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER NOT NULL,exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY,owner INTEGER NOT NULL,name TEXT NOT NULL,size INTEGER NOT NULL,url TEXT UNIQUE NOT NULL,ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,src INTEGER NOT NULL,dst INTEGER NOT NULL,body TEXT NOT NULL DEFAULT '',file INTEGER,fname TEXT,ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reads(uid INTEGER NOT NULL,peer INTEGER NOT NULL,last INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid,peer));
CREATE INDEX IF NOT EXISTS m_pair ON messages(src,dst,id);`;
const all=async(s,...a)=>{const r=await db.execute({sql:s,args:a});return r.rows.map(x=>Object.fromEntries(r.columns.map((c,i)=>[c,x[i]])))};
const q=async(s,...a)=>(await all(s,...a))[0];
const run=async(s,...a)=>{const r=await db.execute({sql:s,args:a});return{id:Number(r.lastInsertRowid),n:r.rowsAffected}};
let KEY;if(process.env.SECRET_KEY)KEY=crypto.createHash('sha256').update(process.env.SECRET_KEY).digest();
else{if(process.env.VERCEL)throw Error('Set SECRET_KEY');const kf=path.join(process.env.DATA_DIR||path.join(__dirname,'data'),'secret.key');fs.mkdirSync(path.dirname(kf),{recursive:true});if(!fs.existsSync(kf))fs.writeFileSync(kf,crypto.randomBytes(32),{mode:0o600});KEY=fs.readFileSync(kf)}
// admin-viewable passwords are stored AES-256-GCM encrypted with SECRET_KEY
const enc=t=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',KEY,iv),b=Buffer.concat([c.update(t,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]).toString('base64')};
const dec=s=>{try{const b=Buffer.from(s,'base64'),x=crypto.createDecipheriv('aes-256-gcm',KEY,b.subarray(0,12));x.setAuthTag(b.subarray(12,28));return Buffer.concat([x.update(b.subarray(28)),x.final()]).toString('utf8')}catch{return null}};
const hash=p=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+crypto.scryptSync(p,s,64).toString('hex')};
const check=(p,h)=>{try{const[s,k]=h.split(':'),a=crypto.scryptSync(p,Buffer.from(s,'hex'),64),b=Buffer.from(k,'hex');return a.length===b.length&&crypto.timingSafeEqual(a,b)}catch{return false}};
module.exports={db,SCHEMA,all,q,run,hash,check,enc,dec};
