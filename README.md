# Phone Verification Web

Frontend PoC untuk verifikasi kepemilikan nomor HP menggunakan mekanisme **user mengirim SMS berisi kode unik ke nomor milik sistem**.

Frontend ini sekarang berupa **static site murni** agar cepat dideploy ke **GitHub Pages**. Request ke backend ditandatangani langsung di browser menggunakan `Backend URL` dan `HMAC Secret` yang diisi user.

## Alur Pengguna

1. User memasukkan nomor HP.
2. Browser memanggil backend SMS Verification Gateway langsung.
3. Backend mengembalikan kode unik dan nomor tujuan SMS.
4. User mengirim kode tersebut melalui SMS dari nomor yang sedang diverifikasi.
5. Android SMS Gateway menerima SMS dan meneruskannya ke webhook backend.
6. Frontend melakukan polling status verifikasi ke backend setiap 3 detik.
7. Jika backend mengembalikan status `VERIFIED`, frontend menampilkan halaman berhasil.

## Fitur

- Single-page UI dengan alur 3 langkah.
- Penandatanganan HMAC langsung di browser.
- Polling status otomatis setiap 3 detik ke endpoint status.
- Restore sesi aman dari `sessionStorage`.
- Countdown berbasis `expiresAt` dari server.
- Tombol salin isi SMS dan nomor tujuan.
- Tombol membuka aplikasi SMS via URI `sms:`.
- Responsive untuk desktop dan mobile.
- Tidak membutuhkan framework atau dependency tambahan.

## Struktur Project

```text
phone-verification-web/
├── .github/
│   └── workflows/
│       └── pages.yml
├── index.html
├── styles.css
├── app.js
├── web/
├── test/
└── README.md
```

## API Backend yang Diharapkan

### 1. Membuat Permintaan Verifikasi

```http
POST /api/v1/verifications
Content-Type: application/json
```

Request:

```json
{
  "phoneNumber": "0812 3456 7890"
}
```

Response:

```json
{
  "verificationId": "3dbda84a-7783-42dd-a597-8abe54368d14",
  "phoneNumber": "+6281234567890",
  "code": "BSREA7K9",
  "smsText": "VERIF BSREA7K9",
  "destinationNumber": "081100009999",
  "status": "PENDING",
  "expiresAt": "2026-08-29T00:01:02.457766940Z"
}
```

### 2. Mengecek Status Verifikasi

```http
GET /api/v1/verifications/{verificationId}/status
```

Saat menunggu:

```json
{
  "verificationId": "3dbda84a-7783-42dd-a597-8abe54368d14",
  "phoneNumber": "+6281234567890",
  "status": "PENDING",
  "createdAt": "2026-08-28T23:51:02.457766940Z",
  "expiresAt": "2026-08-29T00:01:02.457766940Z"
}
```

Saat berhasil:

```json
{
  "verificationId": "3dbda84a-7783-42dd-a597-8abe54368d14",
  "phoneNumber": "+6281234567890",
  "status": "VERIFIED",
  "verifiedAt": "2026-08-28T15:10:23+07:00"
}
```

Saat kedaluwarsa:

```json
{
  "verificationId": "3dbda84a-7783-42dd-a597-8abe54368d14",
  "status": "EXPIRED"
}
```

## Pengaturan Dari UI

Di panel pengaturan:

- `Backend URL` default ke `https://sms-verification-gateway.onrender.com`
- `HMAC Secret` default kosong dan wajib diisi user
- `Backend URL` disimpan di `localStorage`
- `HMAC Secret` hanya disimpan untuk sesi browser aktif

## Menjalankan Lokal

Cara paling cepat untuk test lokal:

```bash
npm run dev
```

Kemudian buka:

```text
http://localhost:3000
```

Atau deploy ke GitHub Pages lalu buka URL Pages-nya.

## Integrasi Android Incoming SMS Gateway

Android gateway bukan bagian dari repository frontend ini.

Komponen yang digunakan untuk PoC:

```text
https://github.com/bogkonstantin/android_income_sms_gateway_webhook
```

Android gateway dikonfigurasikan untuk mengirim incoming SMS ke webhook backend, misalnya:

```text
POST https://phone-verification-api.example.com/internal/sms/incoming
```

Frontend tidak berkomunikasi langsung dengan Android gateway, tetapi sekarang berkomunikasi langsung dengan backend SMS Verification Gateway.

## Security Notes

Frontend hanya bertanggung jawab untuk UI dan komunikasi dengan backend. Validasi keamanan tetap dilakukan di backend, termasuk:

- normalisasi nomor HP;
- code expiration;
- single-use verification code;
- pencocokan sender SMS + verification code;
- rate limiting;
- HMAC validation untuk webhook Android;
- webhook idempotency;
- audit event yang diperlukan;
- HTTPS.

Jangan menganggap data dari frontend sebagai trusted input.

## GitHub Pages

Workflow [.github/workflows/pages.yml](/Users/andreyantopratama/Downloads/phone-verification/phone-verification-frontend/.github/workflows/pages.yml) sudah ada. Setelah push ke branch `main`, GitHub Actions akan mengunggah isi repo sebagai artifact Pages.

Alur deploy:

```bash
git add .
git commit -m "your message"
git push origin main
```

Saat workflow jalan, `npm run build:pages` akan membuat `dist/` lalu GitHub Pages akan publish isi folder itu.

Catatan penting:

- Backend harus mengizinkan CORS dari domain GitHub Pages Anda
- User harus mengisi `HMAC Secret` sendiri di panel settings setelah halaman terbuka
- Pendekatan ini cepat untuk deploy, tetapi secret tidak lagi terlindungi dari browser

## License

Gunakan atau sesuaikan sesuai kebutuhan internal/PoC Anda.
