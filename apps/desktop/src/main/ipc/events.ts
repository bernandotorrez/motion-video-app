import { type WebContents } from 'electron';
import { appWindows } from '../windows/appWindows';
import { EVENT_CHANNEL_PREFIX, events, type EventName, type EventPayload } from '@gerak/ipc-contract';

/** Kirim event main → renderer. Payload divalidasi dulu agar renderer tidak menerima bentuk liar. */
export function emitEvent<E extends EventName>(
  target: WebContents,
  event: E,
  payload: EventPayload<E>,
): void {
  const parsed: unknown = events[event].parse(payload);
  if (!target.isDestroyed()) target.send(`${EVENT_CHANNEL_PREFIX}${event}`, parsed);
}

export function broadcastEvent<E extends EventName>(event: E, payload: EventPayload<E>): void {
  for (const win of appWindows()) emitEvent(win.webContents, event, payload);
}
