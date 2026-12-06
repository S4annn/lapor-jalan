import React from 'react';
import { ActivityIndicator, Alert, Animated, AppState, BackHandler, Image, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useFonts } from 'expo-font';
import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed/800ExtraBold';
import ReportMap from './src/ReportMap';
import { Sign } from './src/Sign';
import { Icon, IconName } from './src/icons';
import { cachedReports, CATEGORIES, CategoryId, code, Coord, createReport, deleteReport, distanceKm, fetchReports, fmtDist, deleteAccount, loadSession, login, logout, NewReport, photoUrl, register, Report, SEVERITY, STATUS, Status, timeAgo, toggleVote, updateName, User, YOGYA } from './src/data';

/* Aspal, marka jalan kuning, dan kertas laporan. */
const C = { asphalt: '#17181a', asphalt2: '#26272a', ink: '#17181a', txt: '#3d3a33', mute: '#77736a', line: '#dcd7ca', paper: '#f2efe6', card: '#fbfaf6', yellow: '#ffc400', red: '#e5372a', grey: '#9a968b' };
const F = { h: 'BarlowCondensed_800ExtraBold', hb: 'BarlowCondensed_700Bold', hs: 'BarlowCondensed_600SemiBold', b: 'Barlow_400Regular', m: 'Barlow_500Medium', s: 'Barlow_600SemiBold' };
type Tab = 'peta' | 'daftar' | 'saya' | 'info';

export default function App() {
  const [fonts] = useFonts({ Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold });
  return <SafeAreaProvider>{fonts ? <Main /> : <Splash />}</SafeAreaProvider>;
}

function Splash() {
  return <View style={[st.fill, st.center, { backgroundColor: C.asphalt, gap: 18 }]}><Logo size={46} /><ActivityIndicator color={C.yellow} /></View>;
}
function Logo({ size = 30 }: { size?: number }) {
  return (
    <View style={{ width: size * 1.42, height: size * 1.42, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size, height: size, backgroundColor: C.yellow, borderRadius: 4, transform: [{ rotate: '45deg' }] }} />
      <View style={{ zIndex: 2 }}><Icon name="jalan" size={size * .62} color={C.asphalt} width={2.4} /></View>
    </View>
  );
}
/** Garis putus-putus seperti marka tengah jalan. */
function Dashes({ color = C.yellow, h = 3, gap = 10, len = 22 }: { color?: string; h?: number; gap?: number; len?: number }) {
  return <View style={{ flexDirection: 'row', height: h, overflow: 'hidden', gap }}>{Array.from({ length: 30 }, (_, i) => <View key={i} style={{ width: len, height: h, backgroundColor: color }} />)}</View>;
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
  const [user, _setUser] = React.useState<User | null>(null);
  const userRef = React.useRef<User | null>(null);
  const pendingVote = React.useRef<string | null>(null);
  const setUser = (u: User | null) => { userRef.current = u; _setUser(u); };
  const [auth, setAuth] = React.useState<{ reason: string; then?: () => void } | null>(null);

  React.useEffect(() => {
    cachedReports().then(c => { if (c) setReports(c); });
    loadSession().then(u => { setUser(u); return refresh(); }).finally(() => setReady(true));
    locate(false);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, []);
  async function refresh(): Promise<Report[] | undefined> {
    setLoading(true);
    try { const rs = await fetchReports(); setReports(rs); setOffline(false); return rs; }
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
  const flash = (m: string, ms = 2800) => { setToast(m); setTimeout(() => setToast(''), ms); };
  /** Jalankan aksi yang butuh akun; kalau belum masuk, tampilkan layar masuk dulu. */
  const withUser = (reason: string, fn: () => void) => { if (userRef.current) fn(); else setAuth({ reason, then: fn }); };
  const startReport = () => withUser('Masuk untuk mengirim laporan. Akun membantu petugas menindaklanjuti dan mencegah laporan palsu.', () => setComposing(true));
  async function onAuthed(u: User) { const then = auth?.then; setUser(u); setAuth(null); flash(`Halo, ${u.name.split(' ')[0]}!`); const fresh = await refresh(); if (pendingVote.current) { const id = pendingVote.current; pendingVote.current = null; vote(id, fresh); } else then?.(); }
  async function signOut() { await logout(); setUser(null); setDetail(null); await refresh(); flash('Kamu sudah keluar.'); }
  const patch = (r: Report) => setReports(rs => rs.map(x => x.id === r.id ? r : x));
  async function vote(id: string, fresh?: Report[]) {
    if (!userRef.current) { setAuth({ reason: 'Masuk untuk mendukung laporan ini. Satu akun satu dukungan, supaya jumlahnya jujur.', then: undefined }); pendingVote.current = id; return; }
    const cur = (fresh || reports).find(r => r.id === id); if (!cur) return;
    if (fresh && cur.voted) return;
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

  if (!ready) return <Splash />;
  const sel = reports.find(r => r.id === detail);
  const origin = me || YOGYA;

  return (
    <View style={[st.fill, { backgroundColor: Platform.OS === 'web' ? '#d9d4c6' : C.paper }]}>
    <View style={[st.fill, { backgroundColor: C.paper }, Platform.OS === 'web' && st.webFrame]}>
      <StatusBar style={tab === 'peta' ? 'dark' : 'dark'} />
      <View style={st.fill}>
        {tab === 'peta' && <MapTab reports={reports} loading={loading} offline={offline} onNew={startReport} me={me} origin={origin} onOpen={setDetail} onLocate={() => locate(true).then(c => !c && flash('Izin lokasi ditolak. Peta memakai pusat Kota Yogyakarta.'))} inset={inset.top} />}
        {tab === 'daftar' && <ListTab reports={reports} origin={origin} loading={loading} onRefresh={refresh} onOpen={setDetail} onVote={vote} inset={inset.top} />}
        {tab === 'saya' && <MineTab reports={reports} user={user} onOpen={setDetail} onNew={startReport} onAuth={() => setAuth({ reason: '' })} onLogout={signOut} onUser={setUser} flash={flash} inset={inset.top} />}
        {tab === 'info' && <InfoTab inset={inset.top} />}
      </View>
      <View style={[st.tabbar, { paddingBottom: Math.max(inset.bottom, 8) }]}>
        <View style={st.tabDash}><Dashes h={2} len={16} gap={12} color="#3a3b3f" /></View>
        <TabBtn label="Peta" icon="peta" on={tab === 'peta'} onPress={() => setTab('peta')} />
        <TabBtn label="Laporan" icon="daftar" on={tab === 'daftar'} onPress={() => setTab('daftar')} />
        <Pressable accessibilityRole="button" accessibilityLabel="Buat laporan baru" onPress={startReport} style={({ pressed }) => [st.fabWrap, pressed && { transform: [{ scale: .92 }] }]}>
          <View style={st.fab} /><View style={{ zIndex: 2 }}><Icon name="plus" size={28} color={C.asphalt} width={2.8} /></View>
        </Pressable>
        <TabBtn label="Saya" icon="saya" on={tab === 'saya'} onPress={() => setTab('saya')} />
        <TabBtn label="Info" icon="info" on={tab === 'info'} onPress={() => setTab('info')} />
      </View>
      {sel && <Detail r={sel} origin={origin} onVote={() => vote(sel.id)} onDelete={() => remove(sel.id)} onClose={() => setDetail(null)} inset={inset} />}
      {auth && <AuthSheet reason={auth.reason} onDone={onAuthed} onClose={() => { pendingVote.current = null; setAuth(null); }} inset={inset} />}
      {composing && <Compose me={me} locate={locate} onCancel={() => setComposing(false)} onSubmit={submit} inset={inset} />}
      {!!toast && <View pointerEvents="none" style={[st.toast, { bottom: 92 + inset.bottom }]}><View style={st.toastBar} /><Text style={st.toastT}>{toast}</Text></View>}
    </View>
    </View>
  );
}

function TabBtn({ label, icon, on, onPress }: { label: string; icon: IconName; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={onPress} style={st.tab}>
      <Icon name={icon} size={22} color={on ? C.yellow : '#8d897f'} />
      <Text style={[st.tabL, on && { color: C.yellow }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} style={[st.chip, on && st.chipOn]}>
      {icon && <Icon name={icon} size={15} color={on ? C.yellow : C.txt} width={2.2} />}
      <Text style={[st.chipT, on && { color: C.yellow }]}>{label}</Text>
    </Pressable>
  );
}
const Label = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text style={[st.label, style]}>{children}</Text>;

function StatusTag({ s }: { s: Status }) {
  return <View style={st.tag}><View style={[st.tagSq, { backgroundColor: STATUS[s].color }]} /><Text style={[st.tagT, { color: STATUS[s].color }]}>{STATUS[s].label}</Text></View>;
}

function Thumb({ r, size = 64 }: { r: Report; size?: number }) {
  const uri = photoUrl(r);
  return uri
    ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 8, backgroundColor: C.line }} accessibilityIgnoresInvertColors />
    : <View style={{ width: size, height: size, borderRadius: 8, backgroundColor: '#e6e1d3', alignItems: 'center', justifyContent: 'center' }}><Sign r={r} size={size * .42} /></View>;
}
const sevColor = (r: Report) => r.status === 'selesai' ? C.grey : r.severity === 3 ? C.red : r.severity === 2 ? C.yellow : '#d9d4c6';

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
          <View style={st.brand}>
            <Logo size={24} />
            <View style={{ flex: 1 }}>
              <Text style={st.brandT}>LAPOR JALAN</Text>
              <Text style={st.brandS}>{loading && !reports.length ? 'Memuat laporan…' : offline ? 'Offline · data terakhir' : `${open} laporan aktif`}</Text>
            </View>
            <Pressable onPress={() => { onLocate(); if (me) setCenter({ ...me }); }} style={st.locBtn} accessibilityLabel="Ke lokasiku"><Icon name="locate" size={20} color={C.yellow} /></Pressable>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
          <Chip label="Semua" on={cat === 'semua'} onPress={() => setCat('semua')} />
          {(Object.keys(CATEGORIES) as CategoryId[]).map(k => <Chip key={k} label={CATEGORIES[k].label} icon={CATEGORIES[k].icon} on={cat === k} onPress={() => setCat(k)} />)}
        </ScrollView>
      </View>
      {!cur && !loading && !reports.length && (
        <View style={st.peek}>
          <View style={[st.peekBar, { backgroundColor: C.yellow }]} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.peekH}>BELUM ADA LAPORAN DI SINI</Text>
            <Text style={st.meta}>Lihat jalan berlubang atau lampu mati? Kamu bisa jadi pelapor pertama.</Text>
          </View>
          <Pressable onPress={onNew} style={st.smallBtn} accessibilityRole="button"><Text style={st.smallBtnT}>LAPOR</Text></Pressable>
        </View>
      )}
      {cur && (
        <Pressable onPress={() => onOpen(cur.id)} style={st.peek} accessibilityRole="button" accessibilityLabel={`Buka laporan ${cur.title}`}>
          <View style={[st.peekBar, { backgroundColor: sevColor(cur) }]} />
          <Thumb r={cur} size={68} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={st.code}>{code(cur)} · {fmtDist(distanceKm(origin, cur.coord))}</Text>
            <Text style={st.cardT} numberOfLines={2}>{cur.title}</Text>
            <StatusTag s={cur.status} />
          </View>
          <Pressable onPress={() => setSel(null)} hitSlop={10} accessibilityLabel="Tutup"><Icon name="tutup" size={18} color={C.mute} /></Pressable>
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
    <ScrollView style={st.fill} contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={C.ink} />}>
      <Header inset={inset} kicker="Laporan warga" title="Apa yang rusak di sekitarmu" sub="Dukung laporan yang juga kamu alami supaya lebih cepat ditangani." />
      <View style={[st.pad, { marginTop: 16 }]}>
        <View style={st.search}><Icon name="cari" size={18} color={C.mute} /><TextInput value={q} onChangeText={setQ} placeholder="Cari jalan, daerah, atau masalah" placeholderTextColor={C.mute} style={st.searchIn} accessibilityLabel="Cari laporan" /></View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingTop: 12 }}>
        {([['aktif', 'Aktif'], ['semua', 'Semua'], ['baru', 'Menunggu'], ['diproses', 'Diperbaiki'], ['selesai', 'Selesai']] as const).map(([k, l]) => <Chip key={k} label={l} on={st8 === k} onPress={() => setSt8(k)} />)}
      </ScrollView>
      <View style={[st.pad, st.sortRow]}>
        <Text style={st.count}>{list.length} LAPORAN</Text>
        <View style={st.seg}>{([['dekat', 'Terdekat'], ['baru', 'Terbaru'], ['dukungan', 'Didukung']] as const).map(([k, l]) => (
          <Pressable key={k} onPress={() => setSort(k)} style={[st.segB, sort === k && st.segOn]}><Text style={[st.segT, sort === k && { color: C.yellow }]}>{l}</Text></Pressable>))}</View>
      </View>
      <View style={[st.pad, { gap: 10 }]}>
        {list.map(r => (
          <Pressable key={r.id} onPress={() => onOpen(r.id)} style={({ pressed }) => [st.card, pressed && { opacity: .85 }]} accessibilityRole="button">
            <View style={[st.cardBar, { backgroundColor: sevColor(r) }]} />
            <Thumb r={r} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={st.code}>{code(r)} · {fmtDist(distanceKm(origin, r.coord))} · {timeAgo(r.createdAt)}</Text>
              <Text style={st.cardT} numberOfLines={2}>{r.title}</Text>
              <StatusTag s={r.status} />
            </View>
            <Pressable onPress={() => onVote(r.id)} style={[st.vote, r.voted && st.voteOn]} accessibilityLabel={`Dukung laporan, ${r.votes} dukungan`} hitSlop={6}>
              <Icon name="dukung" size={20} color={r.voted ? C.asphalt : C.ink} width={2.6} /><Text style={st.voteN}>{r.votes}</Text>
            </Pressable>
          </Pressable>
        ))}
        {!list.length && <Empty title={reports.length ? 'Tidak ada yang cocok' : loading ? 'Memuat laporan…' : 'Jalanan masih aman'} text={reports.length ? 'Coba kata kunci lain atau pilih status Semua.' : 'Belum ada laporan. Tekan tombol kuning di bawah untuk membuat laporan pertama.'} />}
      </View>
    </ScrollView>
  );
}

function Header({ inset, kicker, title, sub }: { inset: number; kicker: string; title: string; sub?: string }) {
  return (
    <View style={[st.head, { paddingTop: inset + 18 }]}>
      <Text style={st.kicker}>{kicker.toUpperCase()}</Text>
      <Text style={[st.h1, { color: '#fff', marginTop: 4 }]}>{title}</Text>
      {!!sub && <Text style={st.headSub}>{sub}</Text>}
      <View style={{ marginTop: 18, marginHorizontal: -16 }}><Dashes /></View>
    </View>
  );
}
function Empty({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={st.empty}>
      <Logo size={30} />
      <Text style={st.peekH}>{title.toUpperCase()}</Text>
      <Text style={[st.body, { textAlign: 'center', color: C.mute }]}>{text}</Text>
      {action && <Pressable onPress={onAction} style={[st.btn, { alignSelf: 'stretch', marginTop: 6 }]}><Text style={st.btnT}>{action.toUpperCase()}</Text></Pressable>}
    </View>
  );
}

/* ---------------- Saya ---------------- */
function MineTab({ reports, user, onOpen, onNew, onAuth, onLogout, onUser, flash, inset }: { reports: Report[]; user: User | null; onOpen: (id: string) => void; onNew: () => void; onAuth: () => void; onLogout: () => void; onUser: (u: User) => void; flash: (m: string) => void; inset: number }) {
  const [editing, setEditing] = React.useState(false);
  const [name, setName] = React.useState(user?.name || '');
  if (!user) return (
    <ScrollView style={st.fill} contentContainerStyle={{ paddingBottom: 30 }}>
      <Header inset={inset} kicker="Akun" title="Masuk untuk mulai melapor" sub="Siapa pun bisa melihat peta. Akun dibutuhkan untuk mengirim laporan, mendukung laporan warga lain, dan memantau perkembangannya." />
      <View style={[st.pad, { gap: 12, marginTop: 22 }]}>
        {([['kamera', 'Kirim laporan dengan foto dan lokasi'], ['dukung', 'Dukung laporan supaya cepat ditangani'], ['daftar', 'Pantau status semua laporanmu']] as [IconName, string][]).map(([i, t]) => (
          <View key={t} style={st.perk}><View style={st.perkI}><Icon name={i} size={20} color={C.yellow} /></View><Text style={[st.cardT, { flex: 1 }]}>{t}</Text></View>))}
        <Pressable onPress={onAuth} style={[st.btn, { marginTop: 10 }]}><Text style={st.btnT}>MASUK ATAU DAFTAR</Text></Pressable>
      </View>
    </ScrollView>
  );
  const mine = reports.filter(r => r.mine), sup = reports.filter(r => r.voted && !r.mine);
  const done = mine.filter(r => r.status === 'selesai').length;
  const initials = user.name.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');
  async function saveName() {
    try { onUser(await updateName(name.trim())); setEditing(false); flash('Nama diperbarui.'); } catch (e: any) { flash(e.message); }
  }
  return (
    <ScrollView style={st.fill} contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
      <View style={[st.head, { paddingTop: inset + 18 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={st.avatar}><Text style={st.avatarT}>{initials}</Text></View>
          <View style={{ flex: 1 }}>
            {editing ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput value={name} onChangeText={setName} autoFocus maxLength={40} style={st.nameIn} accessibilityLabel="Nama" onSubmitEditing={saveName} />
                <Pressable onPress={saveName} style={st.miniBtn} accessibilityLabel="Simpan nama"><Icon name="cek" size={18} color={C.asphalt} width={2.6} /></Pressable>
              </View>
            ) : (
              <Pressable onPress={() => { setName(user.name); setEditing(true); }} accessibilityLabel="Ubah nama"><Text style={[st.h1, { color: '#fff', fontSize: 28 }]} numberOfLines={1}>{user.name}</Text></Pressable>
            )}
            <Text style={st.headSub} numberOfLines={1}>{user.email}</Text>
          </View>
        </View>
        <Text style={[st.kicker, { marginTop: 14, color: '#a8a498' }]}>WARGA PELAPOR SEJAK {new Date(user.createdAt).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase()}</Text>
        <View style={{ marginTop: 18, marginHorizontal: -16 }}><Dashes /></View>
      </View>
      <View style={st.pad}>
        <View style={st.stats}>
          <Stat n={mine.length} l="Laporanku" dark /><Stat n={sup.length} l="Kudukung" /><Stat n={done} l="Sudah selesai" />
        </View>
        <Label style={{ marginTop: 26 }}>Laporanku</Label>
        {mine.length ? mine.map(r => <Row key={r.id} r={r} onOpen={onOpen} />) : <Empty title="Belum ada laporan" text="Lihat jalan rusak atau lampu mati? Foto dan laporkan dalam satu menit." action="Buat laporan pertama" onAction={onNew} />}
        <Label style={{ marginTop: 26 }}>Yang kudukung</Label>
        {sup.length ? sup.map(r => <Row key={r.id} r={r} onOpen={onOpen} />) : <Text style={[st.body, { color: C.mute }]}>Tekan tombol panah pada laporan warga lain untuk mendukungnya.</Text>}
        <Pressable onPress={onLogout} style={[st.btn, st.btnGhost, { marginTop: 30 }]}><Text style={[st.btnT, { fontSize: 16 }]}>KELUAR</Text></Pressable>
        <Pressable onPress={() => { const run = () => deleteAccount().then(onLogout).catch((e: any) => flash(e.message)); if (Platform.OS === 'web') { if ((globalThis as any).confirm?.('Hapus akun beserta semua laporanmu? Tindakan ini tidak bisa dibatalkan.')) run(); } else Alert.alert('Hapus akun?', 'Akun dan semua laporanmu akan dihapus permanen.', [{ text: 'Batal', style: 'cancel' }, { text: 'Hapus', style: 'destructive', onPress: run }]); }} style={{ alignSelf: 'center', marginTop: 16, padding: 6 }}><Text style={[st.meta, { color: C.red, fontFamily: F.s }]}>Hapus akun</Text></Pressable>
      </View>
    </ScrollView>
  );
}

/* ---------------- Masuk / daftar ---------------- */
function AuthSheet({ reason, onDone, onClose, inset }: { reason: string; onDone: (u: User) => void; onClose: () => void; inset: { top: number; bottom: number } }) {
  const [mode, setMode] = React.useState<'masuk' | 'daftar'>('masuk');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [pw, setPw] = React.useState('');
  const [show, setShow] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const reg = mode === 'daftar';
  const ok = (!reg || name.trim().length >= 2) && /\S+@\S+\.\S+/.test(email) && pw.length >= (reg ? 8 : 1) && !busy;
  async function go() {
    if (!ok) return; setBusy(true); setError('');
    try { onDone(reg ? await register(name.trim(), email.trim(), pw) : await login(email.trim(), pw)); }
    catch (e: any) { setError(e.message); if (e.status === 409) setMode('masuk'); }
    finally { setBusy(false); }
  }
  return (
    <View style={[st.sheet, { backgroundColor: C.asphalt, zIndex: 40 }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fill}>
        <ScrollView contentContainerStyle={{ paddingTop: inset.top + 12, paddingBottom: inset.bottom + 30 }} keyboardShouldPersistTaps="handled">
          <View style={[st.pad, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
            <Logo size={26} />
            <Pressable onPress={onClose} style={st.locBtn} accessibilityLabel="Tutup"><Icon name="tutup" size={20} color="#b9b5aa" /></Pressable>
          </View>
          <View style={[st.pad, { marginTop: 22 }]}>
            <Text style={st.kicker}>{reg ? 'DAFTAR AKUN BARU' : 'MASUK KE AKUNMU'}</Text>
            <Text style={[st.h1, { color: '#fff', fontSize: 38, lineHeight: 39, marginTop: 6 }]}>{reg ? 'Gabung jadi warga pelapor' : 'Selamat datang kembali'}</Text>
            {!!reason && <Text style={[st.headSub, { marginTop: 10 }]}>{reason}</Text>}
          </View>
          <View style={{ marginVertical: 22 }}><Dashes /></View>
          <View style={[st.pad, { gap: 12 }]}>
            <View style={st.seg2}>{(['masuk', 'daftar'] as const).map(m => (
              <Pressable key={m} onPress={() => { setMode(m); setError(''); }} style={[st.seg2B, mode === m && { backgroundColor: C.yellow }]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}>
                <Text style={[st.seg2T, mode === m && { color: C.asphalt }]}>{m === 'masuk' ? 'MASUK' : 'DAFTAR'}</Text></Pressable>))}</View>
            {reg && <Field label="Nama lengkap" value={name} onChange={setName} placeholder="Nama yang tampil di laporanmu" autoComplete="name" />}
            <Field label="Email" value={email} onChange={setEmail} placeholder="nama@email.com" keyboard="email-address" autoComplete="email" />
            <View>
              <Field label="Kata sandi" value={pw} onChange={setPw} placeholder={reg ? 'Minimal 8 karakter' : 'Kata sandimu'} secure={!show} autoComplete={reg ? 'new-password' : 'current-password'} onSubmit={go} />
              <Pressable onPress={() => setShow(!show)} style={st.showPw} hitSlop={8}><Text style={st.showPwT}>{show ? 'SEMBUNYIKAN' : 'LIHAT'}</Text></Pressable>
            </View>
            {!!error && <View style={st.authErr}><Text style={[st.body, { color: '#fff' }]}>{error}</Text></View>}
            <Pressable onPress={go} disabled={!ok} accessibilityRole="button" accessibilityLabel={reg ? 'Buat akun' : 'Masuk'} style={[st.btn, { marginTop: 6 }, !ok && { opacity: .45 }]}>{busy ? <ActivityIndicator color={C.asphalt} /> : <Text style={st.btnT}>{reg ? 'BUAT AKUN' : 'MASUK'}</Text>}</Pressable>
            <Pressable onPress={() => { setMode(reg ? 'masuk' : 'daftar'); setError(''); }} style={{ alignItems: 'center', paddingVertical: 8 }}>
              <Text style={[st.body, { color: '#b9b5aa' }]}>{reg ? 'Sudah punya akun? ' : 'Belum punya akun? '}<Text style={{ color: C.yellow, fontFamily: F.s }}>{reg ? 'Masuk' : 'Daftar gratis'}</Text></Text>
            </Pressable>
            <Text style={[st.meta, { color: '#77736a', textAlign: 'center' }]}>Kata sandi disimpan dalam bentuk hash dan tidak bisa dibaca siapa pun. Hanya nama depanmu yang tampil di laporan publik.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
function Field({ label, value, onChange, placeholder, secure, keyboard, autoComplete, onSubmit }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; secure?: boolean; keyboard?: 'email-address'; autoComplete?: any; onSubmit?: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.fieldL}>{label.toUpperCase()}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#6b6860" secureTextEntry={secure} keyboardType={keyboard} autoCapitalize={keyboard || secure !== undefined ? 'none' : 'words'} autoCorrect={false} autoComplete={autoComplete} onSubmitEditing={onSubmit} style={st.field} accessibilityLabel={label} />
    </View>
  );
}
const Stat = ({ n, l, dark }: { n: number; l: string; dark?: boolean }) => <View style={[st.stat, dark && { backgroundColor: C.asphalt, borderColor: C.asphalt }]}><Text style={[st.statN, dark && { color: C.yellow }]}>{n}</Text><Text style={[st.statL, dark && { color: '#b9b5aa' }]}>{l.toUpperCase()}</Text></View>;
const Row = ({ r, onOpen }: { r: Report; onOpen: (id: string) => void }) => (
  <Pressable onPress={() => onOpen(r.id)} style={[st.card, { marginBottom: 8 }]}><View style={[st.cardBar, { backgroundColor: sevColor(r) }]} /><Thumb r={r} size={52} /><View style={{ flex: 1, gap: 3 }}><Text style={st.code}>{code(r)}</Text><Text style={st.cardT} numberOfLines={1}>{r.title}</Text><StatusTag s={r.status} /></View><View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="dukung" size={18} color={C.mute} /></View></Pressable>
);

/* ---------------- Info ---------------- */
function InfoTab({ inset }: { inset: number }) {
  const steps: [string, string][] = [['Foto masalahnya', 'Ambil foto jalan berlubang, lampu mati, atau sampah liar.'], ['Tandai lokasinya', 'GPS mengisi otomatis. Geser penanda kalau kurang pas.'], ['Kirim dan pantau', 'Laporan langsung tampil di peta. Warga lain bisa ikut mendukung.']];
  return (
    <ScrollView style={st.fill} contentContainerStyle={{ paddingBottom: 30 }}>
      <Header inset={inset} kicker="Tentang" title="Jalan yang aman dimulai dari laporan warga" />
      <View style={[st.pad, { gap: 26, marginTop: 22 }]}>
        <View><Label>Cara kerja</Label>{steps.map(([t, d], i) => (
          <View key={t} style={st.infoStep}><View style={st.num}><View style={st.numDia} /><Text style={[st.numT, { zIndex: 2 }]}>{i + 1}</Text></View><View style={{ flex: 1 }}><Text style={st.cardT}>{t}</Text><Text style={[st.body, { color: C.mute }]}>{d}</Text></View></View>))}
        </View>
        <View><Label>Arti warna rambu di peta</Label>
          {([[{ severity: 2, status: 'baru' }, 'Kuning', 'Masalah ringan atau sedang'], [{ severity: 3, status: 'baru' }, 'Merah', 'Berbahaya bagi pengguna jalan'], [{ severity: 2, status: 'selesai' }, 'Abu-abu', 'Sudah selesai diperbaiki']] as const).map(([r, t, d]) => (
            <View key={t} style={st.infoStep}><Sign r={{ ...(r as any), id: t, category: 'lain' } as Report} size={22} /><View style={{ flex: 1 }}><Text style={st.cardT}>{t}</Text><Text style={[st.body, { color: C.mute }]}>{d}</Text></View></View>))}
        </View>
        <View><Label>Status laporan</Label><View style={{ gap: 10 }}>{(Object.keys(STATUS) as Status[]).map(s => <StatusTag key={s} s={s} />)}</View></View>
        <View style={st.note}><Text style={st.noteH}>PENTING</Text><Text style={st.body}>Laporan bersifat publik dan bisa dilihat semua pengguna. Jangan menampilkan wajah atau pelat nomor orang lain. Lapor Jalan adalah inisiatif warga, bukan kanal resmi pemerintah. Untuk keadaan darurat, hubungi 112.</Text></View>
        <Text style={[st.meta, { textAlign: 'center' }]}>Dibuat oleh Sandy Teuku Pranata · Peta © OpenStreetMap</Text>
      </View>
    </ScrollView>
  );
}

/* ---------------- Detail ---------------- */
function Detail({ r, origin, onVote, onDelete, onClose, inset }: { r: Report; origin: Coord; onVote: () => void; onDelete: () => void; onClose: () => void; inset: { top: number; bottom: number } }) {
  const voted = r.voted, photo = photoUrl(r);
  const y = React.useRef(new Animated.Value(40)).current, o = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => { Animated.parallel([Animated.timing(y, { toValue: 0, duration: 260, useNativeDriver: Platform.OS !== 'web' }), Animated.timing(o, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' })]).start(); }, [r.id]);
  const c = CATEGORIES[r.category];
  const share = async () => {
    const text = `${c.label}: ${r.title}\nLokasi: ${r.address}\nStatus: ${STATUS[r.status].label} · ${r.votes} warga mendukung\n\nLapor juga lewat aplikasi Lapor Jalan.`;
    try { if (Platform.OS === 'web' && !(navigator as any).share) { await Linking.openURL('https://wa.me/?text=' + encodeURIComponent(text)); } else await Share.share({ message: text }); } catch {}
  };
  return (
    <Animated.View style={[st.sheet, { opacity: o, transform: [{ translateY: y }] }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: inset.bottom + 110 }}>
        <View style={{ height: 260, backgroundColor: C.asphalt }}>
          {photo ? <Image source={{ uri: photo }} style={st.fill} resizeMode="cover" /> : <ReportMap reports={[r]} center={r.coord} zoom={16} selectedId={r.id} />}
          <Pressable onPress={onClose} style={[st.backBtn, { top: inset.top + 12 }]} accessibilityLabel="Kembali"><Icon name="kembali" size={22} color={C.yellow} width={2.6} /></Pressable>
        </View>
        <View style={[st.cardBar, { position: 'relative', width: '100%', height: 6, backgroundColor: sevColor(r) }]} />
        <View style={[st.pad, { gap: 10, paddingTop: 18 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name={c.icon} size={18} color={C.txt} /><Text style={st.code}>{c.label.toUpperCase()} · {code(r)}</Text>
          </View>
          <Text style={st.h1}>{r.title}</Text>
          <StatusTag s={r.status} />
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 4 }}><Icon name="saya" size={18} color={C.mute} /><Text style={[st.body, { color: C.mute }]}>Dilaporkan oleh <Text style={{ color: C.ink, fontFamily: F.s }}>{r.mine ? 'kamu' : r.author}</Text></Text></View>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}><Icon name="pin" size={18} color={C.mute} /><Text style={[st.body, { flex: 1, color: C.mute }]}>{r.address} · {fmtDist(distanceKm(origin, r.coord))} dari lokasimu</Text></View>
          <Text style={st.body}>{r.desc}</Text>
          <View style={st.facts}>
            <Fact k="Tingkat bahaya" v={SEVERITY[r.severity]} danger={r.severity === 3} />
            <Fact k="Dilaporkan" v={timeAgo(r.createdAt)} line />
            <Fact k="Dukungan" v={`${r.votes} warga`} line />
          </View>
          {photo && <View style={st.miniMap}><ReportMap reports={[r]} center={r.coord} zoom={16} selectedId={r.id} /></View>}
          <Label style={{ marginTop: 18 }}>Perkembangan</Label>
          {(['baru', 'diverifikasi', 'diproses', 'selesai'] as Status[]).map((s, i) => {
            const h = r.history.find(x => x.status === s), on = !!h;
            const nextOn = i < 3 && !!r.history.find(x => x.status === (['diverifikasi', 'diproses', 'selesai'] as Status[])[i]);
            return (
              <View key={s} style={st.step}>
                <View style={{ alignItems: 'center', width: 18 }}><View style={[st.dot, on && { backgroundColor: STATUS[s].color, borderColor: STATUS[s].color }]} />{i < 3 && <View style={[st.lineV, nextOn && { backgroundColor: C.ink }]} />}</View>
                <View style={{ flex: 1, paddingBottom: 16 }}><Text style={[st.stepT, !on && { color: C.grey }]}>{STATUS[s].label.toUpperCase()}</Text><Text style={st.meta}>{h ? `${h.note} · ${new Date(h.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : 'Belum'}</Text></View>
              </View>
            );
          })}
          {r.mine && <Pressable onPress={() => { if (Platform.OS === 'web') { if ((globalThis as any).confirm?.('Hapus laporan ini?')) onDelete(); } else Alert.alert('Hapus laporan?', 'Laporan dan fotonya akan dihapus permanen.', [{ text: 'Batal', style: 'cancel' }, { text: 'Hapus', style: 'destructive', onPress: onDelete }]); }} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 6 }}><Icon name="hapus" size={16} color={C.red} /><Text style={[st.meta, { color: C.red, fontFamily: F.s }]}>Hapus laporanku</Text></Pressable>}
        </View>
      </ScrollView>
      <View style={[st.actions, { paddingBottom: Math.max(inset.bottom, 12) }]}>
        <Pressable onPress={share} style={st.shareBtn} accessibilityRole="button" accessibilityLabel="Bagikan"><Icon name="bagikan" size={22} color={C.yellow} /></Pressable>
        <Pressable onPress={onVote} style={[st.btn, { flex: 1, flexDirection: 'row', gap: 8 }, voted && { backgroundColor: C.card }]} accessibilityRole="button" accessibilityState={{ selected: voted }}>
          <Icon name={voted ? 'cek' : 'dukung'} size={20} color={C.asphalt} width={2.8} />
          <Text style={st.btnT}>{voted ? `KAMU MENDUKUNG · ${r.votes}` : `SAYA JUGA MENGALAMI · ${r.votes}`}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
const Fact = ({ k, v, danger, line }: { k: string; v: string; danger?: boolean; line?: boolean }) => <View style={[st.fact, line && { borderLeftWidth: 1, borderLeftColor: C.line }]}><Text style={st.factK}>{k.toUpperCase()}</Text><Text style={[st.factV, danger && { color: C.red }]}>{v}</Text></View>;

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
    <View style={[st.sheet, { backgroundColor: C.paper }]}>
      <View style={[st.composeH, { paddingTop: inset.top + 12 }]}>
        <Pressable onPress={onCancel} hitSlop={10}><Text style={st.composeLink}>Batal</Text></Pressable>
        <Text style={st.composeT}>LAPORAN BARU</Text>
        <Pressable onPress={send} disabled={!ok} hitSlop={10}><Text style={[st.composeLink, { color: ok ? C.yellow : '#55565a', fontFamily: F.hb }]}>KIRIM</Text></Pressable>
      </View>
      <Dashes h={3} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fill}>
        <ScrollView contentContainerStyle={[st.pad, { gap: 26, paddingBottom: inset.bottom + 40, paddingTop: 20 }]} keyboardShouldPersistTaps="handled">
          <View>
            <Step n={1} t="Foto" />
            {photo ? (
              <View><Image source={{ uri: photo }} style={st.photo} /><Pressable onPress={() => setPhoto(undefined)} style={st.photoX} accessibilityLabel="Hapus foto"><Icon name="tutup" size={18} color={C.yellow} /></Pressable></View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={() => pickPhoto(true)} style={[st.photoBtn, { backgroundColor: C.asphalt, borderColor: C.asphalt }]}><Icon name="kamera" size={28} color={C.yellow} /><Text style={[st.photoT, { color: '#fff' }]}>AMBIL FOTO</Text></Pressable>
                <Pressable onPress={() => pickPhoto(false)} style={st.photoBtn}><Icon name="galeri" size={28} color={C.ink} /><Text style={st.photoT}>DARI GALERI</Text></Pressable>
              </View>
            )}
            <Text style={st.hint}>Foto yang jelas mempercepat verifikasi.</Text>
          </View>
          <View>
            <Step n={2} t="Jenis masalah" />
            <View style={st.grid}>{(Object.keys(CATEGORIES) as CategoryId[]).map(k => {
              const on = cat === k;
              return (
                <Pressable key={k} onPress={() => setCat(k)} style={[st.catB, on && { backgroundColor: C.asphalt, borderColor: C.asphalt }]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  <Icon name={CATEGORIES[k].icon} size={22} color={on ? C.yellow : C.ink} /><Text style={[st.catT, on && { color: '#fff' }]}>{CATEGORIES[k].label}</Text>
                </Pressable>);
            })}</View>
          </View>
          <View>
            <Step n={3} t="Lokasi" />
            <View style={st.pickMap}>{pos ? <ReportMap reports={[]} center={pos} zoom={16} pick={pos} onPick={c => { setPos(c); setLocMsg('Lokasi disesuaikan.'); }} /> : <ActivityIndicator style={{ marginTop: 80 }} color={C.ink} />}</View>
            <Text style={st.hint}>{locMsg}</Text>
            <TextInput value={addr} onChangeText={setAddr} placeholder="Nama jalan atau patokan, misal: depan SD Negeri 1" placeholderTextColor={C.grey} style={st.input} />
          </View>
          <View>
            <Step n={4} t="Ceritakan masalahnya" />
            <TextInput value={title} onChangeText={setTitle} placeholder="Judul singkat, misal: Lubang besar di tikungan" placeholderTextColor={C.grey} style={[st.input, { marginTop: 0 }]} maxLength={70} />
            <TextInput value={desc} onChangeText={setDesc} placeholder="Detail tambahan (opsional): ukuran, sejak kapan, sudah ada korban?" placeholderTextColor={C.grey} style={[st.input, { minHeight: 96, textAlignVertical: 'top' }]} multiline maxLength={400} />
          </View>
          <View>
            <Step n={5} t="Seberapa berbahaya?" />
            <View style={{ flexDirection: 'row', gap: 8 }}>{([1, 2, 3] as const).map(n => {
              const on = sev === n, bg = n === 3 ? C.red : n === 2 ? C.yellow : C.card;
              return <Pressable key={n} onPress={() => setSev(n)} style={[st.sevB, on && { backgroundColor: bg, borderColor: n === 1 ? C.ink : bg }]}><Text style={[st.sevT, on && n === 3 && { color: '#fff' }]}>{SEVERITY[n].toUpperCase()}</Text></Pressable>;
            })}</View>
          </View>
          <Pressable onPress={send} disabled={!ok} style={[st.btn, !ok && { opacity: .4 }]}>{sending ? <ActivityIndicator color={C.asphalt} /> : <Text style={st.btnT}>KIRIM LAPORAN</Text>}</Pressable>
          {!!sendErr && <Text style={[st.hint, { textAlign: 'center', color: C.red }]}>{sendErr}</Text>}
          {!ok && !sending && <Text style={[st.hint, { textAlign: 'center', marginTop: -14 }]}>Pilih jenis masalah dan tulis judul minimal 5 huruf.</Text>}
          <Text style={[st.hint, { textAlign: 'center' }]}>Laporan bersifat publik. Jangan menampilkan wajah atau pelat nomor orang lain di foto.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
function Step({ n, t }: { n: number; t: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}><View style={st.num}><View style={st.numDia} /><Text style={[st.numT, { zIndex: 2 }]}>{n}</Text></View><Text style={st.stepH}>{t.toUpperCase()}</Text></View>;
}

const shadow = Platform.select({ web: { boxShadow: '0 8px 24px rgba(23,24,26,.22)' } as object, default: { shadowColor: '#000', shadowOpacity: .2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 7 } });
const st = StyleSheet.create({
  fill: { flex: 1 }, center: { alignItems: 'center', justifyContent: 'center' }, pad: { paddingHorizontal: 16 },
  webFrame: { width: '100%', maxWidth: 480, alignSelf: 'center', overflow: 'hidden', ...(Platform.OS === 'web' ? { boxShadow: '0 0 60px rgba(23,24,26,.18)' } as object : {}) },
  h1: { fontFamily: F.h, fontSize: 32, lineHeight: 33, color: C.ink, letterSpacing: -.3 },
  kicker: { fontFamily: F.hb, fontSize: 13, letterSpacing: 1.6, color: C.yellow },
  head: { backgroundColor: C.asphalt, paddingHorizontal: 16, paddingBottom: 0, overflow: 'hidden' },
  headSub: { fontFamily: F.b, color: '#b9b5aa', fontSize: 15, lineHeight: 21, marginTop: 8 },
  body: { fontFamily: F.b, color: C.txt, fontSize: 15.5, lineHeight: 23 }, meta: { fontFamily: F.b, color: C.mute, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: F.h, fontSize: 15, letterSpacing: 1.2, color: C.ink, marginBottom: 12, textTransform: 'uppercase' },
  hint: { fontFamily: F.b, color: C.mute, fontSize: 13, marginTop: 8, lineHeight: 18 },
  code: { fontFamily: F.hs, fontSize: 13, letterSpacing: .6, color: C.mute },
  tabbar: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.asphalt, paddingTop: 10, paddingHorizontal: 6 },
  tabDash: { position: 'absolute', top: 0, left: 0, right: 0 },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2 }, tabL: { fontFamily: F.hb, fontSize: 12.5, letterSpacing: .6, color: '#8d897f', textTransform: 'uppercase' },
  fabWrap: { width: 64, height: 64, marginTop: -34, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', width: 46, height: 46, borderRadius: 6, backgroundColor: C.yellow, borderWidth: 3, borderColor: C.asphalt, transform: [{ rotate: '45deg' }], ...shadow },
  mapTop: { position: 'absolute', top: 0, left: 0, right: 0, gap: 8 },
  brandRow: { paddingHorizontal: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.asphalt, borderRadius: 12, paddingVertical: 8, paddingLeft: 10, paddingRight: 8, ...shadow },
  brandT: { fontFamily: F.h, color: '#fff', fontSize: 21, letterSpacing: .8, lineHeight: 22 }, brandS: { fontFamily: F.m, color: '#a8a498', fontSize: 12.5 },
  locBtn: { width: 42, height: 42, borderRadius: 8, backgroundColor: C.asphalt2, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: C.ink, backgroundColor: C.card, borderRadius: 6, paddingHorizontal: 11, paddingVertical: 6 },
  chipOn: { backgroundColor: C.asphalt, borderColor: C.asphalt }, chipT: { fontFamily: F.hb, fontSize: 14.5, letterSpacing: .3, color: C.ink },
  peek: { position: 'absolute', left: 12, right: 12, bottom: 14, flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.card, borderRadius: 12, padding: 12, paddingLeft: 18, overflow: 'hidden', ...shadow },
  peekBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  peekH: { fontFamily: F.h, fontSize: 18, letterSpacing: .5, color: C.ink },
  smallBtn: { backgroundColor: C.yellow, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, smallBtnT: { fontFamily: F.h, fontSize: 15, letterSpacing: 1, color: C.asphalt },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6 }, tagSq: { width: 8, height: 8, transform: [{ rotate: '45deg' }] }, tagT: { fontFamily: F.hb, fontSize: 13, letterSpacing: .5, textTransform: 'uppercase' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.ink, borderRadius: 8, paddingHorizontal: 12 },
  searchIn: { flex: 1, paddingVertical: 12, fontSize: 15, color: C.ink, fontFamily: F.m, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  sortRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 10 },
  count: { fontFamily: F.h, fontSize: 14, letterSpacing: 1, color: C.ink },
  seg: { flexDirection: 'row', borderWidth: 1.5, borderColor: C.ink, borderRadius: 8, overflow: 'hidden' }, segB: { paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' }, segOn: { backgroundColor: C.asphalt }, segT: { fontFamily: F.hb, fontSize: 13.5, color: C.ink },
  card: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.card, borderRadius: 10, padding: 12, paddingLeft: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  cardBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  cardT: { fontFamily: F.s, fontSize: 16, color: C.ink, lineHeight: 21 },
  vote: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: C.ink, borderRadius: 8, width: 48, paddingVertical: 6 }, voteOn: { backgroundColor: C.yellow, borderColor: C.yellow }, voteN: { fontFamily: F.h, color: C.ink, fontSize: 17, marginTop: -2 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 18 }, stat: { flex: 1, backgroundColor: C.card, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: C.line }, statN: { fontFamily: F.h, fontSize: 38, lineHeight: 40, color: C.ink }, statL: { fontFamily: F.hb, fontSize: 12, letterSpacing: .6, color: C.mute, marginTop: 2 },
  empty: { alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 12, padding: 22, borderWidth: 1.5, borderColor: C.line, borderStyle: 'dashed', marginTop: 8 },
  btn: { backgroundColor: C.yellow, borderRadius: 10, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.asphalt },
  btnT: { fontFamily: F.h, fontSize: 18, letterSpacing: 1, color: C.asphalt },
  sheet: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.paper, zIndex: 20 },
  backBtn: { position: 'absolute', left: 14, width: 44, height: 44, borderRadius: 8, backgroundColor: C.asphalt, alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', marginTop: 8, backgroundColor: C.card, borderRadius: 10, borderWidth: 1, borderColor: C.line }, fact: { flex: 1, padding: 12, gap: 2 },
  factK: { fontFamily: F.hb, fontSize: 11.5, letterSpacing: .6, color: C.mute }, factV: { fontFamily: F.h, fontSize: 19, color: C.ink },
  miniMap: { height: 150, borderRadius: 10, overflow: 'hidden', marginTop: 6 },
  step: { flexDirection: 'row', gap: 12 }, dot: { width: 13, height: 13, borderWidth: 2, borderColor: '#c9c5b9', backgroundColor: C.paper, marginTop: 4, transform: [{ rotate: '45deg' }] }, lineV: { width: 2, flex: 1, backgroundColor: '#d8d3c6', marginVertical: 3 },
  stepT: { fontFamily: F.h, fontSize: 16, letterSpacing: .5, color: C.ink },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, padding: 12, backgroundColor: C.asphalt },
  shareBtn: { width: 54, borderRadius: 10, backgroundColor: C.asphalt2, alignItems: 'center', justifyContent: 'center' },
  composeH: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, backgroundColor: C.asphalt },
  composeT: { fontFamily: F.h, fontSize: 20, letterSpacing: 1, color: '#fff' }, composeLink: { fontFamily: F.m, fontSize: 16, color: '#b9b5aa' },
  stepH: { fontFamily: F.h, fontSize: 18, letterSpacing: .8, color: C.ink },
  num: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }, numDia: { position: 'absolute', width: 21, height: 21, backgroundColor: C.yellow, borderWidth: 2, borderColor: C.ink, borderRadius: 3, transform: [{ rotate: '45deg' }] }, numT: { fontFamily: F.h, fontSize: 14, color: C.ink },
  photo: { width: '100%', height: 220, borderRadius: 10 }, photoX: { position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: 8, backgroundColor: C.asphalt, alignItems: 'center', justifyContent: 'center' },
  photoBtn: { flex: 1, height: 112, borderRadius: 10, borderWidth: 1.5, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 8 },
  photoT: { fontFamily: F.h, fontSize: 15, letterSpacing: 1, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catB: { width: '48.6%', flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 12 },
  catT: { fontFamily: F.s, fontSize: 14, color: C.ink, flexShrink: 1 },
  pickMap: { height: 200, borderRadius: 10, overflow: 'hidden', backgroundColor: '#e8e4da', borderWidth: 1.5, borderColor: C.ink },
  input: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15.5, color: C.ink, marginTop: 10, fontFamily: F.m },
  sevB: { flex: 1, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, borderRadius: 10, paddingVertical: 12, alignItems: 'center' }, sevT: { fontFamily: F.h, fontSize: 15, letterSpacing: .8, color: C.ink },
  btnGhost: { backgroundColor: 'transparent', borderColor: C.ink },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: C.line },
  perkI: { width: 40, height: 40, borderRadius: 8, backgroundColor: C.asphalt, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 10, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' }, avatarT: { fontFamily: F.h, fontSize: 26, color: C.asphalt },
  nameIn: { flex: 1, fontFamily: F.h, fontSize: 24, color: '#fff', borderBottomWidth: 2, borderBottomColor: C.yellow, paddingVertical: 2 },
  miniBtn: { width: 38, height: 38, borderRadius: 8, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },
  seg2: { flexDirection: 'row', backgroundColor: C.asphalt2, borderRadius: 10, padding: 4 }, seg2B: { flex: 1, paddingVertical: 10, borderRadius: 7, alignItems: 'center' }, seg2T: { fontFamily: F.h, fontSize: 16, letterSpacing: 1, color: '#a8a498' },
  fieldL: { fontFamily: F.hb, fontSize: 13, letterSpacing: 1, color: '#a8a498' },
  field: { backgroundColor: C.asphalt2, borderWidth: 1.5, borderColor: '#3a3b3f', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16, color: '#fff', fontFamily: F.m, ...(Platform.OS === 'web' ? { outlineColor: C.yellow } as object : {}) },
  showPw: { position: 'absolute', right: 12, bottom: 14 }, showPwT: { fontFamily: F.hb, fontSize: 13, letterSpacing: 1, color: C.yellow },
  authErr: { backgroundColor: '#5b1a14', borderLeftWidth: 5, borderLeftColor: C.red, borderRadius: 8, padding: 12 },
  infoStep: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 12 },
  note: { backgroundColor: C.card, borderRadius: 10, padding: 16, borderLeftWidth: 6, borderLeftColor: C.red, gap: 6 }, noteH: { fontFamily: F.h, fontSize: 15, letterSpacing: 1.2, color: C.red },
  toast: { position: 'absolute', left: 16, right: 16, backgroundColor: C.asphalt, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16, paddingLeft: 22, zIndex: 50, overflow: 'hidden' }, toastBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, backgroundColor: C.yellow }, toastT: { fontFamily: F.m, color: '#fff', fontSize: 14.5, lineHeight: 20 },
});
