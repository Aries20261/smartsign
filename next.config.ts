import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' }
];

// ID build unik untuk setiap build (commit Vercel bila ada, selain itu waktu build). Dipakai sebagai ?v= aset JS/CSS
// agar cache "immutable" selalu diganti saat deploy baru, juga untuk deploy manual/CLI yang tidak punya commit.
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 10) || 'b' + Date.now().toString(36);

const nextConfig: NextConfig = {
  env: { SMARTSIGN_BUILD_ID: BUILD_ID, SMARTSIGN_BUILD_AT: new Date().toISOString() },
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['postgres', 'nodemailer', 'pdf-lib'],
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/vendor/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] },
      // JS/CSS selalu dipanggil dengan ?v=<versi deploy>, jadi aman di-cache lama: kunjungan berikutnya tanpa unduh/validasi ulang.
      { source: '/js/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/css/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] }
    ];
  }
};

export default nextConfig;
