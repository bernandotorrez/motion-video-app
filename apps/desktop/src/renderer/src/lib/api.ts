import {
  AppError,
  type ChannelInput,
  type ChannelName,
  type ChannelOutput,
} from '@gerak/ipc-contract';

/** Memanggil channel IPC dengan tipe input/output ter-infer. Melempar `AppError` bila gagal. */
export async function invoke<C extends ChannelName>(
  channel: C,
  input: ChannelInput<C>,
): Promise<ChannelOutput<C>> {
  const result = await window.gerak.invoke(channel, input);
  if (result.ok) return result.data;
  throw AppError.from(result.error);
}
