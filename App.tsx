import React from 'react';
import { ActivityIndicator, Alert, Animated, AppState, BackHandler, Image, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import ReportMap from './src/ReportMap';
import { cachedReports, CATEGORIES, CategoryId, Coord, createReport, deleteReport, distanceKm, fetchReports, fmtDist, NewReport, photoUrl, Report, SEVERITY, STATUS, Status, timeAgo, toggleVote, YOGYA } from './src/data';

const C = { ink: '#111827', txt: '#374151', mute: '#6b7280', line: '#e5e7eb', bg: '#f6f7f9', card: '#fff', acc: '#f5b301', accInk: '#1f1600', red: '#dc2626' };
type Tab = 'peta' | 'daftar' | 'saya';

export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}

function Main() {
  const inset = useSafeAreaInsets();
  const [ready, setReady] = React.useState(false);
  const [reports, setReports] = React.useState<Report[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [offline, setOffline] = React.useState(false);
  const [tab, setTab] = React.useState<Tab>('peta');
  const [detail, setDetail] = React.useState<string | null>(null);
  const [composing, setComposing] = React.useState(false);
  const [me, setMe] = React.useState<Coord | null>(null);
  const [toast, setToast] = React.useState('');

  React.useEffect(() => {
    cachedReports().then(c => { if (c) { setReports(c); setReady(true); } refresh().finally(() => setReady(true)); });
    locate(false);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, []);
  async function refresh() {
    setLoading(true);
    try { setReports(await fetchReports()); setOffline(false); }
    catch { setOffline(true); }
    finally { setLoading(false); }
  }
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (composing) { setComposing(false); return true; } if (detail) { setDetail(null); return true; } return false; });
    return () => sub.remove();
  }, [composing, detail]);

  async function locate(ask = true): Promise<Coord | null> {
    try {
      const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted') return null;
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { latitude: p.coords.latitude, longitude: p.coords.longitude };
      setMe(c); return c;
    } catch { return null; }
  }
  const flash = (m: string, ms = 2600) => { setToast(m); setTimeout(() => setToast(''), ms); };
  const patch = (r: Report) => setReports(rs => rs.map(x => x.id === r.id ? r : x));
  async function vote(id: string) {
    const cur = reports.find(r => r.id === id); if (!cur) return;
    patch({ ...cur, voted: !cur.voted, votes: cur.votes + (cur.voted ? -1 : 1) });
    if (!cur.voted) { if (Platform.OS !== 'web') Vibration.vibrate(30); flash('Dukunganmu tercatat. Laporan ini makin diprioritaskan.'); }
    try { patch(await toggleVote(id)); } catch (e: any) { patch(cur); flash(e.message || 'Gagal menyimpan dukungan'); }
  }
  async function submit(n: NewReport) {
    const r = await createReport(n);
    setReports(rs => [r, ...rs]); setComposing(false); setTab('saya'); setDetail(r.id); flash('Laporan terkirim dan sudah tampil di peta. Terima kasih!');
  }
  async function remove(id: string) {
    try { await deleteReport(id); setReports(rs => rs.filter(r => r.id !== id)); setDetail(null); flash('Laporan dihapus.'); } catch (e: any) { flash(e.message || 'Gagal menghapus'); }
  }

  if (!ready) return <View style={[st.fill, st.center]}><ActivityIndicator color={C.ink} /></View>;
  const sel = reports.find(r => r.id === detail);
  const origin = me || YOGYA;

  return (
    <View style={[st.fill, { backgroundColor: Platform.OS === 'web' ? '#e9ebef' : C.bg }]}>
    <View style={[st.fill, { backgroundColor: C.bg }, Platform.OS === 'web' && st.webFrame]}>
      <StatusBar style="dark" />
      <View style={st.fill}>
        {tab === 'peta' && <MapTab reports={reports} loading={loading} offline={offline} onNew={() => setComposing(true)} me={me} origin={origin} onOpen={setDetail} onLocate={() => locate(true).then(c => !c && flash('Izin lokasi ditolak. Peta memakai pusat Kota Yogyakarta.'))} inset={inset.top} />}
        {tab === 'daftar' && <ListTab reports={reports} origin={origin} loading={loading} onRefresh={refresh} onOpen={setDetail} onVote={vote} inset={inset.top} />}
        {tab === 'saya' && <MineTab reports={reports} onOpen={setDetail} onNew={() => setComposing(true)} inset={inset.top} />}
      </View>
      <View style={[st.tabbar, { paddingBottom: Math.max(inset.bottom, 8) }]}>
        <TabBtn label="Peta" icon="🗺️" on={tab === 'peta'} onPress={() => setTab('peta')} />
        <TabBtn label="Laporan" icon="📋" on={tab === 'daftar'} onPress={() => setTab('daftar')} />
        <Pressable accessibilityRole="button" accessibilityLabel="Buat laporan baru" onPress={() => setComposing(true)} style={({ pressed }) => [st.fab, pressed && { transform: [{ scale: .94 }] }]}>
          <Text style={st.fabT}>＋</Text>
        </Pressable>
        <TabBtn label="Saya" icon="🙋" on={tab === 'saya'} onPress={() => setTab('saya')} />
        <TabBtn label="Info" icon="ℹ️" on={false} onPress={() => flash('Laporan bersifat publik dan bisa dilihat semua pengguna. Lapor Jalan adalah inisiatif warga, bukan kanal resmi pemerintah.', 5500)} />
      </View>
      {sel && <Detail r={sel} origin={origin} onVote={() => vote(sel.id)} onDelete={() => remove(sel.id)} onClose={() => setDetail(null)} inset={inset} />}
      {composing && <Compose me={me} locate={locate} onCancel={() => setComposing(false)} onSubmit={submit} inset={inset} />}
      {!!toast && <View pointerEvents="none" style={[st.toast, { bottom: 96 + inset.bottom }]}><Text style={st.toastT}>{toast}</Text></View>}
    </View>
    </View>
  );
}

function TabBtn({ label, icon, on, onPress }: { label: string; icon: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={st.tab}>
      <Text style={[st.tabI, !on && { opacity: .55 }]}>{icon}</Text>
      <Text style={[st.tabL, on && { color: C.ink, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, on, onPress, color }: { label: string; on?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} style={[st.chip, on && { backgroundColor: color || C.ink, borderColor: color || C.ink }]}>
      <Text style={[st.chipT, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function StatusPill({ s }: { s: Status }) {
  return <View style={[st.pill, { backgroundColor: STATUS[s].bg }]}><Text style={[st.pillT, { color: STATUS[s].color }]}>{STATUS[s].label}</Text></View>;
}

function Thumb({ r, size = 64 }: { r: Report; size?: number }) {
  const c = CATEGORIES[r.category];
  const uri = photoUrl(r);
  return uri
    ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 14, backgroundColor: c.color + '22' }} accessibilityIgnoresInvertColors />
    : <View style={{ width: size, height: size, borderRadius: 14, backgroundColor: c.color + '22', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: size * .42 }}>{c.icon}</Text></View>;
}

/* ---------------- Peta ---------------- */
function MapTab({ reports, loading, offline, onNew, me, origin, onOpen, onLocate, inset }: { reports: Report[]; loading: boolean; offline: boolean; onNew: () => void; me: Coord | null; origin: Coord; onOpen: (id: string) => void; onLocate: () => void; inset: number }) {
  const [cat, setCat] = React.useState<CategoryId | 'semua'>('semua');
  const [sel, setSel] = React.useState<string | null>(null);
  const [center, setCenter] = React.useState<Coord>(origin);
  const list = reports.filter(r => cat === 'semua' || r.category === cat);
  const cur = reports.find(r => r.id === sel);
  const open = reports.filter(r => r.status !== 'selesai').length;
  return (
    <View style={st.fill}>
      <ReportMap reports={list} center={center} zoom={13} me={me} selectedId={sel} onSelect={id => { setSel(id); const r = reports.find(x => x.id === id); if (r) setCenter(r.coord); }} />
      <View style={[st.mapTop, { paddingTop: inset + 10 }]} pointerEvents="box-none">
        <View style={st.brandRow}>
          <View style={st.brand}><Text style={st.brandMark}>⚠</Text><View><Text style={st.brandT}>Lapor Jalan</Text><Text style={st.brandS}>{loading && !reports.length ? 'Memuat laporan…' : offline ? 'Offline · menampilkan data terakhir' : `${open} laporan aktif`}</Text></View></View>
          <Pressable onPress={() => { onLocate(); if (me) setCenter({ ...me }); }} style={st.round} accessibilityLabel="Ke lokasiku"><Text style={{ fontSize: 18 }}>🎯</Text></Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip label="Semua" on={cat === 'semua'} onPress={() => setCat('semua')} />
          {(Object.keys(CATEGORIES) as CategoryId[]).map(k => <Chip key={k} label={`${CATEGORIES[k].icon} ${CATEGORIES[k].label}`} on={cat === k} color={CATEGORIES[k].color} onPress={() => setCat(k)} />)}
        </ScrollView>
      </View>
      {!cur && !loading && !reports.length && (
        <Pressable onPress={onNew} style={st.peek} accessibilityRole="button">
          <Text style={{ fontSize: 30 }}>📸</Text>
          <View style={{ flex: 1, gap: 2 }}><Text style={st.cardT}>Belum ada laporan di sini</Text><Text style={st.meta}>Jadilah yang pertama melaporkan jalan rusak atau lampu mati di sekitarmu.</Text></View>
        </Pressable>
      )}
      {cur && (
        <Pressable onPress={() => onOpen(cur.id)} style={st.peek} accessibilityRole="button" accessibilityLabel={`Buka laporan ${cur.title}`}>
          <Thumb r={cur} size={72} />
          <View style={{ flex: 1, gap: 4 }}>
            <StatusPill s={cur.status} />
            <Text style={st.cardT} numberOfLines={2}>{cur.title}</Text>
            <Text style={st.meta} numberOfLines={1}>{cur.address} · {fmtDist(distanceKm(origin, cur.coord))}</Text>
          </View>
          <Pressable onPress={() => setSel(null)} hitSlop={10} accessibilityLabel="Tutup"><Text style={st.x}>✕</Text></Pressable>
        </Pressable>
      )}
    </View>
  );
}

/* ---------------- Daftar ---------------- */
function ListTab({ reports, origin, loading, onRefresh, onOpen, onVote, inset }: { reports: Report[]; origin: Coord; loading: boolean; onRefresh: () => void; onOpen: (id: string) => void; onVote: (id: string) => void; inset: number }) {
  const [sort, setSort] = React.useState<'dekat' | 'baru' | 'dukungan'>('dekat');
  const [st8, setSt8] = React.useState<Status | 'aktif' | 'semua'>('aktif');
  const [q, setQ] = React.useState('');
  let list = reports.filter(r => (st8 === 'semua' || (st8 === 'aktif' ? r.status !== 'selesai' : r.status === st8)) && (!q || (r.title + r.address + CATEGORIES[r.category].label).toLowerCase().includes(q.toLowerCase())));
  list = [...list].sort((a, b) => sort === 'dekat' ? distanceKm(origin, a.coord) - distanceKm(origin, b.coord) : sort === 'baru' ? b.createdAt.localeCompare(a.createdAt) : b.votes - a.votes);
  return (
    <ScrollView style={st.fill} contentContainerStyle={{ paddingTop: inset + 16, paddingBottom: 30 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} />}>
      <View style={st.pad}>
        <Text style={st.h1}>Laporan warga</Text>
        <Text style={st.sub}>Dukung laporan yang juga kamu alami supaya lebih cepat ditangani.</Text>
        <TextInput value={q} onChangeText={setQ} placeholder="Cari jalan, daerah, atau masalah…" placeholderTextColor={C.mute} style={st.search} accessibilityLabel="Cari laporan" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 4 }}>
        {([['aktif', 'Aktif'], ['semua', 'Semua'], ['baru', 'Menunggu'], ['diproses', 'Diperbaiki'], ['selesai', 'Selesai']] as const).map(([k, l]) => <Chip key={k} label={l} on={st8 === k} onPress={() => setSt8(k)} />)}
      </ScrollView>
      <View style={[st.pad, st.sortRow]}>
        <Text style={st.meta}>{list.length} laporan</Text>
        <View style={st.seg}>{([['dekat', 'Terdekat'], ['baru', 'Terbaru'], ['dukungan', 'Didukung']] as const).map(([k, l]) => (
          <Pressable key={k} onPress={() => setSort(k)} style={[st.segB, sort === k && st.segOn]}><Text style={[st.segT, sort === k && { color: C.ink }]}>{l}</Text></Pressable>))}</View>
      </View>
      <View style={[st.pad, { gap: 10 }]}>
        {list.map(r => (
          <Pressable key={r.id} onPress={() => onOpen(r.id)} style={({ pressed }) => [st.card, pressed && { opacity: .85 }]} accessibilityRole="button">
            <Thumb r={r} />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><StatusPill s={r.status} />{r.severity === 3 && <Text style={st.danger}>Berbahaya</Text>}</View>
              <Text style={st.cardT} numberOfLines={2}>{r.title}</Text>
              <Text style={st.meta} numberOfLines={1}>{fmtDist(distanceKm(origin, r.coord))} · {r.address}</Text>
              <Text style={st.meta}>{timeAgo(r.createdAt)}</Text>
            </View>
            <Pressable onPress={() => onVote(r.id)} style={[st.vote, r.voted && st.voteOn]} accessibilityLabel={`Dukung laporan, ${r.votes} dukungan`} hitSlop={6}>
              <Text style={{ fontSize: 16 }}>▲</Text><Text style={[st.voteN, r.voted && { color: C.accInk }]}>{r.votes}</Text>
            </Pressable>
          </Pressable>
        ))}
        {!list.length && <Text style={[st.sub, { textAlign: 'center', marginTop: 40 }]}>{reports.length ? 'Tidak ada laporan yang cocok.' : loading ? 'Memuat laporan…' : 'Belum ada laporan. Tekan tombol ＋ untuk membuat laporan pertama.'}</Text>}
      </View>
    </ScrollView>
  );
}

/* ---------------- Saya ---------------- */
function MineTab({ reports, onOpen, onNew, inset }: { reports: Report[]; onOpen: (id: string) => void; onNew: () => void; inset: number }) {
  const mine = reports.filter(r => r.mine), sup = reports.filter(r => r.voted && !r.mine);
  const done = reports.filter(r => r.status === 'selesai').length;
  return (
    <ScrollView style={st.fill} contentContainerStyle={{ paddingTop: inset + 16, paddingBottom: 30 }}>
      <View style={st.pad}>
        <Text style={st.h1}>Aktivitasku</Text>
        <View style={st.stats}>
          <Stat n={mine.length} l="Laporanku" /><Stat n={sup.length} l="Kudukung" /><Stat n={done} l="Selesai di kota" />
        </View>
        <Text style={st.h2}>Laporanku</Text>
        {mine.length ? mine.map(r => <Row key={r.id} r={r} onOpen={onOpen} />) : (
          <View style={st.empty}><Text style={{ fontSize: 36 }}>📸</Text><Text style={st.cardT}>Belum ada laporan</Text><Text style={[st.sub, { textAlign: 'center' }]}>Lihat jalan rusak atau lampu mati? Foto dan laporkan dalam 30 detik.</Text>
            <Pressable onPress={onNew} style={st.btn}><Text style={st.btnT}>Buat laporan pertama</Text></Pressable></View>
        )}
        <Text style={st.h2}>Yang kudukung</Text>
        {sup.length ? sup.map(r => <Row key={r.id} r={r} onOpen={onOpen} />) : <Text style={st.sub}>Tekan ▲ pada laporan warga lain untuk mendukungnya.</Text>}
      </View>
    </ScrollView>
  );
}
const Stat = ({ n, l }: { n: number; l: string }) => <View style={st.stat}><Text style={st.statN}>{n}</Text><Text style={st.meta}>{l}</Text></View>;
const Row = ({ r, onOpen }: { r: Report; onOpen: (id: string) => void }) => (
  <Pressable onPress={() => onOpen(r.id)} style={[st.card, { marginBottom: 8 }]}><Thumb r={r} size={52} /><View style={{ flex: 1, gap: 3 }}><Text style={st.cardT} numberOfLines={1}>{r.title}</Text><StatusPill s={r.status} /></View><Text style={st.meta}>›</Text></Pressable>
);

/* ---------------- Detail ---------------- */
function Detail({ r, origin, onVote, onDelete, onClose, inset }: { r: Report; origin: Coord; onVote: () => void; onDelete: () => void; onClose: () => void; inset: { top: number; bottom: number } }) {
  const voted = r.voted, photo = photoUrl(r);
  const y = React.useRef(new Animated.Value(40)).current, o = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => { Animated.parallel([Animated.timing(y, { toValue: 0, duration: 260, useNativeDriver: Platform.OS !== 'web' }), Animated.timing(o, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' })]).start(); }, [r.id]);
  const c = CATEGORIES[r.category];
  const share = async () => {
    const text = `${c.icon} ${r.title}\n📍 ${r.address}\nStatus: ${STATUS[r.status].label} · ${r.votes} warga mendukung\n\nLapor juga lewat aplikasi Lapor Jalan.`;
    try { if (Platform.OS === 'web' && !(navigator as any).share) { await Linking.openURL('https://wa.me/?text=' + encodeURIComponent(text)); } else await Share.share({ message: text }); } catch {}
  };
  return (
    <Animated.View style={[st.sheet, { opacity: o, transform: [{ translateY: y }] }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: inset.bottom + 110 }}>
        <View style={{ height: 230 }}>
          {photo ? <Image source={{ uri: photo }} style={st.fill} resizeMode="cover" /> : <ReportMap reports={[r]} center={r.coord} zoom={16} selectedId={r.id} />}
          <Pressable onPress={onClose} style={[st.round, { position: 'absolute', top: inset.top + 10, left: 16 }]} accessibilityLabel="Kembali"><Text style={{ fontSize: 18 }}>←</Text></Pressable>
        </View>
        <View style={[st.pad, { gap: 10, paddingTop: 18 }]}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <View style={[st.pill, { backgroundColor: c.color + '1f' }]}><Text style={[st.pillT, { color: c.color }]}>{c.icon} {c.label}</Text></View>
            <StatusPill s={r.status} />
          </View>
          <Text style={st.h1}>{r.title}</Text>
          <Text style={st.meta}>📍 {r.address} · {fmtDist(distanceKm(origin, r.coord))} dari lokasimu</Text>
          <Text style={st.body}>{r.desc}</Text>
          <View style={st.facts}>
            <Fact k="Tingkat bahaya" v={SEVERITY[r.severity]} danger={r.severity === 3} />
            <Fact k="Dilaporkan" v={timeAgo(r.createdAt)} />
            <Fact k="Dukungan" v={`${r.votes} warga`} />
          </View>
          {photo && <View style={st.miniMap}><ReportMap reports={[r]} center={r.coord} zoom={16} selectedId={r.id} /></View>}
          <Text style={st.h2}>Perkembangan</Text>
          {(['baru', 'diverifikasi', 'diproses', 'selesai'] as Status[]).map((s, i) => {
            const h = r.history.find(x => x.status === s), on = !!h;
            return (
              <View key={s} style={st.step}>
                <View style={{ alignItems: 'center' }}><View style={[st.dot, on && { backgroundColor: STATUS[s].color, borderColor: STATUS[s].color }]} />{i < 3 && <View style={[st.lineV, on && r.history.find(x => x.status === (['diverifikasi', 'diproses', 'selesai'] as Status[])[i]) && { backgroundColor: STATUS[s].color }]} />}</View>
                <View style={{ flex: 1, paddingBottom: 14 }}><Text style={[st.cardT, !on && { color: C.mute }]}>{STATUS[s].label}</Text><Text style={st.meta}>{h ? `${h.note} · ${new Date(h.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : 'Belum'}</Text></View>
              </View>
            );
          })}
          {r.mine && <Pressable onPress={() => { if (Platform.OS === 'web') { if ((globalThis as any).confirm?.('Hapus laporan ini?')) onDelete(); } else Alert.alert('Hapus laporan?', 'Laporan dan fotonya akan dihapus permanen.', [{ text: 'Batal', style: 'cancel' }, { text: 'Hapus', style: 'destructive', onPress: onDelete }]); }} style={{ alignSelf: 'flex-start', marginTop: 8 }}><Text style={[st.meta, { color: C.red, textDecorationLine: 'underline' }]}>Hapus laporanku</Text></Pressable>}
        </View>
      </ScrollView>
      <View style={[st.actions, { paddingBottom: Math.max(inset.bottom, 12) }]}>
        <Pressable onPress={share} style={[st.btn, st.btnO]} accessibilityRole="button"><Text style={[st.btnT, { color: C.ink }]}>Bagikan</Text></Pressable>
        <Pressable onPress={onVote} style={[st.btn, { flex: 1 }, voted && { backgroundColor: C.ink }]} accessibilityRole="button" accessibilityState={{ selected: voted }}>
          <Text style={[st.btnT, voted && { color: '#fff' }]}>{voted ? `✓ Kamu mendukung · ${r.votes}` : `▲ Saya juga mengalami · ${r.votes}`}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
const Fact = ({ k, v, danger }: { k: string; v: string; danger?: boolean }) => <View style={st.fact}><Text style={st.meta}>{k}</Text><Text style={[st.cardT, danger && { color: C.red }]}>{v}</Text></View>;

/* ---------------- Buat laporan ---------------- */
function Compose({ me, locate, onCancel, onSubmit, inset }: { me: Coord | null; locate: (ask?: boolean) => Promise<Coord | null>; onCancel: () => void; onSubmit: (r: NewReport) => Promise<void>; inset: { top: number; bottom: number } }) {
  const [sending, setSending] = React.useState(false);
  const [sendErr, setSendErr] = React.useState('');
  const [photo, setPhoto] = React.useState<string | undefined>();
  const [cat, setCat] = React.useState<CategoryId | null>(null);
  const [sev, setSev] = React.useState<1 | 2 | 3>(2);
  const [title, setTitle] = React.useState('');
  const [desc, setDesc] = React.useState('');
  const [addr, setAddr] = React.useState('');
  const [pos, setPos] = React.useState<Coord | null>(me);
  const [locMsg, setLocMsg] = React.useState(me ? 'Lokasi diambil dari GPS. Geser penanda kalau kurang tepat.' : 'Mencari lokasimu…');

  React.useEffect(() => {
    if (me) return;
    locate(true).then(c => { if (c) { setPos(c); setLocMsg('Lokasi diambil dari GPS. Geser penanda kalau kurang tepat.'); } else { setPos(YOGYA); setLocMsg('GPS tidak tersedia. Ketuk peta untuk menandai lokasi.'); } });
  }, []);
  React.useEffect(() => {
    if (!pos || Platform.OS === 'web') return;
    Location.reverseGeocodeAsync(pos).then(a => { const x = a[0]; if (x && !addr) setAddr([x.street, x.district || x.subregion, x.city].filter(Boolean).join(', ')); }).catch(() => {});
  }, [pos?.latitude, pos?.longitude]);

  async function pickPhoto(cam: boolean) {
    try {
      if (cam && Platform.OS !== 'web') { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) { Alert.alert('Izin kamera dibutuhkan', 'Aktifkan izin kamera di pengaturan, atau pilih foto dari galeri.'); return; } }
      const opt: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.35, base64: true };
      const res = cam ? await ImagePicker.launchCameraAsync(opt) : await ImagePicker.launchImageLibraryAsync(opt);
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      if (!a.base64) return;
      const mime = /png|webp/.test(a.mimeType || '') ? a.mimeType! : 'image/jpeg';
      if (a.base64.length > 4_600_000) { Alert.alert('Foto terlalu besar', 'Pilih foto lain atau ambil ulang dengan resolusi lebih kecil.'); return; }
      setPhoto(`data:${mime};base64,${a.base64}`);
    } catch { Alert.alert('Gagal membuka kamera', 'Coba pilih foto dari galeri.'); }
  }
  const ok = !!cat && title.trim().length >= 5 && !!pos && !sending;
  async function send() {
    if (!ok || !pos || !cat) return;
    setSending(true); setSendErr('');
    try {
      await onSubmit({ title: title.trim(), desc: desc.trim(), category: cat, severity: sev, coord: pos, address: addr.trim(), photo });
      if (Platform.OS !== 'web') Vibration.vibrate([0, 40, 60, 40]);
    } catch (e: any) { setSendErr(e.message || 'Gagal mengirim. Periksa koneksi internetmu.'); }
    finally { setSending(false); }
  }

  return (
    <View style={[st.sheet, { paddingTop: inset.top }]}>
      <View style={st.composeH}>
        <Pressable onPress={onCancel} hitSlop={10}><Text style={[st.body, { fontWeight: '600' }]}>Batal</Text></Pressable>
        <Text style={st.h2c}>Laporan baru</Text>
        <Pressable onPress={send} disabled={!ok} hitSlop={10}><Text style={[st.body, { fontWeight: '800', color: ok ? C.ink : '#c4c7cc' }]}>Kirim</Text></Pressable>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fill}>
        <ScrollView contentContainerStyle={[st.pad, { gap: 18, paddingBottom: inset.bottom + 40, paddingTop: 14 }]} keyboardShouldPersistTaps="handled">
          <View>
            <Text style={st.label}>1. Foto</Text>
            {photo ? (
              <View><Image source={{ uri: photo }} style={st.photo} /><Pressable onPress={() => setPhoto(undefined)} style={[st.round, { position: 'absolute', top: 10, right: 10 }]} accessibilityLabel="Hapus foto"><Text>✕</Text></Pressable></View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={() => pickPhoto(true)} style={st.photoBtn}><Text style={{ fontSize: 28 }}>📷</Text><Text style={st.cardT}>Ambil foto</Text></Pressable>
                <Pressable onPress={() => pickPhoto(false)} style={st.photoBtn}><Text style={{ fontSize: 28 }}>🖼️</Text><Text style={st.cardT}>Dari galeri</Text></Pressable>
              </View>
            )}
            <Text style={st.hint}>Foto yang jelas mempercepat verifikasi petugas.</Text>
          </View>
          <View>
            <Text style={st.label}>2. Jenis masalah</Text>
            <View style={st.grid}>{(Object.keys(CATEGORIES) as CategoryId[]).map(k => (
              <Pressable key={k} onPress={() => setCat(k)} style={[st.catB, cat === k && { borderColor: CATEGORIES[k].color, backgroundColor: CATEGORIES[k].color + '14' }]} accessibilityRole="radio" accessibilityState={{ checked: cat === k }}>
                <Text style={{ fontSize: 22 }}>{CATEGORIES[k].icon}</Text><Text style={[st.catT, cat === k && { color: CATEGORIES[k].color }]}>{CATEGORIES[k].label}</Text>
              </Pressable>))}</View>
          </View>
          <View>
            <Text style={st.label}>3. Lokasi</Text>
            <View style={st.pickMap}>{pos ? <ReportMap reports={[]} center={pos} zoom={16} pick={pos} onPick={c => { setPos(c); setLocMsg('Lokasi disesuaikan.'); }} /> : <ActivityIndicator style={{ marginTop: 80 }} />}</View>
            <Text style={st.hint}>{locMsg}</Text>
            <TextInput value={addr} onChangeText={setAddr} placeholder="Nama jalan atau patokan, misal: depan SD Negeri 1" placeholderTextColor={C.mute} style={st.input} />
          </View>
          <View style={{ gap: 10 }}>
            <Text style={st.label}>4. Ceritakan masalahnya</Text>
            <TextInput value={title} onChangeText={setTitle} placeholder="Judul singkat, misal: Lubang besar di tikungan" placeholderTextColor={C.mute} style={st.input} maxLength={70} />
            <TextInput value={desc} onChangeText={setDesc} placeholder="Detail tambahan (opsional): ukuran, sejak kapan, sudah ada korban?" placeholderTextColor={C.mute} style={[st.input, { minHeight: 90, textAlignVertical: 'top' }]} multiline maxLength={400} />
          </View>
          <View>
            <Text style={st.label}>5. Seberapa berbahaya?</Text>
            <View style={st.seg}>{([1, 2, 3] as const).map(n => <Pressable key={n} onPress={() => setSev(n)} style={[st.segB, { flex: 1 }, sev === n && st.segOn]}><Text style={[st.segT, sev === n && { color: n === 3 ? C.red : C.ink }]}>{SEVERITY[n]}</Text></Pressable>)}</View>
          </View>
          <Pressable onPress={send} disabled={!ok} style={[st.btn, !ok && { opacity: .4 }]}>{sending ? <ActivityIndicator color={C.accInk} /> : <Text style={st.btnT}>Kirim laporan</Text>}</Pressable>
          {!!sendErr && <Text style={[st.hint, { textAlign: 'center', color: C.red }]}>{sendErr}</Text>}
          <Text style={[st.hint, { textAlign: 'center' }]}>Laporan bersifat publik. Jangan menampilkan wajah atau pelat nomor orang lain di foto.</Text>
          {!ok && !sending && <Text style={[st.hint, { textAlign: 'center' }]}>Pilih jenis masalah dan tulis judul minimal 5 huruf.</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const shadow = Platform.select({ web: { boxShadow: '0 10px 30px rgba(17,24,39,.15)' } as object, default: { shadowColor: '#000', shadowOpacity: .15, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 } });
const st = StyleSheet.create({
  fill: { flex: 1 }, webFrame: { width: '100%', maxWidth: 480, alignSelf: 'center', overflow: 'hidden', ...(Platform.OS === 'web' ? { boxShadow: '0 0 60px rgba(17,24,39,.12)' } as object : {}) }, center: { alignItems: 'center', justifyContent: 'center' }, pad: { paddingHorizontal: 16 },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -.5 }, h2: { fontSize: 17, fontWeight: '800', color: C.ink, marginTop: 22, marginBottom: 10 }, h2c: { fontSize: 17, fontWeight: '800', color: C.ink },
  sub: { color: C.mute, fontSize: 14.5, marginTop: 4, lineHeight: 21 }, body: { color: C.txt, fontSize: 15.5, lineHeight: 23 }, meta: { color: C.mute, fontSize: 13 },
  label: { fontSize: 14, fontWeight: '800', color: C.ink, marginBottom: 10 }, hint: { color: C.mute, fontSize: 12.5, marginTop: 8 },
  tabbar: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 2 }, tabI: { fontSize: 20 }, tabL: { fontSize: 11.5, color: C.mute, fontWeight: '500' },
  fab: { width: 58, height: 58, borderRadius: 29, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center', marginTop: -30, borderWidth: 4, borderColor: C.bg, ...shadow },
  fabT: { fontSize: 30, fontWeight: '800', color: C.accInk, marginTop: -2 },
  mapTop: { position: 'absolute', top: 0, left: 0, right: 0, gap: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, ...shadow },
  brandMark: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.acc, textAlign: 'center', lineHeight: 34, fontSize: 18, fontWeight: '900', color: C.accInk, overflow: 'hidden' },
  brandT: { fontWeight: '800', color: C.ink, fontSize: 16 }, brandS: { color: C.mute, fontSize: 12 },
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 }, chipT: { fontSize: 13.5, fontWeight: '600', color: C.txt },
  peek: { position: 'absolute', left: 12, right: 12, bottom: 14, flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.card, borderRadius: 20, padding: 12, ...shadow },
  x: { color: C.mute, fontSize: 16, padding: 4 },
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }, pillT: { fontSize: 12, fontWeight: '700' },
  danger: { fontSize: 12, fontWeight: '700', color: C.red },
  search: { marginTop: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.ink },
  sortRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 10 },
  seg: { flexDirection: 'row', backgroundColor: '#eceef1', borderRadius: 12, padding: 3 }, segB: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, alignItems: 'center' }, segOn: { backgroundColor: C.card, ...shadow }, segT: { fontSize: 13, fontWeight: '700', color: C.mute },
  card: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.card, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: C.line },
  cardT: { fontSize: 15, fontWeight: '700', color: C.ink, lineHeight: 20 },
  vote: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 12, width: 50, paddingVertical: 8 }, voteOn: { backgroundColor: C.acc, borderColor: C.acc }, voteN: { fontWeight: '800', color: C.ink, fontSize: 14 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 16 }, stat: { flex: 1, backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.line }, statN: { fontSize: 26, fontWeight: '800', color: C.ink },
  empty: { alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: C.line },
  btn: { backgroundColor: C.acc, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' }, btnO: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line }, btnT: { fontWeight: '800', color: C.accInk, fontSize: 15 },
  sheet: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, zIndex: 20 },
  facts: { flexDirection: 'row', gap: 8, marginTop: 6 }, fact: { flex: 1, backgroundColor: C.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: C.line, gap: 2 },
  miniMap: { height: 150, borderRadius: 16, overflow: 'hidden', marginTop: 6 },
  step: { flexDirection: 'row', gap: 12 }, dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: '#cfd3d9', backgroundColor: C.card, marginTop: 2 }, lineV: { width: 2, flex: 1, backgroundColor: '#e1e4e8', marginVertical: 2 },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, padding: 12, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  composeH: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.card },
  photo: { width: '100%', height: 210, borderRadius: 16 },
  photoBtn: { flex: 1, height: 120, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#c4c7cc', backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, catB: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, borderRadius: 14, padding: 12 }, catT: { fontSize: 13.5, fontWeight: '700', color: C.txt, flexShrink: 1 },
  pickMap: { height: 190, borderRadius: 16, overflow: 'hidden', backgroundColor: '#e9ecef' },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.ink, marginTop: 8 },
  toast: { position: 'absolute', left: 20, right: 20, backgroundColor: C.ink, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, zIndex: 50 }, toastT: { color: '#fff', fontWeight: '600', textAlign: 'center' },
});
