# In-hub v3 (Vercel)
**Deploy:** push this folder to GitHub → vercel.com/new → import (Express is auto-detected).
1. Database: create a free Turso DB (or add Turso from the Vercel Marketplace). Set `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`.
2. Storage: Project → Storage → create a **Blob** store with **Public** access (this adds `BLOB_READ_WRITE_TOKEN`).
3. Env vars: `ADMIN_USER`, `ADMIN_PASSWORD`, `SECRET_KEY` (see `.env.example`). Deploy. Log in as the admin → Admin page to create accounts.
**Local:** copy `.env.example` to `.env`, then `npm install && npm start` (no Turso vars = local SQLite file in `data/`).
**Import old users:** `npm run migrate -- <old accents folder>`.
**Rebuild the upload bundle** (only if you change `client/blob.js`): `npm run build:client`.
