import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { AppError } from '@gerak/ipc-contract';

export interface ZipEntry {
  name: string;
  data: Buffer;
}

const MAX_ENTRIES = 500;
const MAX_TOTAL_UNCOMPRESSED = 50 * 1024 * 1024;
const ALLOWED_ARCHIVE_PATH_RE = /^(project\.json|assets\/[A-Za-z0-9._/-]+|audio\/(vo|music)\/[A-Za-z0-9._/-]+)$/;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Validasi path entri arsip `.gerak`: tolak path traversal, drive letter, null byte, segmen `.`/`..`. */
export function isSafeGerakEntryPath(name: string): boolean {
  if (!name || name.includes('\0') || name.includes('\\')) return false;
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return false;
  const parts = name.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return false;
  return ALLOWED_ARCHIVE_PATH_RE.test(name);
}

/** Bersihkan SVG dari script/handler berbahaya sebelum dimasukkan ke folder proyek. */
export function sanitizeSvgContent(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

/** Membangun arsip ZIP standar (deflate) di memori dari daftar entri valid. */
export function createZipArchive(entries: readonly ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    if (!isSafeGerakEntryPath(entry.name)) {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, `Nama entri tidak aman: ${entry.name}`);
    }
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const compressed = deflateRawSync(entry.data);
    const sum = crc32(entry.data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 bit
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4); // UNIX + v3.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // regular file permissions
    central.writeUInt32LE(offset, 42);

    localChunks.push(localHeader, nameBuf, compressed);
    centralChunks.push(central, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

/** Membaca dan memverifikasi arsip ZIP `.gerak` dengan penolakan ketat terhadap zip-slip, symlink, dan zip-bomb. */
export function readZipArchive(raw: Uint8Array): ZipEntry[] {
  const buf = Buffer.from(raw);
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Berkas bukan arsip .gerak ZIP yang valid');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > MAX_ENTRIES) {
    throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Arsip .gerak melebihi batas jumlah berkas');
  }

  const entries: ZipEntry[] = [];
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Header direktori pusat ZIP rusak');
    }
    const method = buf.readUInt16LE(cursor + 10);
    const expectedCrc = buf.readUInt32LE(cursor + 16);
    const compSize = buf.readUInt32LE(cursor + 20);
    const uncompSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const extAttr = buf.readUInt32LE(cursor + 38);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    // Tolak symlink POSIX (0o120000) dan path tidak aman (zip-slip).
    if (((extAttr >>> 16) & 0o170000) === 0o120000) {
      throw new AppError('FORBIDDEN', 'error.ipc.forbidden', false, 'Symlink tidak diizinkan dalam arsip .gerak');
    }
    if (!isSafeGerakEntryPath(name)) {
      throw new AppError('FORBIDDEN', 'error.ipc.forbidden', false, `Path berbahaya ditolak: ${name}`);
    }

    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED) {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Ukuran terkompresi arsip melebihi batas aman 50 MB');
    }

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Header lokal ZIP rusak');
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compSize > buf.length) {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Data entri ZIP terpotong');
    }

    const compressedSlice = buf.subarray(dataStart, dataStart + compSize);
    let data: Buffer;
    if (method === 0) {
      data = Buffer.from(compressedSlice);
    } else if (method === 8) {
      data = inflateRawSync(compressedSlice, { maxOutputLength: MAX_TOTAL_UNCOMPRESSED });
    } else {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Metode kompresi ZIP tidak didukung');
    }

    if (data.length !== uncompSize || crc32(data) !== expectedCrc) {
      throw new AppError('VALIDATION', 'error.ipc.validation', false, 'Checksum CRC32 ZIP tidak cocok');
    }

    if (name.toLowerCase().endsWith('.svg')) {
      data = Buffer.from(sanitizeSvgContent(data.toString('utf8')), 'utf8');
    }

    entries.push({ name, data });
  }

  return entries;
}
