import { db } from './db';
import { ENV } from './config';
import { getFile } from './storage';

/**
 * Brand untuk halaman publik (beranda, login, harga, verifikasi, halaman perantara shortlink).
 * Sumbernya ruang kerja milik superadmin yang terakhir mengunggah logo/nama brand lewat menu Brand & Logo.
 * Hanya nama brand dan versi logo yang dibaca; tidak ada data rahasia. Hasil di-cache di memori 60 detik.
 */
export type PublicBrand = { name: string; logoV: number; workspaceId: string } | null;
let memo: { at: number; v: PublicBrand } | null = null;
let logoMemo: { key: string; bytes: Uint8Array } | null = null;

export function invalidatePublicBrand() { memo = null; }

export async function publicBrand(): Promise<PublicBrand> {
  if (memo && Date.now() - memo.at < 60_000) return memo.v;
  let v: PublicBrand = null;
  try {
    const emails = ENV.superadminEmails;
    const [r] = await db()`
      select w.id, coalesce(w.settings->>'brandName', '') as name, coalesce((w.settings->>'brandLogoV')::bigint, 0) as logo_v
      from workspaces w join profiles p on p.id = w.owner_id
      where w.status = 'aktif' and (p.platform_role = 'superadmin' or lower(p.email) = any(${emails}::text[]))
        and (w.settings ? 'brandLogoV' or coalesce(w.settings->>'brandName', '') <> '')
      order by coalesce((w.settings->>'brandLogoV')::bigint, 0) desc, w.updated_at desc limit 1`;
    if (r) v = { name: String(r.name || '').slice(0, 40), logoV: Number(r.logoV) || 0, workspaceId: r.id };
  } catch (e) { console.warn(JSON.stringify({ publicBrand: 'load', msg: (e as Error).message })); }
  memo = { at: Date.now(), v };
  return v;
}

/** Data brand untuk BOOT halaman publik: nama + URL logo same-origin (CSP img-src 'self'). */
export async function publicBrandBoot(): Promise<{ name: string; logo: string }> {
  const b = await publicBrand();
  return { name: b?.name || '', logo: b?.logoV ? '/brand/logo?v=' + b.logoV : '' };
}

/** Byte PNG logo brand publik (sudah tervalidasi saat diunggah), atau null bila tidak ada. */
export async function publicBrandLogo(): Promise<{ bytes: Uint8Array; v: number } | null> {
  const b = await publicBrand();
  if (!b?.logoV) return null;
  const key = b.workspaceId + ':' + b.logoV;
  if (logoMemo?.key === key) return { bytes: logoMemo.bytes, v: b.logoV };
  const bytes = await getFile(`branding/${b.workspaceId}/brand-${b.logoV}.png`);
  logoMemo = { key, bytes };
  return { bytes, v: b.logoV };
}
