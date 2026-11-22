import {
  AppError,
  channels,
  fail,
  formatIssues,
  ok,
  type ChannelDef,
  type ChannelName,
  type ChannelOutput,
  type HandlerInput,
  type IpcResult,
} from '@gerak/ipc-contract';

export type Handler<C extends ChannelName> = (
  input: HandlerInput<C>,
) => Promise<ChannelOutput<C>> | ChannelOutput<C>;

export interface ExecuteOptions {
  /** Sertakan pesan error asli di `detail` (hanya untuk dev; jangan di build produksi). */
  exposeDetail: boolean;
  onUnexpectedError?: (error: unknown) => void;
}

function toAppError(error: unknown, opts: ExecuteOptions): AppError {
  if (error instanceof AppError) return error;
  opts.onUnexpectedError?.(error);
  const detail = opts.exposeDetail && error instanceof Error ? error.message : undefined;
  return new AppError('UNKNOWN', 'error.unknown', false, detail);
}

/**
 * Inti router IPC tanpa dependensi Electron (mudah dites): validasi input → handler →
 * validasi output → bungkus hasil. Tidak pernah melempar error.
 */
export async function executeChannel<C extends ChannelName>(
  channel: C,
  handler: Handler<C>,
  raw: unknown,
  opts: ExecuteOptions,
): Promise<IpcResult<ChannelOutput<C>>> {
  const def: ChannelDef = channels[channel];

  const input = def.input.safeParse(raw);
  if (!input.success) {
    return fail(
      new AppError('VALIDATION', 'error.ipc.validation', false, formatIssues(input.error)).toData(),
    );
  }

  try {
    const output = def.output.safeParse(await handler(input.data as HandlerInput<C>));
    if (!output.success) {
      // Handler menghasilkan data yang melanggar kontraknya sendiri: bug di main, bukan salah pengguna.
      opts.onUnexpectedError?.(output.error);
      return fail(new AppError('UNKNOWN', 'error.unknown', false).toData());
    }
    return ok(output.data as ChannelOutput<C>);
  } catch (error) {
    return fail(toAppError(error, opts).toData());
  }
}
