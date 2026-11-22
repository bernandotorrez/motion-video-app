import type { SecretRefData } from '@gerak/ipc-contract';

export type SecretTester = (key: string, ref: SecretRefData) => Promise<{ ok: boolean; reason?: string }>;

const testers = new Map<string, SecretTester>();

/** Adapter penyedia (T-040, T-051, TTS) mendaftarkan uji key-nya di sini; `prefix` = penyedia atau `profile`. */
export function registerSecretTester(prefix: string, tester: SecretTester): void {
  testers.set(prefix, tester);
}

export function findSecretTester(ref: SecretRefData): SecretTester | undefined {
  return testers.get(ref.startsWith('profile:') ? 'profile' : ref);
}
