# Lapor Jalan

Aplikasi mobile untuk melaporkan masalah di jalan sekitar: jalan berlubang, lampu jalan mati, sampah liar, saluran tersumbat, pohon tumbang, dan rambu rusak. Warga memotret masalah, lokasi GPS terisi otomatis, laporan langsung muncul di peta semua pengguna, dan warga lain bisa ikut mendukung supaya laporan lebih diprioritaskan.

Dibuat dengan **React Native (Expo)**, jadi berjalan di **Android, iOS, dan web**.

> Lapor Jalan adalah inisiatif warga, bukan kanal resmi pemerintah. Laporan bersifat publik.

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
| Server | Netlify Functions (`netlify/functions/api.mts`) |
| Database & foto | Netlify Blobs |
| Penyimpanan lokal | AsyncStorage untuk ID perangkat dan cache offline |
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

## API

| Metode | Alamat | Fungsi |
|---|---|---|
| POST | `/api/auth/register` | Daftar akun (nama, email, kata sandi) dan langsung masuk |
| POST | `/api/auth/login` | Masuk, mengembalikan token sesi |
| GET / PATCH / DELETE | `/api/auth/me` | Lihat profil, ubah nama, atau hapus akun beserta laporannya |
| POST | `/api/auth/logout` | Keluar dan mencabut token |
| GET | `/api/reports` | Daftar laporan (beserta status dukungan pengguna yang masuk) |
| POST | `/api/reports` | Buat laporan (perlu masuk) |
| POST | `/api/reports/:id/vote` | Dukung atau batalkan dukungan (perlu masuk) |
| DELETE | `/api/reports/:id` | Hapus laporan milik sendiri |
| GET | `/api/photo/:id` | Foto laporan |
| PATCH | `/api/reports/:id` | **Admin:** ubah status atau sembunyikan laporan |

Akun memakai token `Authorization: Bearer`. Kata sandi disimpan sebagai hash **scrypt** dengan salt acak, token sesi disimpan sebagai hash SHA-256 dan berlaku 30 hari. Pengamanan lain: batas 8 percobaan masuk gagal per jam, batas pendaftaran per jaringan, 15 laporan per akun per hari, lokasi harus di Indonesia, dan ukuran foto maksimal 3,5 MB. Laporan publik hanya menampilkan nama depan pelapor.

### Moderasi (admin)

Atur variabel lingkungan `ADMIN_TOKEN` di Netlify (**Project configuration → Environment variables**), lalu:

```bash
# ubah status laporan
curl -X PATCH https://lapor-jalan.netlify.app/api/reports/ID_LAPORAN \
  -H "x-admin-token: TOKEN_KAMU" -H "content-type: application/json" \
  -d '{"status":"diproses","note":"Sudah diteruskan ke DPUPKP"}'

# sembunyikan laporan yang tidak pantas
curl -X PATCH https://lapor-jalan.netlify.app/api/reports/ID_LAPORAN \
  -H "x-admin-token: TOKEN_KAMU" -H "content-type: application/json" -d '{"hidden":true}'
```

Aplikasi HP memanggil server di `https://lapor-jalan.netlify.app` (lihat `API` di `src/data.ts`). Ganti alamat itu kalau nama situs Netlify-nya berbeda.

## Pengembangan berikutnya

- Panel admin berbasis web untuk petugas
- Notifikasi saat status laporan berubah
- Kompresi foto di perangkat sebelum diunggah
