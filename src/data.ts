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

export const CATEGORIES: Record<CategoryId, { label: string; icon: string; color: string }> = {
  jalan: { label: 'Jalan rusak', icon: '🕳️', color: '#e8590c' },
  lampu: { label: 'Lampu jalan mati', icon: '💡', color: '#e6a700' },
  sampah: { label: 'Sampah liar', icon: '🗑️', color: '#5c7f1f' },
  drainase: { label: 'Saluran tersumbat', icon: '🌊', color: '#1971c2' },
  pohon: { label: 'Pohon tumbang', icon: '🌳', color: '#2b8a3e' },
  rambu: { label: 'Rambu & lalu lintas', icon: '🚦', color: '#c2255c' },
  lain: { label: 'Lainnya', icon: '⚠️', color: '#5f3dc4' },
};

export const STATUS: Record<Status, { label: string; color: string; bg: string }> = {
  baru: { label: 'Menunggu verifikasi', color: '#9a6700', bg: '#fff4d6' },
  diverifikasi: { label: 'Terverifikasi', color: '#1864ab', bg: '#e3effc' },
  diproses: { label: 'Sedang diperbaiki', color: '#a61e4d', bg: '#fde8ef' },
  selesai: { label: 'Selesai', color: '#2b8a3e', bg: '#e6f6ea' },
};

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
