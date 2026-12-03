import { db } from '../db';
import { vErr } from '../errors';
import { audit } from '../audit';
import { rateLimit } from '../ratelimit';
import { me, requireSession, type Ctx } from '../session';
import { str } from '../util';
import { getFile, putFile, removeFiles } from '../storage';
import { checkPng, PNG_MAX_BYTES as MAX_BYTES } from '../png';
import { invalidatePublicBrand } from '../publicBrand';

/**
 * Logo brand ruang kerja (tampil di sidebar) dan logo QR (ditanam di tengah QR/barcode).
 *
 * Keamanan unggahan:
 * - Browser menggambar ulang gambar ke canvas dan mengirim PNG hasil canvas (SVG ditolak sejak awal),
 *   jadi metadata, skrip, atau muatan tersembunyi di berkas asli tidak ikut.
 * - Server tetap tidak percaya: hanya PNG valid (signature, struktur chunk, CRC, IHDR) dengan daftar chunk
 *   yang diizinkan, ukuran ≤ 300 KB dan dimensi 16–1024 px. Tidak ada chunk teks/metadata.
 * - Disimpan di bucket privat (`documents`, folder `branding/<workspace>/`) lewat kunci server, dan hanya
 *   dikirim ke anggota ruang kerja sebagai data URL PNG (sesuai CSP img-src 'self' data:).
 */
export type LogoKind = 'brand' | 'qr';
function decodeDataUrl(s: unknown): Uint8Array {
  const v = String(s || '');
  const m = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!m || m[1].length > Math.ceil(MAX_BYTES / 3) * 4 + 4) throw vErr('logo', 'Berkas logo tidak valid atau terlalu besar (maks. 300 KB).');
  return new Uint8Array(Buffer.from(m[1], 'base64'));
}
function kindOf(p: any): LogoKind {
  if (p?.kind === 'brand' || p?.kind === 'qr') return p.kind;
  throw vErr('kind', 'Jenis logo tidak dikenal.');
}
const keyOf = (k: LogoKind) => (k === 'brand' ? 'brandLogoV' : 'qrLogoV');
const pathOf = (ws: string, k: LogoKind, v: number) => `branding/${ws}/${k}-${v}.png`;
const vOf = (u: Ctx, k: LogoKind) => Number((u.settings as Record<string, unknown>)[keyOf(k)] || 0);

/** Untuk semua anggota: logo ruang kerja aktif sebagai data URL (atau null). */
export async function getBranding(_p: any, u: Ctx) {
  const load = async (k: LogoKind) => {
    const v = vOf(u, k);
    if (!v) return null;
    try { return 'data:image/png;base64,' + Buffer.from(await getFile(pathOf(u.workspaceId, k, v))).toString('base64'); }
    catch (e) { console.warn(JSON.stringify({ brand: 'load', kind: k, msg: (e as Error).message })); return null; }
  };
  const [brandLogo, qrLogo] = await Promise.all([load('brand'), load('qr')]);
  return { workspaceId: u.workspaceId, brandName: str((u.settings as Record<string, unknown>).brandName, 40), brandLogo, qrLogo, brandLogoV: vOf(u, 'brand'), qrLogoV: vOf(u, 'qr') };
}

/** Admin: unggah logo brand / logo QR (PNG hasil canvas di browser). */
export async function uploadLogo(p: any, u: Ctx) {
  await rateLimit('brand:' + u.workspaceId, 20, 3600, 'Terlalu sering mengganti logo. Coba lagi nanti.');
  const kind = kindOf(p);
  const bytes = decodeDataUrl(p.data);
  let dim: { width: number; height: number };
  try { dim = checkPng(bytes); } catch (e) { throw vErr('logo', (e as Error).message); }
  const prev = vOf(u, kind);
  const v = Date.now();
  await putFile(pathOf(u.workspaceId, kind, v), bytes, 'image/png');
  await db()`update workspaces set settings = settings || ${db().json({ [keyOf(kind)]: v })} where id = ${u.workspaceId}`;
  if (prev) await removeFiles([pathOf(u.workspaceId, kind, prev)]);
  await audit(u, 'workspace.logo', 'Workspace', u.workspaceId, prev ? { kind, v: prev } : null, { kind, v, bytes: bytes.length, ...dim });
  return fresh(u);
}

/** Admin: hapus logo brand / logo QR (kembali ke logo bawaan). */
export async function removeLogo(p: any, u: Ctx) {
  const kind = kindOf(p);
  const prev = vOf(u, kind);
  await db()`update workspaces set settings = settings - ${keyOf(kind)}::text where id = ${u.workspaceId}`;
  if (prev) await removeFiles([pathOf(u.workspaceId, kind, prev)]);
  await audit(u, 'workspace.logoRemove', 'Workspace', u.workspaceId, { kind, v: prev }, null);
  return fresh(u);
}

/** Admin: nama brand yang tampil di sidebar (kosong = nama aplikasi). */
export async function saveBrandName(p: any, u: Ctx) {
  const name = str(p.brandName, 40).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (name && name.length < 2) throw vErr('brandName', 'Nama brand minimal 2 karakter.');
  const before = str((u.settings as Record<string, unknown>).brandName, 40);
  await db()`update workspaces set settings = settings || ${db().json({ brandName: name })} where id = ${u.workspaceId}`;
  await audit(u, 'workspace.brandName', 'Workspace', u.workspaceId, { brandName: before }, { brandName: name });
  return fresh(u);
}

async function fresh(u: Ctx) {
  invalidatePublicBrand(); // halaman publik memakai brand ruang kerja superadmin
  const f = await requireSession(u.sb, u);
  return { ...(await getBranding({}, f)), me: me(f) };
}
