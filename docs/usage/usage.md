# Panduan Penggunaan Frontend Verifikasi Nomor HP

Dokumen ini adalah petunjuk penggunaan aplikasi untuk pengguna akhir. Ikuti langkah-langkah berikut mulai dari halaman awal sampai nomor HP berhasil diverifikasi.

## Gambaran Singkat

Aplikasi ini digunakan untuk memverifikasi kepemilikan nomor HP melalui SMS.

Alurnya sederhana:

1. pengguna memasukkan nomor HP
2. aplikasi membuat kode verifikasi
3. pengguna mengirim SMS sesuai instruksi
4. aplikasi menunggu konfirmasi dari backend
5. jika berhasil, status berubah menjadi `VERIFIED`

## Sebelum Mulai

Sebelum menggunakan aplikasi, siapkan:

- nomor HP yang aktif dan bisa mengirim SMS
- `HMAC Secret` yang diberikan untuk akses ke backend
- `Backend URL` jika tidak menggunakan nilai default

Catatan:

- `Backend URL` default adalah `https://sms-verification-gateway.onrender.com`
- jika menggunakan backend default, biasanya pengguna hanya perlu mengisi `HMAC Secret`

## Langkah 1. Buka Halaman Awal

Saat aplikasi pertama kali dibuka, status di kanan atas akan menampilkan `IDLE`.

Pada layar ini, pengguna akan melihat:

- judul aplikasi verifikasi nomor HP
- kolom input nomor HP
- tombol `Buat Verifikasi`
- tombol gear `⚙` untuk pengaturan koneksi

![Halaman IDLE](./screenshoots/IDLE.png)

## Langkah 2. Isi Pengaturan Koneksi

Sebelum memulai verifikasi, klik tombol gear `⚙` di kanan atas.

Isi data berikut:

- `Backend URL`
  Gunakan nilai default jika backend yang dipakai adalah:
  `https://sms-verification-gateway.onrender.com`
- `HMAC Secret`
  Wajib diisi sesuai secret yang diberikan

Setelah semua terisi, klik `Simpan`.

Gunakan pengaturan ini dengan benar:

- jangan mengubah `Backend URL` jika tidak diperlukan
- pastikan `HMAC Secret` diisi lengkap
- jika salah isi secret, permintaan verifikasi bisa gagal

## Langkah 3. Masukkan Nomor HP

Setelah pengaturan disimpan:

1. isi nomor HP pada kolom `Nomor HP`
2. gunakan nomor yang sama dengan nomor yang akan dipakai untuk mengirim SMS
3. klik tombol `Buat Verifikasi`

Contoh input yang bisa digunakan:

- `081234567890`
- `81234567890`

Tips:

- pastikan nomor aktif
- jangan gunakan nomor yang berbeda saat mengirim SMS nanti

## Langkah 4. Kirim SMS Verifikasi

Jika permintaan berhasil dibuat, aplikasi akan berpindah ke status `PENDING`.

Pada layar ini akan tampil:

- nomor HP yang sedang diverifikasi
- isi SMS yang harus dikirim
- nomor tujuan SMS
- tombol `Salin isi SMS`
- tombol `Salin nomor`
- tombol `Buka Aplikasi SMS`
- tombol `Refresh Status`
- countdown masa berlaku kode

![Halaman PENDING](./screenshoots/PENDING.png)

Yang harus dilakukan pengguna:

1. salin isi SMS yang ditampilkan
2. salin nomor tujuan SMS atau gunakan tombol `Buka Aplikasi SMS`
3. kirim SMS menggunakan nomor HP yang sedang diverifikasi
4. pastikan isi SMS sama persis dengan yang ditampilkan aplikasi

Hal penting pada tahap ini:

- jangan mengubah isi SMS
- kirim ke nomor tujuan yang benar
- lakukan sebelum waktu countdown habis

## Langkah 5. Tunggu Proses Verifikasi

Setelah SMS dikirim, aplikasi akan menunggu verifikasi dari backend.

Selama status masih `PENDING`:

- aplikasi akan memeriksa status secara otomatis
- pengguna bisa menekan `Refresh Status` jika ingin mengecek manual
- jika perlu membatalkan proses, gunakan tombol `Kembali`

Jika verifikasi belum selesai:

- tunggu beberapa saat
- pastikan SMS benar-benar sudah terkirim dari nomor yang sesuai
- periksa apakah waktu kode masih tersedia

## Langkah 6. Verifikasi Berhasil

Jika proses berhasil, status akan berubah menjadi `VERIFIED`.

Pada layar ini aplikasi menampilkan:

- tanda sukses
- informasi bahwa nomor HP berhasil diverifikasi
- status akhir `VERIFIED`
- waktu verifikasi
- tombol `Verifikasi nomor lain`

![Halaman VERIFIED](./screenshoots/VERIFIED.png)

Yang dapat dilakukan pengguna:

1. pastikan status sudah `VERIFIED`
2. lihat waktu verifikasi jika diperlukan
3. klik `Verifikasi nomor lain` untuk memulai proses baru

## Jika Terjadi Masalah

Berikut beberapa kondisi yang paling umum:

### 1. Tombol `Buat Verifikasi` gagal

Periksa hal berikut:

- `HMAC Secret` sudah diisi
- `Backend URL` benar
- koneksi internet tersedia

### 2. Status tetap `PENDING`

Periksa hal berikut:

- SMS sudah benar-benar dikirim
- isi SMS tidak berubah
- SMS dikirim dari nomor yang sama dengan nomor yang diverifikasi
- kode belum kedaluwarsa

### 3. Kode habis masa berlaku

Jika waktu countdown habis:

- kembali ke langkah awal
- buat verifikasi baru
- kirim ulang SMS dengan kode terbaru

### 4. Halaman error atau tidak bisa terhubung ke backend

Periksa:

- `Backend URL`
- `HMAC Secret`
- koneksi jaringan
- apakah backend sedang aktif

## Ringkasan Cepat

1. buka aplikasi
2. klik gear `⚙`
3. isi `Backend URL` jika perlu
4. isi `HMAC Secret`
5. klik `Simpan`
6. masukkan nomor HP
7. klik `Buat Verifikasi`
8. kirim SMS sesuai instruksi
9. tunggu sampai status menjadi `VERIFIED`
