import { publicBrandLogo } from '@/server/publicBrand';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Logo brand untuk halaman publik. Hanya PNG yang sudah divalidasi saat diunggah; 404 bila belum ada (klien memakai logo bawaan). */
export async function GET(req: Request) {
  const base = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin' };
  let logo: Awaited<ReturnType<typeof publicBrandLogo>> = null;
  try { logo = await publicBrandLogo(); } catch (e) { console.warn(JSON.stringify({ brandLogo: 'get', msg: (e as Error).message })); }
  if (!logo) return new Response('Not found', { status: 404, headers: { ...base, 'cache-control': 'public, max-age=60', 'content-type': 'text/plain; charset=utf-8' } });
  const exact = new URL(req.url).searchParams.get('v') === String(logo.v);
  return new Response(Buffer.from(logo.bytes), {
    headers: { ...base, 'content-type': 'image/png', 'cache-control': exact ? 'public, max-age=31536000, immutable' : 'public, max-age=300' }
  });
}
