-- SmartSign: verifikasi identitas penanda tangan TTD Realtime lewat OTP email (temuan audit T1).
-- Aman dijalankan ulang. Jalankan di Supabase SQL Editor setelah 20261126000000_quick_sign.sql.

alter table public.sign_requests add column if not exists signer_email text;
alter table public.sign_requests add column if not exists otp_hash text;
alter table public.sign_requests add column if not exists otp_expires_at timestamptz;
alter table public.sign_requests add column if not exists otp_attempts integer not null default 0;
-- diisi hanya bila penanda tangan memasukkan OTP yang dikirim ke signer_email
alter table public.sign_requests add column if not exists verified_email text;
alter table public.sign_requests add column if not exists verified_at timestamptz;
