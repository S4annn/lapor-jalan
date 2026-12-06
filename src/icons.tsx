import React from 'react';
import Svg, { Path } from 'react-native-svg';

/* Ikon garis 24×24 yang digambar sendiri, dipakai di aplikasi dan di penanda peta web. */
export const PATHS = {
  jalan: 'M2 19h20M5 15.5c1.6-2.2 4.2-3.5 7-3.5s5.4 1.3 7 3.5M9.5 12l1.2-3.2 2 1.6 1-3.4M4 6h3M17 6h3',
  lampu: 'M7 21h6M10 21V7a4 4 0 0 1 4-4h2.5M14.5 5h5l-1.2 3.5h-2.6z',
  sampah: 'M4 7h16M9.5 7V4h5v3M6 7l1.2 13h9.6L18 7M10 11v5.5M14 11v5.5',
  drainase: 'M3 8.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  pohon: 'M12 21v-7M12 14l-2.5-2.5M12 3a5 5 0 0 1 5 5 3.5 3.5 0 0 1-1 6.5H8A3.5 3.5 0 0 1 7 8a5 5 0 0 1 5-5z',
  rambu: 'M9 2h6v14H9zM12 16v6M12 5.5h.01M12 9h.01M12 12.5h.01',
  lain: 'M12 6.5v7M12 17.5h.01',
  peta: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  daftar: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  saya: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.8h.01',
  locate: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  plus: 'M12 5v14M5 12h14',
  kamera: 'M4 8h3.5l2-3h5l2 3H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  galeri: 'M3.5 4.5h17v15h-17zM3.5 15.5l5-5 4 4 2.5-2.5 5.5 5.5M15.5 8.5h.01',
  kembali: 'M15 18l-6-6 6-6',
  tutup: 'M6 6l12 12M18 6 6 18',
  bagikan: 'M4.5 12.5v7h15v-7M12 3.5v12M7.5 8 12 3.5 16.5 8',
  dukung: 'M6 14.5 12 8.5l6 6',
  cek: 'M5 12.5l4.5 4.5L19 7.5',
  pin: 'M12 21.5s6.5-6 6.5-11.5a6.5 6.5 0 1 0-13 0c0 5.5 6.5 11.5 6.5 11.5zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  cari: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4.5-4.5',
  hapus: 'M4 7h16M9.5 7V4h5v3M6 7l1.2 13h9.6L18 7',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, color = '#17181a', width = 2 }: { name: IconName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Versi string untuk penanda Leaflet di web. */
export const iconSVG = (name: IconName, color: string, size = 16, width = 2.4) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="${PATHS[name]}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
