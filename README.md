# Lapor Jalan

Aplikasi mobile untuk melaporkan masalah di jalan sekitar: jalan berlubang, lampu jalan mati, sampah liar, saluran tersumbat, pohon tumbang, dan rambu rusak. Warga memotret masalah, lokasi GPS terisi otomatis, laporan muncul di peta, dan warga lain bisa ikut mendukung supaya laporan lebih diprioritaskan.

Dibuat dengan **React Native (Expo)**, jadi berjalan di **Android, iOS, dan web**.

> Proyek portofolio. Laporan contoh di sekitar Yogyakarta bersifat fiktif, dan laporan baru disimpan di perangkat pengguna (belum terhubung ke server atau instansi mana pun).

## Fitur

- **Peta laporan:** penanda berwarna per kategori, filter kategori, tombol ke lokasiku, dan kartu ringkas saat penanda diketuk.
- **Daftar laporan:** cari, filter status (aktif, menunggu, diperbaiki, selesai), urutkan dari yang terdekat, terbaru, atau paling didukung.
- **Buat laporan dalam lima langkah:** foto dari kamera atau galeri, jenis masalah, lokasi GPS yang bisa digeser, judul dan detail, serta tingkat bahaya.
- **Detail laporan:** foto atau peta lokasi, jarak dari pengguna, tingkat bahaya, dan linimasa status (menunggu verifikasi, terverifikasi, sedang diperbaiki, selesai).
- **Dukungan warga:** tombol "Saya juga mengalami" dengan getaran (haptic) di HP.
- **Aktivitasku:** laporan milikku dan laporan yang kudukung.
- **Bagikan** laporan ke WhatsApp atau aplikasi lain.

## Teknologi

| Bagian | Yang dipakai |
|---|---|
| Framework | React Native 0.88, Expo SDK 58, TypeScript |
| Kamera dan galeri | `expo-image-picker` |
| Lokasi | `expo-location` (GPS dan alamat otomatis di Android/iOS) |
| Peta | `react-native-maps` di HP, Leaflet + OpenStreetMap di web (file `ReportMap.web.tsx`) |
| Penyimpanan | `@react-native-async-storage/async-storage` |
| Web | `react-native-web`, di-deploy ke Netlify |

Komponen peta dipisah per platform (`ReportMap.tsx` dan `ReportMap.web.tsx`). Metro otomatis memilih file `.web.tsx` saat build web, jadi kode layar lainnya sama persis untuk semua platform.

## Menjalankan

```bash
npm install
npx expo start      # pindai QR dengan aplikasi Expo Go di HP
npx expo start --web
```

Build versi web:

```bash
npx expo export -p web   # hasil di folder dist/
```

## Pengembangan berikutnya

- Backend (misalnya Supabase) supaya laporan tersinkron antar pengguna
- Notifikasi saat status laporan berubah
- Panel admin untuk petugas yang memverifikasi laporan

---

Dibuat oleh [Sandy Teuku Pranata](https://sandyytp-portofolio.my.id).
