'use strict';
const TTL = 30 * 60 * 1000;
const rights = Object.freeze({ ncp: 'accessNcp', 'status-gizi': 'accessApp2' });
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };
class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function validProfile(p) { return !!p && p.active === true && ['admin','user'].includes(p.role) && typeof p.name === 'string' && p.name.trim().length > 0; }
function sessionCookie(req) {
  const matches = (req.headers.cookie || '').split(';').map(x => x.trim()).filter(x=>x.startsWith('__session='));
  if (matches.length !== 1) return '';
  const value = matches[0].slice('__session='.length);
  return /^[\w.-]{30,8192}$/.test(value) ? value : '';
}
function createGateway({ auth, db, sheets, pages, origins }) {
  async function profile(uid) {
    const p = (await db.collection('users').doc(uid).get()).data();
    if (!validProfile(p)) throw new Problem(403,'Akun tidak aktif atau profil tidak tersedia.');
    return p;
  }
  async function session(req) {
    const c = sessionCookie(req);
    if (!c) throw new Problem(401,'Silakan masuk melalui portal.');
    let decoded;
    try { decoded = await auth.verifySessionCookie(c, true); }
    catch { throw new Problem(401,'Sesi tidak berlaku. Silakan masuk kembali.'); }
    return { uid: decoded.uid, p: await profile(decoded.uid) };
  }
  function requireRight(p, app) {
    if (!Object.hasOwn(rights, app) || p[rights[app]] !== true) throw new Problem(403,'Akses aplikasi tidak diberikan.');
  }
  function requirePost(req) {
    if (req.method !== 'POST') throw new Problem(405,'Metode tidak diizinkan.');
    if (!origins.includes(req.headers.origin)) throw new Problem(403,'Asal permintaan tidak diizinkan.');
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new Problem(415,'Gunakan JSON.');
    if (Buffer.byteLength(JSON.stringify(req.body || {})) > 256 * 1024) throw new Problem(413,'Permintaan terlalu besar.');
  }
  return async (req,res) => {
    res.set('Cache-Control','private, no-store, max-age=0');
    res.set('X-Content-Type-Options','nosniff');
    res.set('X-Frame-Options','DENY');
    res.set('Referrer-Policy','no-referrer');
    res.set('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");
    const route = req.path.replace(/\/$/, '') || '/';
    const page = /^\/apps\/(ncp|status-gizi)$/.exec(route);
    try {
      if (route === '/api/session' && req.method === 'POST') {
        requirePost(req);
        const idToken = req.body?.idToken;
        if (typeof idToken !== 'string' || idToken.length > 8192) throw new Problem(400,'Token tidak valid.');
        let decoded;
        try { decoded = await auth.verifyIdToken(idToken,true); }
        catch { throw new Problem(401,'Token tidak berlaku.'); }
        if (!Number.isFinite(decoded.auth_time) || Date.now()/1000 - decoded.auth_time > 300) throw new Problem(401,'Silakan keluar dan masuk kembali untuk membuat sesi.');
        await profile(decoded.uid);
        const c = await auth.createSessionCookie(idToken,{ expiresIn:TTL });
        res.cookie('__session',c,{ ...cookieOptions,maxAge:TTL });
        return res.json({ok:true,uid:decoded.uid});
      }
      if (route === '/api/logout') {
        requirePost(req);
        res.clearCookie('__session',cookieOptions);
        return res.json({ok:true});
      }
      if (route === '/api/session' && req.method === 'GET') {
        const {uid}=await session(req);
        return res.json({ok:true,uid});
      }
      if (page && (req.method === 'GET' || req.method === 'HEAD')) {
        const {p}=await session(req);
        requireRight(p,page[1]);
        return res.type('html').send(pages[page[1]]);
      }
      const check = /^\/api\/check\/(ncp|status-gizi)$/.exec(route);
      if (check && req.method === 'GET') {
        const {p}=await session(req); requireRight(p,check[1]); return res.json({ok:true});
      }
      if (route === '/api/pasien') {
        requirePost(req);
        const {p}=await session(req); requireRight(p,'status-gizi');
        const { action,args }=req.body || {};
        if (!['ping','listPatients','searchPatients','getPatient','savePatient'].includes(action) || !Array.isArray(args)) throw new Problem(400,'Operasi tidak dikenal.');
        const result=await sheets().dispatch(action,args);
        return res.json({ok:true,result});
      }
      return res.status(404).json({error:'Halaman tidak ditemukan.'});
    } catch(e) {
      const status=e instanceof Problem ? e.status : 503;
      if (page && (status===401 || status===403)) return res.redirect(303,'/');
      // Never log token, query, spreadsheet ID or patient data.
      if (!(e instanceof Problem)) console.error('gateway: operasi backend gagal');
      return res.status(status).json({error:e instanceof Problem ? e.message : 'Layanan sementara tidak tersedia. Hubungi administrator.'});
    }
  };
}
module.exports={ createGateway, Problem, validProfile, sessionCookie, rights };
