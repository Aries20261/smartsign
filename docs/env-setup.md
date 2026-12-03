# Pengaturan keamanan setelah audit

Panduan ini melengkapi perbaikan keamanan tahap 1 dan 2. Urutannya bisa diikuti dari atas ke bawah.

## 1. Migrasi database (wajib untuk fitur OTP Q-Sign)

Buka Supabase → **SQL Editor** → **New query**, tempel isi
`supabase/migrations/20261203000000_qsign_verify.sql`, lalu **Run**. Perintahnya aman dijalankan
ulang (`add column if not exists`). Setelah itu `/api/health` harus menampilkan `"migrasi": "OK"`.

## 2. APP_SECRET

Kunci ini dipakai untuk HMAC barcode TTD Realtime, enkripsi token tautan TTD, dan hash IP.

- **Bila belum diisi**, aplikasi tetap berjalan memakai kunci lama `smartsign` (sama seperti versi
  sebelumnya), tetapi `/api/health` menampilkan peringatan dan log server mencatatnya. Kunci ini
  ada di kode sumber, jadi barcode TTD bisa dipalsukan oleh siapa pun yang membacanya.
- **Cara mengisi** (Vercel → Project → Settings → Environment Variables), untuk Production dan Preview:
  - `APP_SECRET` = nilai acak minimal 32 karakter (`openssl rand -hex 32`).
  - `APP_SECRET_PREVIOUS` = `smartsign` **bila sebelumnya APP_SECRET kosong**. Ini membuat barcode
    TTD yang sudah dicetak dan tautan TTD yang belum ditandatangani tetap terbaca.
- Redeploy. Setelah barcode TTD lama tidak dipakai lagi, kosongkan `APP_SECRET_PREVIOUS` agar
  kunci lama berhenti diterima.

## 3. Mayar (boleh menunggu persetujuan akun)

Selama `MAYAR_API_KEY` dan `MAYAR_WEBHOOK_TOKEN` kosong:

- Halaman paket menampilkan "Pembayaran belum dikonfigurasi" dan tidak membuat tagihan.
- `POST /api/webhooks/mayar` menjawab 503 dan tidak memproses apa pun.
- `/api/health` menampilkan `belum diatur (pembayaran nonaktif)`; ini bukan kegagalan.

Setelah akun Mayar disetujui:

1. `MAYAR_API_KEY` dari dashboard Mayar → Integration → API Key.
2. `MAYAR_WEBHOOK_TOKEN` = nilai acak (`openssl rand -hex 24`).
3. Daftarkan webhook di Mayar: `https://<APP_URL>/api/webhooks/mayar?token=<MAYAR_WEBHOOK_TOKEN>`.
4. Redeploy.

## 4. Supabase Auth (S7, hanya bisa lewat dashboard)

Supabase → **Authentication**:

| Menu | Pengaturan |
| --- | --- |
| Sign In / Providers → Email | **Allow new users to sign up**: matikan bila pendaftaran publik ditutup. Pengaturan aplikasi saja tidak cukup karena endpoint signup Supabase bisa dipanggil langsung. |
| Sign In / Providers → Email | **Confirm email**: aktif. |
| Sign In / Providers → Email (atau Policies → Password) | **Minimum password length** 10 dan **Password requirements** huruf + angka. |
| Sign In / Providers → Email (atau Policies → Password) | **Leaked password protection**: aktif (butuh paket Pro). |
| Attack Protection | **CAPTCHA protection**: **jangan diaktifkan dulu.** Formulir login/daftar belum mengirim token CAPTCHA, jadi semua login akan gagal. Penguncian login per email+IP sudah menahan tebak password. |
| Rate Limits | Tinjau batas email/OTP/sign-in; nilai bawaan umumnya cukup. |

## 5. Opsional

- `ALLOW_SUPERADMIN_WS_UNLOCK=1` hanya bila admin biasa di ruang kerja milik superadmin memang perlu
  batas tanpa paket.
