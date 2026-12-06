/* Logika API Lapor Jalan. Dipisah dari api.mts supaya bisa diuji tanpa Netlify. */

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
  voters: string[]; owner: string; hasPhoto: boolean; hidden?: boolean;
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const err = (msg: string, status = 400) => json({ error: msg }, status);
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const devOk = (d: unknown) => typeof d === 'string' && /^[a-z0-9-]{8,64}$/i.test(d);

function pub(r: Stored, device?: string | null) {
  const { voters, owner, hidden, ...rest } = r;
  return { ...rest, votes: voters.length, voted: !!device && voters.includes(device), mine: !!device && owner === device };
}

export async function handle(req: Request, store: BlobStore, env: { adminToken?: string; ip?: string }): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,x-admin-token' } });
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const device = url.searchParams.get('device');
  const isAdmin = !!env.adminToken && req.headers.get('x-admin-token') === env.adminToken;

  // GET /api/reports
  if (parts[0] === 'reports' && parts.length === 1 && req.method === 'GET') {
    const { blobs } = await store.list({ prefix: 'r/' });
    const items = (await Promise.all(blobs.slice(-500).map(b => store.get(b.key, { type: 'json', consistency: 'strong' })))) as (Stored | null)[];
    const list = items.filter((r): r is Stored => !!r && (!r.hidden || isAdmin)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ reports: list.map(r => pub(r, device)) });
  }

  // POST /api/reports
  if (parts[0] === 'reports' && parts.length === 1 && req.method === 'POST') {
    let b: any; try { b = await req.json(); } catch { return err('Format data tidak valid'); }
    if (!devOk(b.device)) return err('Perangkat tidak dikenali');
    const title = clean(b.title, 80), desc = clean(b.desc, 500), address = clean(b.address, 140);
    if (title.length < 5) return err('Judul minimal 5 huruf');
    if (!CATS.includes(b.category)) return err('Kategori tidak valid');
    const sev = [1, 2, 3].includes(b.severity) ? b.severity : 2;
    const lat = Number(b.coord?.latitude), lng = Number(b.coord?.longitude);
    if (!(lat > -11.5 && lat < 6.5 && lng > 94 && lng < 141.5)) return err('Lokasi harus berada di Indonesia');
    const day = new Date().toISOString().slice(0, 10), rlKey = `rl/${day}/${b.device}`;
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
    const r: Stored = { id, title, desc: desc || 'Tidak ada keterangan tambahan.', category: b.category, severity: sev, coord: { latitude: +lat.toFixed(6), longitude: +lng.toFixed(6) }, address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`, createdAt: now, status: 'baru', history: [{ status: 'baru', at: now, note: NOTES.baru }], voters: [b.device], owner: b.device, hasPhoto: !!photo };
    if (photo) await store.set(`p/${id}`, photo, { metadata: { mime } });
    await store.setJSON(`r/${now}_${id}`, r);
    await store.setJSON(`i/${id}`, { key: `r/${now}_${id}` });
    await store.set(rlKey, String(used + 1));
    return json({ report: pub(r, b.device) }, 201);
  }

  const keyOf = async (id: string) => { if (!/^[a-z0-9]{6,20}$/.test(id)) return null; const i = await store.get(`i/${id}`, { type: 'json', consistency: 'strong' }); return i?.key as string | undefined || null; };

  // POST /api/reports/:id/vote
  if (parts[0] === 'reports' && parts[2] === 'vote' && req.method === 'POST') {
    let b: any; try { b = await req.json(); } catch { return err('Format data tidak valid'); }
    if (!devOk(b.device)) return err('Perangkat tidak dikenali');
    const key = await keyOf(parts[1]); if (!key) return err('Laporan tidak ditemukan', 404);
    const r = (await store.get(key, { type: 'json', consistency: 'strong' })) as Stored | null; if (!r || r.hidden) return err('Laporan tidak ditemukan', 404);
    r.voters = r.voters.includes(b.device) ? r.voters.filter(v => v !== b.device) : [...r.voters, b.device];
    await store.setJSON(key, r);
    return json({ report: pub(r, b.device) });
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
    if (!isAdmin && (!devOk(device) || r.owner !== device)) return err('Hanya pelapor yang bisa menghapus laporan ini', 403);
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
