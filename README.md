# Phone Verification Web

Frontend PoC untuk verifikasi kepemilikan nomor HP menggunakan mekanisme **user mengirim SMS berisi kode unik ke nomor milik sistem**.

Frontend ini dibuat sebagai static web sehingga dapat langsung di-host menggunakan **GitHub Pages** tanpa server frontend tambahan.

## Alur Pengguna

1. User memasukkan nomor HP.
2. Frontend meminta kode verifikasi ke backend.
3. Backend mengembalikan kode unik dan nomor tujuan SMS.
4. User mengirim kode tersebut melalui SMS dari nomor yang sedang diverifikasi.
5. Android SMS Gateway menerima SMS dan meneruskannya ke webhook backend.
6. Frontend melakukan polling status verifikasi ke backend setiap 3 detik.
7. Jika backend mengembalikan status `VERIFIED`, frontend menampilkan halaman berhasil.

## Fitur

- Single-page UI dengan alur 3 langkah.
- Tombol **Next** untuk melanjutkan proses.
- Normalisasi input nomor Indonesia ke format `+62`.
- Backend URL dapat diatur melalui ikon pengaturan kecil di kanan atas.
- Backend URL disimpan di `localStorage` browser.
- Countdown masa berlaku kode.
- Polling status otomatis setiap 3 detik.
- Tombol pengecekan status manual.
- Tombol salin kode.
- Responsive untuk desktop dan mobile.
- Tidak membutuhkan framework atau proses build.
- GitHub Actions sudah tersedia untuk deployment GitHub Pages.

## Struktur Project

```text
phone-verification-web/
├── .github/
│   └── workflows/
│       └── pages.yml
├── index.html
├── styles.css
├── app.js
└── README.md
```

## API Backend yang Diharapkan

### 1. Membuat Permintaan Verifikasi

```http
POST /api/v1/phone-verifications
Content-Type: application/json
```

Request:

```json
{
  "phoneNumber": "+6281234567890"
}
```

Response minimal:

```json
{
  "verificationId": "3dbda84a-7783-42dd-a597-8abe54368d14",
  "phoneNumber": "+6281234567890",
  "code": "BSRE-A7K9P2",
  "destination": "+628111234567",
  "expiresIn": 300,
  "status": "WAITING_SMS"
}
```

`expiresAt` juga dapat dikirim oleh backend. Jika tersedia, frontend akan menggunakannya menggantikan `expiresIn`.

### 2. Mengecek Status Verifikasi

```http
GET /api/v1/phone-verifications/{verificationId}
```

Saat menunggu:

```json
{
  "verificationId": "3dbda84a-7783-42dd-a597-8abe54368d14",
  "phoneNumber": "+6281234567890",
  "status": "WAITING_SMS"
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

## Konfigurasi Backend URL

Pada halaman frontend terdapat ikon **gear/pengaturan** kecil di kanan atas.

Klik ikon tersebut lalu isi:

```text
https://phone-verification-api.example.com
```

Nilai disimpan menggunakan:

```text
localStorage.phoneVerificationBackendUrl
```

Backend URL bukan secret. Jangan pernah menyimpan API key, webhook secret, HMAC secret, token service account, atau credential lainnya di frontend.

## Menjalankan Lokal

Karena frontend menggunakan `fetch()`, sebaiknya jangan membuka `index.html` langsung menggunakan `file://`.

Jalankan static HTTP server sederhana, misalnya dengan Python:

```bash
python3 -m http.server 8080
```

Kemudian buka:

```text
http://localhost:8080
```

## Deployment ke GitHub Pages

### 1. Buat repository

Contoh:

```text
phone-verification-web
```

### 2. Push project

```bash
git init
git add .
git commit -m "feat: initial phone verification frontend"
git branch -M main
git remote add origin https://github.com/USERNAME/phone-verification-web.git
git push -u origin main
```

### 3. Aktifkan GitHub Pages

Di repository GitHub:

```text
Settings
→ Pages
→ Build and deployment
→ Source: GitHub Actions
```

Workflow `.github/workflows/pages.yml` akan melakukan deployment setiap ada push ke branch `main`.

URL biasanya menjadi:

```text
https://USERNAME.github.io/phone-verification-web/
```

## CORS Backend

Jika frontend menggunakan GitHub Pages, backend harus mengizinkan origin GitHub Pages tersebut.

Contoh:

```text
https://USERNAME.github.io
```

Untuk production, sebaiknya jangan menggunakan wildcard `*` jika API menggunakan autentikasi atau memproses data sensitif.

## Integrasi Android Incoming SMS Gateway

Android gateway bukan bagian dari repository frontend ini.

Komponen yang digunakan untuk PoC:

```text
https://github.com/bogkonstantin/android_income_sms_gateway_webhook
```

Android gateway dikonfigurasikan untuk mengirim incoming SMS ke webhook backend, misalnya:

```text
POST https://phone-verification-api.example.com/api/v1/webhooks/sms
```

Frontend tidak berkomunikasi langsung dengan Android gateway.

## Security Notes

Frontend hanya bertanggung jawab untuk UI dan komunikasi dengan REST API. Validasi keamanan harus dilakukan di backend, termasuk:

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

## License

Gunakan atau sesuaikan sesuai kebutuhan internal/PoC Anda.
