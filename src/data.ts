import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Coord = { latitude: number; longitude: number };
export type Status = 'baru' | 'diverifikasi' | 'diproses' | 'selesai';
export type CategoryId = 'jalan' | 'lampu' | 'sampah' | 'drainase' | 'pohon' | 'rambu' | 'lain';

export type Report = {
  id: string;
  title: string;
  desc: string;
  category: CategoryId;
  severity: 1 | 2 | 3;
  coord: Coord;
  address: string;
  hasPhoto: boolean;
  createdAt: string;
  status: Status;
  history: { status: Status; at: string; note: string }[];
  author: string;
  votes: number;
  voted: boolean;
  mine: boolean;
};
export type User = { id: string; name: string; email: string; createdAt: string };

export const CATEGORIES: Record<CategoryId, { label: string; icon: CategoryId }> = {
  jalan: { label: 'Jalan rusak', icon: 'jalan' },
  lampu: { label: 'Lampu jalan mati', icon: 'lampu' },
  sampah: { label: 'Sampah liar', icon: 'sampah' },
  drainase: { label: 'Saluran tersumbat', icon: 'drainase' },
  pohon: { label: 'Pohon tumbang', icon: 'pohon' },
  rambu: { label: 'Rambu & lalu lintas', icon: 'rambu' },
  lain: { label: 'Lainnya', icon: 'lain' },
};

export const STATUS: Record<Status, { label: string; color: string }> = {
  baru: { label: 'Menunggu verifikasi', color: '#b88a00' },
  diverifikasi: { label: 'Terverifikasi', color: '#2563c9' },
  diproses: { label: 'Sedang diperbaiki', color: '#e0561b' },
  selesai: { label: 'Selesai', color: '#1d8a4a' },
};

/** Warna penanda: kuning rambu peringatan, merah untuk yang berbahaya, abu-abu bila selesai. */
export const signColor = (r: Pick<Report, 'severity' | 'status'>) => r.status === 'selesai' ? { bg: '#c9c5b9', fg: '#17181a' } : r.severity === 3 ? { bg: '#e5372a', fg: '#ffffff' } : { bg: '#ffc400', fg: '#17181a' };
export const code = (r: Pick<Report, 'id'>) => 'LJ-' + r.id.slice(-5).toUpperCase();

export const SEVERITY = { 1: 'Ringan', 2: 'Sedang', 3: 'Berbahaya' } as const;

export const YOGYA: Coord = { latitude: -7.7829, longitude: 110.3671 };

export function distanceKm(a: Coord, b: Coord) {
  const R = 6371, toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude), dLng = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const fmtDist = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`);
export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'baru saja';
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  const d = Math.floor(s / 86400);
  return d < 30 ? `${d} hari lalu` : new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

/* ---------- server (Netlify Functions) ---------- */
export const API = Platform.OS === 'web' ? '' : 'https://lapor-jalan.netlify.app';
export const photoUrl = (r: Report) => (r.hasPhoto ? `${API}/api/photo/${r.id}` : undefined);

let token: string | null = null;
let user: User | null = null;
export async function loadSession(): Promise<User | null> {
  try { token = await AsyncStorage.getItem('laporjalan:token'); const u = await AsyncStorage.getItem('laporjalan:user'); user = u ? JSON.parse(u) : null; } catch {}
  if (!token) { user = null; return null; }
  try { user = (await call<{ user: User }>('/api/auth/me')).user; await AsyncStorage.setItem('laporjalan:user', JSON.stringify(user)); }
  catch (e: any) { if (e.status === 401) await clearSession(); }
  return user;
}
async function saveSession(t: string, u: User) { token = t; user = u; try { await AsyncStorage.multiSet([['laporjalan:token', t], ['laporjalan:user', JSON.stringify(u)]]); } catch {} }
async function clearSession() { token = null; user = null; try { await AsyncStorage.multiRemove(['laporjalan:token', 'laporjalan:user']); } catch {} }
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(init?.headers || {}) } }); }
  catch { throw Object.assign(new Error('Tidak bisa terhubung ke server. Periksa koneksi internetmu.'), { status: 0 }); }
  let data: any = null; try { data = await res.json(); } catch {}
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Tidak bisa terhubung ke server'), { status: res.status });
  return data as T;
}
export async function register(name: string, email: string, password: string) { const d = await call<{ token: string; user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }); await saveSession(d.token, d.user); return d.user; }
export async function login(email: string, password: string) { const d = await call<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); await saveSession(d.token, d.user); return d.user; }
export async function logout() { try { await call('/api/auth/logout', { method: 'POST' }); } catch {} await clearSession(); }
export async function deleteAccount() { await call('/api/auth/me', { method: 'DELETE' }); await clearSession(); }
export async function updateName(name: string) { const d = await call<{ user: User }>('/api/auth/me', { method: 'PATCH', body: JSON.stringify({ name }) }); user = d.user; try { await AsyncStorage.setItem('laporjalan:user', JSON.stringify(d.user)); } catch {} return d.user; }

export async function fetchReports(): Promise<Report[]> {
  const { reports } = await call<{ reports: Report[] }>('/api/reports');
  try { await AsyncStorage.setItem('laporjalan:cache', JSON.stringify(reports)); } catch {}
  return reports;
}
export async function cachedReports(): Promise<Report[] | null> {
  try { const raw = await AsyncStorage.getItem('laporjalan:cache'); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export type NewReport = Pick<Report, 'title' | 'desc' | 'category' | 'severity' | 'coord' | 'address'> & { photo?: string };
export async function createReport(r: NewReport): Promise<Report> {
  return (await call<{ report: Report }>('/api/reports', { method: 'POST', body: JSON.stringify(r) })).report;
}
export async function toggleVote(id: string): Promise<Report> {
  return (await call<{ report: Report }>(`/api/reports/${id}/vote`, { method: 'POST', body: '{}' })).report;
}
export async function deleteReport(id: string) {
  await call(`/api/reports/${id}`, { method: 'DELETE' });
}
