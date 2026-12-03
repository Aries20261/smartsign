/** Validasi ketat PNG (tanpa dependensi): signature, urutan & CRC chunk, IHDR, daftar chunk yang diizinkan, tanpa data setelah IEND. */
export const PNG_MAX_BYTES = 300 * 1024;
const MIN_DIM = 16, MAX_DIM = 1024;
const ALLOWED_CHUNKS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'pHYs', 'sBIT', 'bKGD', 'iCCP', 'iDOT']);
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Validasi ketat PNG. Mengembalikan dimensi bila sah, melempar error validasi bila tidak. */
export function checkPng(b: Uint8Array): { width: number; height: number } {
  const bad = (m = 'Berkas logo tidak valid. Gunakan gambar PNG, JPG, atau WEBP.') => new Error(m);
  if (b.length < 67) throw bad();
  if (b.length > PNG_MAX_BYTES) throw bad('Ukuran logo setelah diproses maksimal 300 KB. Gunakan gambar yang lebih sederhana.');
  for (let i = 0; i < 8; i++) if (b[i] !== PNG_SIG[i]) throw bad();
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let off = 8, width = 0, height = 0, first = true, ended = false, idat = false;
  while (off < b.length) {
    if (off + 12 > b.length) throw bad();
    const len = dv.getUint32(off);
    const type = String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]);
    if (len > b.length - off - 12) throw bad();
    if (!/^[A-Za-z]{4}$/.test(type) || !ALLOWED_CHUNKS.has(type)) throw bad();
    if (dv.getUint32(off + 8 + len) !== crc32(b, off + 4, off + 8 + len)) throw bad();
    if (first) {
      if (type !== 'IHDR' || len !== 13) throw bad();
      width = dv.getUint32(off + 8); height = dv.getUint32(off + 12);
      const depth = b[off + 16], color = b[off + 17], interlace = b[off + 20];
      if (![1, 2, 4, 8, 16].includes(depth) || ![0, 2, 3, 4, 6].includes(color) || interlace > 1) throw bad();
      first = false;
    } else if (type === 'IHDR') throw bad();
    if (type === 'IDAT') idat = true;
    off += 12 + len;
    if (type === 'IEND') { ended = true; break; }
  }
  if (!ended || !idat || off !== b.length) throw bad();
  if (width < MIN_DIM || height < MIN_DIM || width > MAX_DIM || height > MAX_DIM) throw bad('Dimensi logo harus antara 16 dan 1024 piksel.');
  return { width, height };
}

