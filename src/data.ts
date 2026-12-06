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
  votes: number;
  voted: boolean;
  mine: boolean;
};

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

let deviceId: string | null = null;
export async function getDevice() {
  if (deviceId) return deviceId;
  try { deviceId = await AsyncStorage.getItem('laporjalan:device'); } catch {}
  if (!deviceId) { deviceId = 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); try { await AsyncStorage.setItem('laporjalan:device', deviceId); } catch {} }
  return deviceId;
}
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers || {}) } });
  let data: any = null; try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data?.error || 'Tidak bisa terhubung ke server');
  return data as T;
}
export async function fetchReports(): Promise<Report[]> {
  const d = await getDevice();
  const { reports } = await call<{ reports: Report[] }>(`/api/reports?device=${d}`);
  try { await AsyncStorage.setItem('laporjalan:cache', JSON.stringify(reports)); } catch {}
  return reports;
}
export async function cachedReports(): Promise<Report[] | null> {
  try { const raw = await AsyncStorage.getItem('laporjalan:cache'); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export type NewReport = Pick<Report, 'title' | 'desc' | 'category' | 'severity' | 'coord' | 'address'> & { photo?: string };
export async function createReport(r: NewReport): Promise<Report> {
  const device = await getDevice();
  return (await call<{ report: Report }>('/api/reports', { method: 'POST', body: JSON.stringify({ ...r, device }) })).report;
}
export async function toggleVote(id: string): Promise<Report> {
  const device = await getDevice();
  return (await call<{ report: Report }>(`/api/reports/${id}/vote`, { method: 'POST', body: JSON.stringify({ device }) })).report;
}
export async function deleteReport(id: string) {
  const device = await getDevice();
  await call(`/api/reports/${id}?device=${device}`, { method: 'DELETE' });
}
