/**
 * Tautan eksternal yang dibuka di browser sistem (`<a target="_blank">`: proses main menolak semua selain https lewat
 * `setWindowOpenHandler`). Semua URL ada di satu tempat agar mudah diaudit; URL pembayaran TIDAK boleh ditaruh di sini
 * (hanya dari `COMMERCE`, CLAUDE.md).
 */
export const EXTERNAL_LINKS = {
  anthropicKeys: 'https://console.anthropic.com/settings/keys',
  googleKeys: 'https://aistudio.google.com/apikey',
} as const;
