#!/usr/bin/env node
/**
 * YouTube connector for Gerak Motion: upload the rendered MP4 straight to the user's channel
 * (YouTube Data API v3, no third-party relay). Every command prints one JSON object on stdout.
 *
 * One-time setup (the user creates their own Google Cloud "Desktop app" OAuth client):
 *   node youtube.mjs --setup --client-secret ~/Downloads/client_secret_XXX.json
 *   node youtube.mjs --login            # opens Google sign-in in the user's browser (waits ≤ 5 min)
 *   node youtube.mjs --status           # connected channel
 *
 * Upload (default privacy: private; resumable, re-run the same command to continue):
 *   node youtube.mjs --upload video.mp4 --title "Judul" --description-file desc.txt \
 *     --chapters audio/chapters.txt --tags "sains,edukasi" --privacy private|unlisted|public \
 *     --made-for-kids no --category 27 --lang id [--thumbnail thumb.png] [--publish-at 2027-01-05T10:00:00+07:00] [--notify no]
 *   node youtube.mjs --upload video.mp4 --meta youtube.json [--dry-run]
 *     # youtube.json holds title, description, hashtags, tags, category, language, madeForKids,
 *     # privacy, publishAt, thumbnail, chapters (paths relative to the json). CLI flags override it.
 *     # --dry-run prints exactly what would be uploaded, without uploading (for the user's approval).
 *   node youtube.mjs --upload video.mp4 --meta youtube.json --kit [UPLOAD.md]
 *     # writes a copy-paste sheet for uploading by hand in YouTube Studio (no login needed).
 *   --expect-channel @Handle (or "expectChannel" in youtube.json) refuses to upload to any other channel.
 *   node youtube.mjs --check VIDEO_ID   # processing / privacy status
 *   node youtube.mjs --set-thumbnail VIDEO_ID --thumbnail thumb.png
 *   node youtube.mjs --logout           # revoke access and forget tokens
 *
 * Tokens live in ~/.gerak-motion/youtube.json (mode 0600), never in the video folder.
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';

const STORE_PATH = join(homedir(), '.gerak-motion', 'youtube.json');
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3';
const CHUNK_BYTES = 32 * 256 * 1024; // 8 MiB; resumable chunks must be multiples of 256 KiB
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const PRIVACY = new Set(['private', 'unlisted', 'public']);
const CATEGORIES = { pendidikan: '27', education: '27', sains: '28', science: '28', hiburan: '24', entertainment: '24', orang: '22', people: '22' };
// Names as YouTube Studio shows them in Indonesian, for the manual upload sheet.
const CATEGORY_NAMES = {
  1: 'Film & Animasi', 2: 'Mobil & Kendaraan', 10: 'Musik', 15: 'Hewan Peliharaan & Binatang', 17: 'Olahraga',
  19: 'Perjalanan & Acara', 20: 'Game', 22: 'Orang & Blog', 23: 'Komedi', 24: 'Hiburan', 25: 'Berita & Politik',
  26: 'Gaya & Cara', 27: 'Pendidikan', 28: 'Ilmu Pengetahuan & Teknologi', 29: 'Nonprofit & Aktivisme',
};
const LANGUAGE_NAMES = { id: 'Indonesia', en: 'Inggris', ms: 'Melayu', jv: 'Jawa', su: 'Sunda' };

const SETUP_GUIDE = [
  '1. Buka console.cloud.google.com → buat project baru (mis. "Gerak Upload").',
  '2. APIs & Services → Library → aktifkan "YouTube Data API v3".',
  '3. Google Auth Platform → Branding: isi nama aplikasi & email. Audience: External, lalu tambahkan email Google kamu sebagai Test user.',
  '4. Clients → Create client → Application type "Desktop app" → Create → Download JSON.',
  '5. Jalankan: node youtube.mjs --setup --client-secret <path file JSON tadi>, lalu node youtube.mjs --login.',
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[k] = true;
    else {
      args[k] = next;
      i++;
    }
  }
  return args;
}

const str = (v) => (typeof v === 'string' ? v : undefined);
const print = (obj) => console.log(JSON.stringify(obj, null, 2));
const log = (msg) => console.error(`[youtube] ${msg}`);
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

class YtError extends Error {
  constructor(message, extra = {}) {
    super(message);
    Object.assign(this, extra);
  }
}

function loadStore() {
  try {
    if (existsSync(STORE_PATH)) return JSON.parse(readFileSync(STORE_PATH, 'utf8'));
  } catch {
    // a corrupt store behaves like "not set up"
  }
  return {};
}

function saveStore(store) {
  mkdirSync(dirname(STORE_PATH), { recursive: true });
  writeFileSync(STORE_PATH, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
}

function openBrowser(url) {
  const [cmd, cmdArgs] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try {
    spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true }).unref();
    return true;
  } catch {
    return false;
  }
}

async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

function readClientSecret(path) {
  const raw = JSON.parse(readFileSync(resolve(path), 'utf8'));
  const c = raw.installed || raw.web;
  if (!c?.client_id) throw new YtError('File ini bukan OAuth client JSON dari Google Cloud.');
  if (!raw.installed) throw new YtError('Client ini bertipe "Web application". Buat ulang dengan tipe "Desktop app".');
  return { clientId: c.client_id, clientSecret: c.client_secret || '' };
}

async function login(store) {
  if (!store.clientId) throw new YtError('YouTube belum di-setup.', { setupGuide: SETUP_GUIDE });
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const state = b64url(randomBytes(16));

  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const redirectUri = `http://127.0.0.1:${server.address().port}`;
  const url = `${AUTH_URL}?${new URLSearchParams({
    client_id: store.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
  })}`;

  const opened = openBrowser(url);
  log(`${opened ? 'Browser dibuka' : 'Buka link ini di browser'} untuk login Google (menunggu maks. 5 menit):`);
  log(url);

  const code = await new Promise((resolveCode, rejectCode) => {
    const timer = setTimeout(() => rejectCode(new YtError('Login tidak diselesaikan dalam 5 menit. Jalankan --login lagi.')), LOGIN_TIMEOUT_MS);
    server.on('request', (req, res) => {
      const q = new URL(req.url, redirectUri).searchParams;
      if (!q.has('code') && !q.has('error')) {
        res.writeHead(404).end();
        return;
      }
      const okState = q.get('state') === state;
      const page = (msg) => `<!doctype html><meta charset="utf-8"><body style="font:18px system-ui;padding:48px">${msg}</body>`;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      if (q.get('error') || !okState) {
        res.end(page('Login dibatalkan atau tidak valid. Kembali ke Claude dan coba lagi.'));
        clearTimeout(timer);
        rejectCode(new YtError(q.get('error') === 'access_denied' ? 'Izin YouTube ditolak di layar Google.' : `Login gagal (${q.get('error') || 'state tidak cocok'}).`));
        return;
      }
      res.end(page('Berhasil tersambung ke YouTube. Tab ini boleh ditutup dan kembali ke Claude.'));
      clearTimeout(timer);
      resolveCode(q.get('code'));
    });
  }).finally(() => server.close());

  const tok = await postForm(TOKEN_URL, {
    client_id: store.clientId,
    client_secret: store.clientSecret,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  });
  if (!tok.ok) throw new YtError(`Google menolak penukaran token (${tok.json.error || tok.status}).`);
  if (!tok.json.refresh_token && !store.refreshToken) {
    throw new YtError('Google tidak memberi refresh token. Cabut akses aplikasi di myaccount.google.com/permissions lalu --login lagi.');
  }
  store.refreshToken = tok.json.refresh_token || store.refreshToken;
  store.accessToken = tok.json.access_token;
  store.accessTokenExpiresAt = Date.now() + (tok.json.expires_in || 3600) * 1000;
  store.channel = await fetchChannel(store);
  saveStore(store);
  return store.channel;
}

async function accessToken(store) {
  if (!store.refreshToken) throw new YtError('Belum login ke YouTube. Jalankan: node youtube.mjs --login');
  if (store.accessToken && Date.now() < (store.accessTokenExpiresAt || 0) - 60_000) return store.accessToken;
  const tok = await postForm(TOKEN_URL, {
    client_id: store.clientId,
    client_secret: store.clientSecret,
    grant_type: 'refresh_token',
    refresh_token: store.refreshToken,
  });
  if (!tok.ok) {
    // Apps left in "Testing" get refresh tokens that Google expires after a while; the fix is one more login.
    if (tok.json.error === 'invalid_grant') throw new YtError('Sesi YouTube kedaluwarsa atau dicabut. Jalankan: node youtube.mjs --login', { needsLogin: true });
    throw new YtError(`Gagal memperbarui token (${tok.json.error || tok.status}).`);
  }
  store.accessToken = tok.json.access_token;
  store.accessTokenExpiresAt = Date.now() + (tok.json.expires_in || 3600) * 1000;
  saveStore(store);
  return store.accessToken;
}

function apiError(status, json) {
  const reason = json?.error?.errors?.[0]?.reason || json?.error?.status || '';
  const msg = json?.error?.message || `HTTP ${status}`;
  const hints = {
    quotaExceeded: 'Kuota harian YouTube API habis. Coba lagi besok (reset tengah malam waktu Pasifik).',
    uploadLimitExceeded: 'Batas upload harian channel tercapai. Coba lagi besok.',
    youtubeSignupRequired: 'Akun Google ini belum punya channel YouTube. Buat channel dulu di youtube.com.',
    forbidden: 'Akun ini tidak diizinkan melakukan aksi tersebut.',
    accessNotConfigured: 'YouTube Data API v3 belum diaktifkan di project Google Cloud.',
  };
  return new YtError(hints[reason] || `YouTube API: ${msg}`, { status, reason });
}

async function api(store, path, { method = 'GET', query, body } = {}) {
  const url = new URL(`${API}${path}`);
  for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${await accessToken(store)}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError(res.status, json);
  return json;
}

async function fetchChannel(store) {
  const json = await api(store, '/channels', { query: { part: 'snippet', mine: 'true' } });
  const ch = json.items?.[0];
  if (!ch) throw new YtError('Akun Google ini belum punya channel YouTube. Buat channel dulu di youtube.com.');
  return { id: ch.id, title: ch.snippet?.title, handle: ch.snippet?.customUrl || null, url: `https://www.youtube.com/channel/${ch.id}` };
}

const normHandle = (h) => String(h || '').trim().replace(/^@/, '').toLowerCase();

/** Accounts often own several channels; uploading to the wrong one is hard to undo. */
function channelMismatch(channel, expected) {
  if (!expected || !channel) return null;
  const want = normHandle(expected);
  if (normHandle(channel.handle) === want || normHandle(channel.title).replace(/\s+/g, '') === want) return null;
  return `Akun yang tersambung adalah channel "${channel.title}"${channel.handle ? ` (${channel.handle})` : ''}, bukan @${String(expected).replace(/^@/, '')}. Jalankan --logout lalu --login dan pilih channel yang benar.`;
}

function perLanguage(value, rel, lang) {
  if (typeof value === 'string' && value) return { [lang || '']: rel(value) };
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([l, p]) => [l, rel(p)]));
  return undefined;
}

/** Folds youtube.json into the flag names used everywhere else; explicit CLI flags win. */
function applyMeta(args) {
  const metaPath = str(args.meta);
  if (!metaPath) return args;
  const meta = JSON.parse(readFileSync(resolve(metaPath), 'utf8'));
  const base = dirname(resolve(metaPath));
  const rel = (p) => (typeof p === 'string' && p ? resolve(base, p) : undefined);
  const fromMeta = {
    title: meta.title,
    description: meta.description,
    'description-file': rel(meta.descriptionFile),
    hashtags: Array.isArray(meta.hashtags) ? meta.hashtags.join(',') : meta.hashtags,
    tags: Array.isArray(meta.tags) ? meta.tags.join(',') : meta.tags,
    category: meta.category !== undefined ? String(meta.category) : undefined,
    lang: meta.language,
    'made-for-kids': typeof meta.madeForKids === 'boolean' ? (meta.madeForKids ? 'yes' : 'no') : undefined,
    privacy: meta.privacy,
    'publish-at': meta.publishAt,
    thumbnail: rel(meta.thumbnail),
    chapters: rel(meta.chapters),
    notify: meta.notifySubscribers === false ? 'no' : undefined,
    'expect-channel': meta.expectChannel,
    'kids-reason': meta.madeForKidsReason,
    // A string is one file in the video's language; { "id": "captions.srt", "en": "captions.en.srt" } lists one per language.
    // { "en": { "title", "description" | "descriptionFile", "chapters" } }: YouTube shows these to viewers whose
    // YouTube language matches, while the video keeps `language` as its original.
    localizations:
      meta.localizations && typeof meta.localizations === 'object'
        ? Object.fromEntries(
            Object.entries(meta.localizations).map(([l, v]) => [l, { ...v, descriptionFile: rel(v?.descriptionFile), chapters: rel(v?.chapters) }]),
          )
        : undefined,
    captions: perLanguage(meta.captions, rel, meta.language),
    transcript: perLanguage(meta.transcript, rel, meta.language),
  };
  const merged = { ...args };
  for (const [k, v] of Object.entries(fromMeta)) if (merged[k] === undefined && v !== undefined && v !== null) merged[k] = v;
  return merged;
}

function normalizeHashtags(raw) {
  const out = [];
  // "langit biru" means one tag (#langitbiru); "#a #b" in one piece means two.
  const pieces = String(raw || '')
    .split(',')
    .flatMap((p) => ((p.match(/#/g) || []).length > 1 ? p.split(/\s+/) : [p]));
  for (const h of pieces) {
    const clean = h.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
    if (clean && !out.some((x) => x.toLowerCase() === `#${clean}`.toLowerCase())) out.push(`#${clean}`);
  }
  return out;
}

function buildDescription(args) {
  let text = str(args.description) || '';
  const descFile = str(args['description-file']);
  if (descFile) text = readFileSync(resolve(descFile), 'utf8').trim();
  const warnings = [];
  const chaptersFile = str(args.chapters);
  if (chaptersFile && existsSync(resolve(chaptersFile))) {
    const chapters = readFileSync(resolve(chaptersFile), 'utf8').trim();
    const lines = chapters.split('\n').filter(Boolean);
    // YouTube only builds chapters from description timestamps starting at 00:00, with at least 3 of them.
    if (lines.length < 3 || !lines[0].startsWith('00:00')) warnings.push('Daftar bab kurang dari 3 atau tidak mulai 00:00; YouTube tidak akan menampilkan bab.');
    if (!text.includes(lines[0])) text = `${text}${text ? '\n\n' : ''}${chapters}`;
  }
  const hashtags = normalizeHashtags(args.hashtags);
  // YouTube ignores every hashtag on a video that has too many; a handful is what actually shows.
  if (hashtags.length > 15) warnings.push(`${hashtags.length} hashtag terlalu banyak; hanya 15 pertama dipakai.`);
  const kept = hashtags.slice(0, 15).filter((h) => !text.toLowerCase().includes(h.toLowerCase()));
  if (kept.length) text = `${text}${text ? '\n\n' : ''}${kept.join(' ')}`;
  if (Buffer.byteLength(text, 'utf8') > 5000) throw new YtError('Deskripsi melebihi 5000 byte. Persingkat dulu.');
  if (/[<>]/.test(text)) {
    text = text.replace(/[<>]/g, '');
    warnings.push('Karakter < dan > dihapus dari deskripsi (ditolak YouTube).');
  }
  return { text, warnings };
}

function buildTags(raw) {
  const tags = [];
  let total = 0;
  for (const t of String(raw || '').split(',').map((s) => s.trim().replace(/[<>]/g, '')).filter(Boolean)) {
    const cost = t.length + (t.includes(' ') ? 2 : 0) + (tags.length ? 1 : 0);
    if (total + cost > 500) break; // YouTube caps tags at 500 characters in total
    tags.push(t);
    total += cost;
  }
  return tags;
}

function buildLocalizations(args, lang) {
  const raw = args.localizations;
  if (!raw || typeof raw !== 'object' || !Object.keys(raw).length) return { localizations: null, warnings: [] };
  // The API requires the original language whenever translations are sent.
  if (!lang) throw new YtError('Terjemahan judul/deskripsi butuh "language" (bahasa asli video) di youtube.json.');
  const out = {};
  const warnings = [];
  for (const [l, v] of Object.entries(raw)) {
    const code = String(l).trim();
    if (!/^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code)) throw new YtError(`Kode bahasa terjemahan tidak valid: "${l}" (contoh: "en").`);
    if (code === lang) throw new YtError(`Terjemahan "${code}" sama dengan bahasa asli video; hapus atau ganti bahasanya.`);
    const title = String(v?.title || '').replace(/[<>]/g, '').trim();
    if (!title) throw new YtError(`Judul terjemahan "${code}" kosong.`);
    if (title.length > 100) throw new YtError(`Judul terjemahan "${code}" ${title.length} karakter; maksimal 100.`);
    const built = buildDescription({ description: v.description, 'description-file': v.descriptionFile, chapters: v.chapters, hashtags: args.hashtags });
    out[code] = { title, description: built.text };
    warnings.push(...built.warnings.map((w) => `${code}: ${w}`));
  }
  return { localizations: out, warnings };
}

function buildVideoResource(args) {
  const title = (str(args.title) || '').replace(/[<>]/g, '').trim();
  if (!title) throw new YtError('--title wajib diisi.');
  if (title.length > 100) throw new YtError(`Judul ${title.length} karakter; maksimal 100.`);
  const kids = str(args['made-for-kids']);
  if (kids !== 'yes' && kids !== 'no') {
    // A legal (COPPA) declaration: the user must answer it, so there is deliberately no default.
    throw new YtError('made-for-kids wajib diisi (--made-for-kids yes|no atau "madeForKids": true|false di youtube.json), dan harus disetujui pengguna.');
  }
  const publishAt = str(args['publish-at']);
  let privacy = str(args.privacy) || 'private';
  if (!PRIVACY.has(privacy)) throw new YtError('--privacy harus private, unlisted, atau public.');
  if (publishAt) {
    if (Number.isNaN(Date.parse(publishAt)) || Date.parse(publishAt) <= Date.now()) throw new YtError('--publish-at harus waktu di masa depan (ISO 8601, mis. 2027-01-05T10:00:00+07:00).');
    privacy = 'private'; // scheduled videos stay private until publishAt
  }
  const { text: description, warnings } = buildDescription(args);
  const lang = str(args.lang);
  const { localizations, warnings: locWarnings } = buildLocalizations(args, lang);
  warnings.push(...locWarnings);
  const category = str(args.category) || '27';
  const resource = {
    snippet: {
      title,
      description,
      tags: buildTags(args.tags),
      categoryId: CATEGORIES[category.toLowerCase()] || category,
      ...(lang ? { defaultLanguage: lang, defaultAudioLanguage: lang } : {}),
    },
    status: {
      privacyStatus: privacy,
      selfDeclaredMadeForKids: kids === 'yes',
      embeddable: true,
      ...(publishAt ? { publishAt: new Date(publishAt).toISOString() } : {}),
    },
    ...(localizations ? { localizations } : {}),
  };
  return { resource, warnings };
}

async function uploadFile(store, filePath, resource, notify, { again }) {
  const st = statSync(filePath);
  const size = st.size;
  const statePath = `${filePath}.youtube.json`;
  const metaHash = createHash('sha1').update(JSON.stringify(resource)).digest('hex').slice(0, 12);
  const fileKey = `${size}:${Math.round(st.mtimeMs)}`;
  let state = {};
  try {
    if (existsSync(statePath)) state = JSON.parse(readFileSync(statePath, 'utf8'));
  } catch {
    state = {};
  }
  if (state.fileKey !== fileKey || state.metaHash !== metaHash) state = {};

  // Re-running a finished command must never publish the same video twice.
  if (state.videoId && !again) {
    return { video: { id: state.videoId, status: state.status }, alreadyUploaded: true };
  }
  if (again) state = {};

  const authed = async (url, init) => fetch(url, { ...init, headers: { authorization: `Bearer ${await accessToken(store)}`, ...(init.headers || {}) } });

  const startSession = async () => {
    // Every part sent in the body must also be named in `part`.
    const parts = ['snippet', 'status', ...(resource.localizations ? ['localizations'] : [])].join(',');
    const url = `${UPLOAD_API}/videos?uploadType=resumable&part=${parts}&notifySubscribers=${notify ? 'true' : 'false'}`;
    const res = await authed(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(size), 'x-upload-content-type': 'video/mp4' },
      body: JSON.stringify(resource),
    });
    if (!res.ok) throw apiError(res.status, await res.json().catch(() => ({})));
    const loc = res.headers.get('location');
    if (!loc) throw new YtError('YouTube tidak memberi alamat sesi upload.');
    state = { fileKey, metaHash, sessionUri: loc };
    writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  };

  // Returns { done: video } or { offset } — asks YouTube how many bytes it already stored.
  const queryOffset = async () => {
    const res = await authed(state.sessionUri, { method: 'PUT', headers: { 'content-range': `bytes */${size}`, 'content-length': '0' } });
    if (res.status === 200 || res.status === 201) return { done: await res.json() };
    if (res.status === 308) {
      const range = res.headers.get('range');
      return { offset: range ? Number(range.split('-')[1]) + 1 : 0 };
    }
    if (res.status === 404 || res.status === 410) return { expired: true };
    throw apiError(res.status, await res.json().catch(() => ({})));
  };

  if (!state.sessionUri) await startSession();
  let pos = await queryOffset();
  if (pos.expired) {
    log('Sesi upload lama kedaluwarsa, mulai ulang dari awal.');
    await startSession();
    pos = await queryOffset();
  }

  let video = pos.done || null;
  let offset = pos.offset || 0;
  let failures = 0;
  const fd = openSync(filePath, 'r');
  try {
    while (!video) {
      const len = Math.min(CHUNK_BYTES, size - offset);
      const buf = Buffer.alloc(len);
      readSync(fd, buf, 0, len, offset);
      let res;
      try {
        res = await authed(state.sessionUri, {
          method: 'PUT',
          headers: { 'content-length': String(len), 'content-type': 'video/mp4', 'content-range': `bytes ${offset}-${offset + len - 1}/${size}` },
          body: buf,
        });
      } catch (err) {
        res = { status: 0, networkError: err };
      }
      if (res.status === 200 || res.status === 201) {
        video = await res.json();
      } else if (res.status === 308) {
        const range = res.headers.get('range');
        offset = range ? Number(range.split('-')[1]) + 1 : 0;
        failures = 0;
        log(`upload ${((offset / size) * 100).toFixed(1)}% (${(offset / 1048576).toFixed(1)} / ${(size / 1048576).toFixed(1)} MB)`);
      } else if (res.status === 0 || res.status >= 500) {
        if (++failures > 6) throw new YtError('Upload terputus berkali-kali. Jalankan perintah yang sama lagi untuk melanjutkan.');
        const wait = Math.min(60, 2 ** failures);
        log(`gangguan jaringan/server, lanjut lagi dalam ${wait}s…`);
        await new Promise((r) => setTimeout(r, wait * 1000));
        const again2 = await queryOffset();
        if (again2.done) video = again2.done;
        else if (again2.expired) throw new YtError('Sesi upload kedaluwarsa. Jalankan perintah yang sama lagi untuk mulai ulang.');
        else offset = again2.offset;
      } else {
        throw apiError(res.status, await res.json().catch(() => ({})));
      }
    }
  } finally {
    closeSync(fd);
  }

  state = { fileKey, metaHash, videoId: video.id, status: video.status, uploadedAt: new Date().toISOString() };
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  return { video, alreadyUploaded: false };
}

async function setThumbnail(store, videoId, imagePath) {
  const ext = extname(imagePath).toLowerCase();
  const type = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : null;
  if (!type) throw new YtError('Thumbnail harus .png atau .jpg.');
  const bytes = readFileSync(resolve(imagePath));
  const res = await fetch(`${UPLOAD_API}/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken(store)}`, 'content-type': type, 'content-length': String(bytes.length) },
    body: bytes,
  });
  if (!res.ok) throw apiError(res.status, await res.json().catch(() => ({})));
  return true;
}

const langName = (l) => LANGUAGE_NAMES[l] || l;

function asLangMap(v) {
  if (!v) return {};
  return typeof v === 'string' ? { '': v } : v;
}

function writeKit(args, file, resource, notify, outPath) {
  const fileRows = (label, v) => {
    const entries = Object.entries(asLangMap(v));
    if (!entries.length) return [`| ${label} | — |`];
    return entries.map(([l, p]) => `| ${label}${l ? ` (${langName(l)})` : ''} | ${path(p)} |`);
  };
  const translationSteps = (locs, captions) => {
    const langs = Object.keys(locs || {});
    if (!langs.length) return [];
    const hasSubs = Object.keys(asLangMap(captions)).length > 0;
    return [
      `${hasSubs ? 6 : 5}. **Judul & deskripsi terjemahan** (menu kiri → **Subtitle** → pilih video ini), untuk tiap bahasa:`,
      ...langs.map(
        (l) =>
          `   - ${langName(l)}: di baris ${langName(l)} (bila belum ada: **Tambah bahasa** → ${langName(l)}), kolom **Judul & deskripsi** → **Tambahkan** → tempel judul dan deskripsi terjemahan di atas → **Publikasikan**.`,
      ),
    ];
  };
  const subtitleSteps = (v, videoLang) => {
    const entries = Object.entries(asLangMap(v));
    if (!entries.length) return [];
    // Subtitles are not part of the API upload (it would need full channel-management access), so they are always added here.
    return [
      '5. **Subtitle** (menu kiri YouTube Studio → **Subtitle** → pilih video ini), untuk tiap file:',
      ...entries.map(([l, p]) =>
        !l || l === videoLang
          ? `   - ${langName(l || videoLang || '')}: **Tambahkan** di baris bahasa video → **Upload file** → **Dengan pengaturan waktu** → \`${basename(p)}\`.`
          : `   - ${langName(l)}: **Tambah bahasa** → ${langName(l)} → **Tambahkan** → **Upload file** → **Dengan pengaturan waktu** → \`${basename(p)}\`.`,
      ),
    ];
  };
  const FENCE = '```';
  const block = (text) => [`${FENCE}text`, text, FENCE];
  const sn = resource.snippet;
  const st = resource.status;
  const kidsReason = str(args['kids-reason']);
  const path = (p) => (!p ? '—' : `\`${resolve(p)}\`${existsSync(resolve(p)) ? '' : ' **(file belum ada)**'}`);
  const lang = sn.defaultLanguage ? `${LANGUAGE_NAMES[sn.defaultLanguage] || sn.defaultLanguage}` : '—';
  const privacyName = { private: 'Pribadi', unlisted: 'Tidak publik', public: 'Publik' }[st.privacyStatus];
  const expected = str(args['expect-channel']);
  const lines = [
    `# Paket upload YouTube: ${sn.title}`,
    '',
    ...(expected ? [`Channel: **@${expected.replace(/^@/, '')}** (pastikan YouTube Studio sedang membuka channel ini)`, ''] : []),
    '| File | Lokasi |',
    '|---|---|',
    `| Video | ${path(file)} |`,
    `| Thumbnail | ${path(str(args.thumbnail))} |`,
    ...fileRows('Subtitle', args.captions),
    ...fileRows('Transkrip', args.transcript),
    '',
    `## Judul (${sn.title.length}/100 karakter)`,
    ...block(sn.title),
    '',
    `## Deskripsi (${Buffer.byteLength(sn.description, 'utf8')}/5000 byte, sudah berisi bab dan hashtag)`,
    ...block(sn.description),
    '',
    `## Tag (${sn.tags.length} tag, tempel ke kolom Tag)`,
    ...block(sn.tags.join(', ')),
    '',
    ...Object.entries(resource.localizations || {}).flatMap(([l, v]) => [
      `## Terjemahan ${langName(l)}: judul (${v.title.length}/100 karakter)`,
      ...block(v.title),
      '',
      `## Terjemahan ${langName(l)}: deskripsi`,
      ...block(v.description),
      '',
    ]),
    '## Pengaturan',
    '| Kolom di YouTube Studio | Isi |',
    '|---|---|',
    `| Audiens | **${st.selfDeclaredMadeForKids ? 'Ya, video ini dibuat untuk anak-anak' : 'Tidak, video ini tidak dibuat untuk anak-anak'}**${kidsReason ? ` (${kidsReason})` : ''} |`,
    `| Visibilitas | ${st.publishAt ? `Jadwalkan: ${new Date(st.publishAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB` : privacyName} |`,
    `| Kategori | ${CATEGORY_NAMES[sn.categoryId] || sn.categoryId} |`,
    `| Bahasa video | ${lang} |`,
    `| Beri tahu subscriber | ${notify ? 'Ya' : 'Tidak'} |`,
    '',
    '## Langkah di YouTube Studio',
    '1. Buka studio.youtube.com → **Buat** → **Upload video** → pilih file video di atas.',
    '2. **Detail**: tempel Judul dan Deskripsi, upload Thumbnail, lalu pilih Audiens sesuai tabel.',
    '3. **Tampilkan lainnya**: tempel Tag, isi Bahasa video dan Kategori.',
    '4. **Visibilitas**: pilih sesuai tabel → **Simpan** / **Publikasikan**.',
    ...subtitleSteps(args.captions, sn.defaultLanguage),
    ...translationSteps(resource.localizations, args.captions),
    '',
  ];
  writeFileSync(outPath, lines.join('\n'));
}

async function main() {
  const args = applyMeta(parseArgs(process.argv.slice(2)));
  const store = loadStore();

  if (args.setup) {
    const secret = str(args['client-secret']);
    if (!secret) return print({ ok: true, configured: Boolean(store.clientId), setupGuide: SETUP_GUIDE });
    const client = readClientSecret(secret);
    const changedClient = client.clientId !== store.clientId;
    const next = { ...store, ...client, ...(changedClient ? { refreshToken: undefined, accessToken: undefined, channel: undefined } : {}) };
    saveStore(next);
    return print({ ok: true, configured: true, storePath: STORE_PATH, nextStep: 'node youtube.mjs --login' });
  }

  if (args.login) {
    const channel = await login(store);
    return print({ ok: true, connected: true, channel });
  }

  if (args.logout) {
    if (store.refreshToken) await postForm('https://oauth2.googleapis.com/revoke', { token: store.refreshToken }).catch(() => null);
    const { clientId, clientSecret } = store;
    saveStore({ clientId, clientSecret });
    return print({ ok: true, connected: false, note: 'Akses YouTube dicabut. Client OAuth tetap tersimpan; --login untuk menyambung lagi.' });
  }

  if (args.check) {
    const id = str(args.check);
    const json = await api(store, '/videos', { query: { part: 'status,processingDetails', id } });
    const v = json.items?.[0];
    if (!v) throw new YtError('Video tidak ditemukan di channel ini.');
    return print({
      ok: true,
      videoId: id,
      url: `https://youtu.be/${id}`,
      uploadStatus: v.status?.uploadStatus,
      privacyStatus: v.status?.privacyStatus,
      ...(v.status?.publishAt ? { publishAt: v.status.publishAt } : {}),
      ...(v.status?.rejectionReason ? { rejectionReason: v.status.rejectionReason } : {}),
      ...(v.status?.failureReason ? { failureReason: v.status.failureReason } : {}),
      processingStatus: v.processingDetails?.processingStatus || null,
    });
  }

  if (args['set-thumbnail']) {
    const id = str(args['set-thumbnail']);
    const img = str(args.thumbnail);
    if (!id || !img) throw new YtError('Pakai: --set-thumbnail VIDEO_ID --thumbnail file.png');
    await setThumbnail(store, id, img);
    return print({ ok: true, videoId: id, thumbnail: resolve(img) });
  }

  if (args.upload) {
    const file = resolve(str(args.upload) || '');
    if (!existsSync(file)) throw new YtError(`File video tidak ditemukan: ${file}`);
    const { resource, warnings } = buildVideoResource(args);
    const notify = str(args.notify) !== 'no';
    const expected = str(args['expect-channel']);
    if (args.kit) {
      const metaDir = str(args.meta) ? dirname(resolve(str(args.meta))) : dirname(file);
      const outPath = resolve(typeof args.kit === 'string' ? args.kit : join(metaDir, 'UPLOAD.md'));
      writeKit(args, file, resource, notify, outPath);
      return print({ ok: true, kit: outPath, title: resource.snippet.title, ...(warnings.length ? { warnings } : {}) });
    }
    if (args['dry-run']) {
      let channel = store.channel || null;
      if (store.refreshToken) channel = await fetchChannel(store).catch(() => channel);
      const mismatch = channelMismatch(channel, expected);
      if (mismatch) warnings.push(mismatch);
      return print({
        ok: true,
        dryRun: true,
        note: 'Belum di-upload. Tunjukkan ini ke pengguna dan tunggu persetujuannya.',
        file,
        sizeMB: Number((statSync(file).size / 1048576).toFixed(1)),
        channel: channel ? channel.title : 'belum login',
        ...(channel?.handle ? { channelHandle: channel.handle } : {}),
        ...(mismatch ? { channelMismatch: true } : {}),
        title: resource.snippet.title,
        description: resource.snippet.description,
        tags: resource.snippet.tags,
        categoryId: resource.snippet.categoryId,
        language: resource.snippet.defaultLanguage || null,
        privacy: resource.status.privacyStatus,
        ...(resource.status.publishAt ? { publishAt: resource.status.publishAt } : {}),
        madeForKids: resource.status.selfDeclaredMadeForKids,
        ...(resource.localizations ? { translations: resource.localizations } : {}),
        notifySubscribers: notify,
        thumbnail: str(args.thumbnail) ? resolve(str(args.thumbnail)) : null,
        ...(warnings.length ? { warnings } : {}),
      });
    }
    if (!store.channel || expected) store.channel = await fetchChannel(store);
    const mismatch = channelMismatch(store.channel, expected);
    if (mismatch) throw new YtError(mismatch);
    log(`Upload ke channel "${store.channel.title}" sebagai ${resource.status.privacyStatus}…`);
    const { video, alreadyUploaded } = await uploadFile(store, file, resource, notify, { again: Boolean(args.again) });

    let thumbnail = null;
    const thumb = str(args.thumbnail);
    if (thumb && !alreadyUploaded) {
      try {
        await setThumbnail(store, video.id, thumb);
        thumbnail = 'set';
      } catch (err) {
        // Custom thumbnails can be refused (e.g. channel not yet allowed to use them); the upload itself succeeded.
        thumbnail = `gagal: ${err.message}`;
      }
    }

    const requested = resource.status.privacyStatus;
    const actual = video.status?.privacyStatus || requested;
    return print({
      ok: true,
      ...(alreadyUploaded ? { alreadyUploaded: true, note: 'File & metadata ini sudah pernah di-upload; tidak di-upload ulang. Tambah --again untuk upload sebagai video baru.' } : {}),
      videoId: video.id,
      url: `https://youtu.be/${video.id}`,
      studioUrl: `https://studio.youtube.com/video/${video.id}/edit`,
      channel: store.channel.title,
      privacyRequested: requested,
      privacyStatus: actual,
      ...(requested !== 'private' && actual === 'private'
        ? {
            lockedPrivate: true,
            note: 'YouTube mengunci video dari project API yang belum diaudit menjadi Private. Ubah visibilitas di YouTube Studio, atau ajukan audit YouTube API Services agar bisa langsung publik.',
          }
        : {}),
      ...(resource.status.publishAt ? { publishAt: resource.status.publishAt } : {}),
      ...(thumbnail ? { thumbnail } : {}),
      ...(warnings.length ? { warnings } : {}),
    });
  }

  // Default / --status
  if (!store.clientId) return print({ ok: true, configured: false, connected: false, setupGuide: SETUP_GUIDE });
  if (!store.refreshToken) return print({ ok: true, configured: true, connected: false, nextStep: 'node youtube.mjs --login' });
  try {
    store.channel = await fetchChannel(store);
    saveStore(store);
    return print({ ok: true, configured: true, connected: true, channel: store.channel });
  } catch (err) {
    return print({ ok: true, configured: true, connected: false, error: err.message, ...(err.needsLogin ? { nextStep: 'node youtube.mjs --login' } : {}) });
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err.message, ...(err.setupGuide ? { setupGuide: err.setupGuide } : {}), ...(err.reason ? { reason: err.reason } : {}) }, null, 2));
  process.exit(1);
});
