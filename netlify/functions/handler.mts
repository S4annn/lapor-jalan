/* Logika API Lapor Jalan. Dipisah dari api.mts supaya bisa diuji tanpa Netlify. */
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export type BlobStore = {
  get(key: string, opt?: { type?: 'json' | 'arrayBuffer' | 'text'; consistency?: 'strong' | 'eventual' }): Promise<any>;
  getWithMetadata(key: string, opt?: { type?: 'arrayBuffer'; consistency?: 'strong' | 'eventual' }): Promise<{ data: any; metadata: Record<string, unknown> } | null>;
  setJSON(key: string, value: unknown, opt?: { metadata?: Record<string, unknown> }): Promise<unknown>;
  set(key: string, value: ArrayBuffer | string, opt?: { metadata?: Record<string, unknown> }): Promise<unknown>;
  list(opt?: { prefix?: string }): Promise<{ blobs: { key: string }[] }>;
  delete(key: string): Promise<unknown>;
};

const CATS = ['jalan', 'lampu', 'sampah', 'drainase', 'pohon', 'rambu', 'lain'];
const STATUSES = ['baru', 'diverifikasi', 'diproses', 'selesai'];
const NOTES: Record<string, string> = { baru: 'Laporan diterima', diverifikasi: 'Petugas memastikan lokasi dan foto', diproses: 'Diteruskan ke dinas terkait dan mulai dikerjakan', selesai: 'Perbaikan selesai' };
const MAX_PHOTO = 3_500_000; // byte setelah decode base64
const DAILY_LIMIT = 15;

type Stored = {
  id: string; title: string; desc: string; category: string; severity: number;
  coord: { latitude: number; longitude: number }; address: string; createdAt: string;
  status: string; history: { status: string; at: string; note: string }[];
  voters: string[]; owner: string; author?: string; hasPhoto: boolean; hidden?: boolean;
};
type User = { id: string; name: string; email: string; salt: string; hash: string; createdAt: string };
type Session = { uid: string; exp: number };

const SESSION_DAYS = 30;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const emailOk = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
const pubUser = (u: User) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.createdAt });
const firstName = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w, i) => i ? w[0].toUpperCase() + '.' : w).join(' ');
async function hashPw(pw: string, salt = randomBytes(16)) { return { salt: salt.toString('hex'), hash: (await scrypt(pw, salt, 64)).toString('hex') }; }
async function checkPw(pw: string, u: User) { const h = await scrypt(pw, Buffer.from(u.salt, 'hex'), 64); const ref = Buffer.from(u.hash, 'hex'); return h.length === ref.length && timingSafeEqual(h, ref); }

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const err = (msg: string, status = 400) => json({ error: msg }, status);
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

function pub(r: Stored, uid?: string | null) {
  const { voters, owner, hidden, ...rest } = r;
  return { ...rest, author: r.author || 'Warga', votes: voters.length, voted: !!uid && voters.includes(uid), mine: !!uid && owner === uid };
}

export async function handle(req: Request, store: BlobStore, env: { adminToken?: string; ip?: string }): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,x-admin-token,authorization' } });
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const isAdmin = !!env.adminToken && req.headers.get('x-admin-token') === env.adminToken;
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  let me: User | null = null;
  if (/^[a-f0-9]{64}$/.test(bearer)) {
    const ses = (await store.get(`ses/${sha(bearer)}`, { type: 'json', consistency: 'strong' })) as Session | null;
    if (ses && ses.exp > Date.now()) { const ek = await store.get(`uid/${ses.uid}`, { consistency: 'strong' }); if (ek) me = (await store.get(`u/${ek}`, { type: 'json', consistency: 'strong' })) as User | null; }
  }
  const uid = me?.id || null;
  const needLogin = () => err('Masuk dulu untuk melanjutkan', 401);
  const newSession = async (u: User) => { const token = randomBytes(32).toString('hex'); await store.setJSON(`ses/${sha(token)}`, { uid: u.id, exp: Date.now() + SESSION_DAYS * 864e5 }); return token; };

  // ---------- akun ----------
  if (parts[0] === 'auth') {
    let b: any = {}; if (req.method === 'POST' || req.method === 'PATCH') { try { b = await req.json(); } catch { return err('Format data tidak valid'); } }
    const email = clean(b.email, 254).toLowerCase(), password = String(b.password ?? '');
    if (parts[1] === 'register' && req.method === 'POST') {
      const name = clean(b.name, 40);
      if (name.length < 2) return err('Isi nama minimal 2 huruf');
      if (!emailOk(email)) return err('Alamat email belum benar');
      if (password.length < 8) return err('Kata sandi minimal 8 karakter');
      if (password.length > 200) return err('Kata sandi terlalu panjang');
      const day = new Date().toISOString().slice(0, 10), rk = `rg/${day}/${sha(env.ip || 'x').slice(0, 16)}`;
      const n = Number((await store.get(rk, { consistency: 'strong' })) || 0); if (n >= 10) return err('Terlalu banyak pendaftaran dari jaringan ini, coba lagi besok', 429);
      const ek = sha(email); if (await store.get(`u/${ek}`, { consistency: 'strong' })) return err('Email ini sudah terdaftar. Silakan masuk.', 409);
      const u: User = { id: 'u' + Date.now().toString(36) + randomBytes(4).toString('hex'), name, email, createdAt: new Date().toISOString(), ...(await hashPw(password)) };
      await store.setJSON(`u/${ek}`, u); await store.set(`uid/${u.id}`, ek); await store.set(rk, String(n + 1));
      return json({ token: await newSession(u), user: pubUser(u) }, 201);
    }
    if (parts[1] === 'login' && req.method === 'POST') {
      const ek = sha(email), lk = `lf/${ek}/${new Date().toISOString().slice(0, 13)}`;
      const fails = Number((await store.get(lk, { consistency: 'strong' })) || 0); if (fails >= 8) return err('Terlalu banyak percobaan. Coba lagi dalam satu jam.', 429);
      const u = (await store.get(`u/${ek}`, { type: 'json', consistency: 'strong' })) as User | null;
      if (!u || !(await checkPw(password, u))) { await store.set(lk, String(fails + 1)); return err('Email atau kata sandi salah', 401); }
      return json({ token: await newSession(u), user: pubUser(u) });
    }
    if (parts[1] === 'logout' && req.method === 'POST') { if (bearer) await store.delete(`ses/${sha(bearer)}`); return json({ ok: true }); }
    if (parts[1] === 'me' && req.method === 'GET') return me ? json({ user: pubUser(me) }) : needLogin();
    if (parts[1] === 'me' && req.method === 'PATCH') {
      if (!me) return needLogin();
      const name = clean(b.name, 40); if (name.length < 2) return err('Isi nama minimal 2 huruf');
      me.name = name; await store.setJSON(`u/${sha(me.email)}`, me); return json({ user: pubUser(me) });
    }
    if (parts[1] === 'me' && req.method === 'DELETE') {
      if (!me) return needLogin();
      const { blobs } = await store.list({ prefix: 'r/' });
      for (const bl of blobs) { const r = (await store.get(bl.key, { type: 'json', consistency: 'strong' })) as Stored | null; if (r?.owner === me.id) { await store.delete(bl.key); await store.delete(`i/${r.id}`); if (r.hasPhoto) await store.delete(`p/${r.id}`); } }
      await store.delete(`u/${sha(me.email)}`); await store.delete(`uid/${me.id}`); if (bearer) await store.delete(`ses/${sha(bearer)}`);
      return json({ ok: true });
    }
    return err('Alamat API tidak dikenal', 404);
  }

  // GET /api/reports
  if (parts[0] === 'reports' && parts.length === 1 && req.method === 'GET') {
    const { blobs } = await store.list({ prefix: 'r/' });
    const items = (await Promise.all(blobs.slice(-500).map(b => store.get(b.key, { type: 'json', consistency: 'strong' })))) as (Stored | null)[];
    const list = items.filter((r): r is Stored => !!r && (!r.hidden || isAdmin)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ reports: list.map(r => pub(r, uid)) });
  }

  // POST /api/reports
  if (parts[0] === 'reports' && parts.length === 1 && req.method === 'POST') {
    if (!me) return needLogin();
    let b: any; try { b = await req.json(); } catch { return err('Format data tidak valid'); }
    const title = clean(b.title, 80), desc = clean(b.desc, 500), address = clean(b.address, 140);
    if (title.length < 5) return err('Judul minimal 5 huruf');
    if (!CATS.includes(b.category)) return err('Kategori tidak valid');
    const sev = [1, 2, 3].includes(b.severity) ? b.severity : 2;
    const lat = Number(b.coord?.latitude), lng = Number(b.coord?.longitude);
    if (!(lat > -11.5 && lat < 6.5 && lng > 94 && lng < 141.5)) return err('Lokasi harus berada di Indonesia');
    const day = new Date().toISOString().slice(0, 10), rlKey = `rl/${day}/${me.id}`;
    const used = Number((await store.get(rlKey, { consistency: 'strong' })) || 0);
    if (used >= DAILY_LIMIT) return err('Batas laporan harian tercapai, coba lagi besok', 429);
    let photo: ArrayBuffer | null = null, mime = 'image/jpeg';
    if (b.photo) {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo));
      if (!m) return err('Format foto tidak didukung');
      const bin = Buffer.from(m[2], 'base64'); if (bin.byteLength > MAX_PHOTO) return err('Ukuran foto terlalu besar (maks 3,5 MB)');
      mime = m[1]; photo = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer;
    }
    const now = new Date().toISOString(), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const r: Stored = { id, title, desc: desc || 'Tidak ada keterangan tambahan.', category: b.category, severity: sev, coord: { latitude: +lat.toFixed(6), longitude: +lng.toFixed(6) }, address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`, createdAt: now, status: 'baru', history: [{ status: 'baru', at: now, note: NOTES.baru }], voters: [me.id], owner: me.id, author: firstName(me.name), hasPhoto: !!photo };
    if (photo) await store.set(`p/${id}`, photo, { metadata: { mime } });
    await store.setJSON(`r/${now}_${id}`, r);
    await store.setJSON(`i/${id}`, { key: `r/${now}_${id}` });
    await store.set(rlKey, String(used + 1));
    return json({ report: pub(r, me.id) }, 201);
  }

  const keyOf = async (id: string) => { if (!/^[a-z0-9]{6,20}$/.test(id)) return null; const i = await store.get(`i/${id}`, { type: 'json', consistency: 'strong' }); return i?.key as string | undefined || null; };

  // POST /api/reports/:id/vote
  if (parts[0] === 'reports' && parts[2] === 'vote' && req.method === 'POST') {
    if (!me) return needLogin();
    const key = await keyOf(parts[1]); if (!key) return err('Laporan tidak ditemukan', 404);
    const r = (await store.get(key, { type: 'json', consistency: 'strong' })) as Stored | null; if (!r || r.hidden) return err('Laporan tidak ditemukan', 404);
    r.voters = r.voters.includes(me.id) ? r.voters.filter(v => v !== me!.id) : [...r.voters, me.id];
    await store.setJSON(key, r);
    return json({ report: pub(r, me.id) });
  }

  // PATCH /api/reports/:id  (admin: ubah status / sembunyikan)
  if (parts[0] === 'reports' && parts.length === 2 && req.method === 'PATCH') {
    if (!isAdmin) return err('Tidak diizinkan', 401);
    const key = await keyOf(parts[1]); if (!key) return err('Laporan tidak ditemukan', 404);
    const r = (await store.get(key, { type: 'json', consistency: 'strong' })) as Stored | null; if (!r) return err('Laporan tidak ditemukan', 404);
    let b: any; try { b = await req.json(); } catch { return err('Format data tidak valid'); }
    if (b.status && STATUSES.includes(b.status) && b.status !== r.status) r.history.push({ status: b.status, at: new Date().toISOString(), note: clean(b.note, 160) || NOTES[b.status] }), r.status = b.status;
    if (typeof b.hidden === 'boolean') r.hidden = b.hidden;
    await store.setJSON(key, r);
    return json({ report: pub(r) });
  }

  // DELETE /api/reports/:id  (pemilik laporan atau admin)
  if (parts[0] === 'reports' && parts.length === 2 && req.method === 'DELETE') {
    const key = await keyOf(parts[1]); if (!key) return err('Laporan tidak ditemukan', 404);
    const r = (await store.get(key, { type: 'json', consistency: 'strong' })) as Stored | null; if (!r) return err('Laporan tidak ditemukan', 404);
    if (!isAdmin && (!uid || r.owner !== uid)) return err('Hanya pelapor yang bisa menghapus laporan ini', 403);
    await store.delete(key); await store.delete(`i/${r.id}`); if (r.hasPhoto) await store.delete(`p/${r.id}`);
    return json({ ok: true });
  }

  // GET /api/photo/:id
  if (parts[0] === 'photo' && parts.length === 2 && req.method === 'GET') {
    if (!/^[a-z0-9]{6,20}$/.test(parts[1])) return err('Foto tidak ditemukan', 404);
    const p = await store.getWithMetadata(`p/${parts[1]}`, { type: 'arrayBuffer' });
    if (!p) return err('Foto tidak ditemukan', 404);
    return new Response(p.data, { headers: { 'content-type': String(p.metadata?.mime || 'image/jpeg'), 'cache-control': 'public, max-age=604800, immutable', 'access-control-allow-origin': '*' } });
  }

  return err('Alamat API tidak dikenal', 404);
}
