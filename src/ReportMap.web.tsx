import React from 'react';
import { View } from 'react-native';
import { CATEGORIES, Coord } from './data';
import type { MapProps } from './ReportMap';

/* Versi web memakai Leaflet + OpenStreetMap yang dimuat dari CDN. */
declare global { interface Window { L: any } }
let loading: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  if (window.L) return Promise.resolve(window.L);
  if (loading) return loading;
  loading = new Promise((res, rej) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    js.onload = () => res(window.L);
    js.onerror = rej;
    document.head.appendChild(js);
  });
  return loading;
}

const pinHTML = (bg: string, icon: string, sel: boolean) =>
  `<div style="width:34px;height:34px;border-radius:17px;background:${bg};display:flex;align-items:center;justify-content:center;border:2px solid ${sel ? '#111827' : '#fff'};box-shadow:0 4px 10px rgba(0,0,0,.25);font-size:16px;transform:scale(${sel ? 1.25 : 1});transition:transform .2s">${icon}</div>`;

export default function ReportMap({ reports, center, zoom = 13, selectedId, onSelect, pick, onPick, me, style }: MapProps) {
  const box = React.useRef<any>(null);
  const map = React.useRef<any>(null);
  const layer = React.useRef<any>(null);
  const [ready, setReady] = React.useState(false);
  const cb = React.useRef({ onSelect, onPick });
  cb.current = { onSelect, onPick };

  React.useEffect(() => {
    let alive = true;
    loadLeaflet().then(L => {
      if (!alive || !box.current || map.current) return;
      map.current = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([center.latitude, center.longitude], zoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current);
      L.control.zoom({ position: 'bottomright' }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      map.current.on('click', (e: any) => cb.current.onPick?.({ latitude: e.latlng.lat, longitude: e.latlng.lng }));
      setTimeout(() => map.current?.invalidateSize(), 50);
      setReady(true);
    }).catch(() => {});
    return () => { alive = false; map.current?.remove(); map.current = null; };
  }, []);

  React.useEffect(() => { if (ready) map.current.flyTo([center.latitude, center.longitude], zoom, { duration: 0.5 }); }, [ready, center.latitude, center.longitude, zoom]);

  React.useEffect(() => {
    if (!ready) return;
    const L = window.L; layer.current.clearLayers();
    reports.forEach(r => {
      const c = CATEGORIES[r.category];
      L.marker([r.coord.latitude, r.coord.longitude], { icon: L.divIcon({ html: pinHTML(c.color, c.icon, r.id === selectedId), className: '', iconSize: [34, 34], iconAnchor: [17, 17] }), zIndexOffset: r.id === selectedId ? 1000 : 0 })
        .on('click', () => cb.current.onSelect?.(r.id)).addTo(layer.current);
    });
    if (pick) {
      const m = L.marker([pick.latitude, pick.longitude], { draggable: true, icon: L.divIcon({ html: pinHTML('#111827', '📍', false), className: '', iconSize: [34, 34], iconAnchor: [17, 17] }) });
      m.on('dragend', () => { const p = m.getLatLng(); cb.current.onPick?.({ latitude: p.lat, longitude: p.lng }); });
      m.addTo(layer.current);
    }
    if (me) L.circleMarker([me.latitude, me.longitude], { radius: 8, color: '#fff', weight: 3, fillColor: '#1971c2', fillOpacity: 1 }).addTo(layer.current);
  }, [ready, reports, selectedId, pick?.latitude, pick?.longitude, me?.latitude, me?.longitude]);

  return <View ref={box} style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#e9ecef' }, style]} />;
}
