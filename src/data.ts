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
  photo?: string;
  createdAt: string;
  status: Status;
  history: { status: Status; at: string; note: string }[];
  votes: number;
  mine?: boolean;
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

const daysAgo = (d: number, h = 9) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  t.setHours(h, (d * 17) % 60, 0, 0);
  return t.toISOString();
};

type Seed = [string, string, CategoryId, 1 | 2 | 3, number, number, string, Status, number, number];
const SEEDS: Seed[] = [
  ['Lubang besar di tengah jalan', 'Lubang sekitar 60 cm, tergenang saat hujan dan sulit terlihat malam hari. Sudah ada pengendara motor yang terjatuh.', 'jalan', 3, -7.7612, 110.3801, 'Jl. Kaliurang Km 5, Sleman', 'diproses', 48, 6],
  ['Tiga lampu jalan mati berturut-turut', 'Ruas jalan gelap total setelah magrib, rawan untuk pejalan kaki.', 'lampu', 2, -7.7765, 110.3889, 'Jl. Gejayan, Condongcatur', 'diverifikasi', 31, 3],
  ['Tumpukan sampah di pinggir sungai', 'Sampah rumah tangga dibuang di bantaran, mulai bau dan menutupi jalan setapak.', 'sampah', 2, -7.8012, 110.3712, 'Bantaran Kali Code, Jetis', 'baru', 22, 1],
  ['Saluran air meluap saat hujan', 'Air menggenangi jalan sampai 20 cm setiap hujan deras karena gorong-gorong tersumbat.', 'drainase', 2, -7.7956, 110.3527, 'Jl. HOS Cokroaminoto, Wirobrajan', 'diproses', 27, 9],
  ['Dahan pohon patah menggantung', 'Dahan besar patah dan menggantung di atas jalur sepeda.', 'pohon', 3, -7.8051, 110.3642, 'Alun-alun Utara', 'selesai', 19, 14],
  ['Rambu dilarang parkir roboh', 'Rambu roboh sejak pekan lalu, banyak kendaraan parkir sembarangan.', 'rambu', 1, -7.7889, 110.3655, 'Jl. Mangkubumi', 'diverifikasi', 9, 4],
  ['Aspal ambles di depan sekolah', 'Permukaan jalan turun sekitar 10 cm, berbahaya saat jam antar-jemput anak sekolah.', 'jalan', 3, -7.8203, 110.3889, 'Jl. Parangtritis, Mantrijeron', 'baru', 14, 0],
  ['Lampu lalu lintas mati', 'Lampu merah di perempatan tidak menyala, arus kendaraan semrawut.', 'rambu', 3, -7.7831, 110.4012, 'Perempatan Jl. Solo, Demangan', 'selesai', 56, 20],
  ['Trotoar rusak dan berlubang', 'Paving trotoar lepas di beberapa titik, menyulitkan pengguna kursi roda.', 'jalan', 1, -7.7928, 110.3655, 'Jl. Malioboro bagian utara', 'diverifikasi', 12, 5],
  ['Gorong-gorong tanpa penutup', 'Lubang gorong-gorong terbuka tanpa penutup di tepi jalan.', 'drainase', 3, -7.7701, 110.4105, 'Jl. Babarsari', 'baru', 17, 2],
];

function timeline(status: Status, created: string, d: number): Report['history'] {
  const order: Status[] = ['baru', 'diverifikasi', 'diproses', 'selesai'];
  const notes: Record<Status, string> = {
    baru: 'Laporan diterima',
    diverifikasi: 'Petugas memastikan lokasi dan foto',
    diproses: 'Diteruskan ke dinas terkait dan mulai dikerjakan',
    selesai: 'Perbaikan selesai',
  };
  const n = order.indexOf(status);
  return order.slice(0, n + 1).map((s, i) => ({ status: s, at: i === 0 ? created : daysAgo(Math.max(0, d - i * Math.ceil(d / 4 + 1)), 10 + i), note: notes[s] }));
}

export function seedReports(): Report[] {
  return SEEDS.map(([title, desc, category, severity, lat, lng, address, status, votes, d], i) => {
    const createdAt = daysAgo(d, 8 + (i % 8));
    return { id: 'seed-' + i, title, desc, category, severity, coord: { latitude: lat, longitude: lng }, address, createdAt, status, history: timeline(status, createdAt, d), votes };
  });
}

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

const KEY = 'laporjalan:v1';
export type Saved = { reports: Report[]; voted: string[] };
export async function load(): Promise<Saved | null> {
  try { const raw = await AsyncStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export async function save(s: Saved) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
