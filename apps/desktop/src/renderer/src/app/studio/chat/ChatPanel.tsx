import { AlertDialog, Button, ChangeChip, PromptBox, toastQueue } from '@gerak/ui';
import { AppError, ChatEditResult, ChatReplyDelta } from '@gerak/ipc-contract';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../../lib/api';
import { getJobStore } from '../../../lib/useJob';
import type { PlayerController } from '../../../studio/player';
import type { ProjectStore } from '../projectStore';
import { applyChatPatch, parseEditResult, suggestionsFor, toTurns, undoChatChange, type ChatMessage } from './chatLogic';

export interface ChatSelection {
  sceneId: string;
  elementId: string;
}

export interface ChatPanelProps {
  doc: ProjectDocumentData;
  projectId: string;
  controller: PlayerController;
  selection: ChatSelection | undefined;
  session: ProjectStore;
  /** "Lihat": lompat ke adegan/elemen yang diubah. */
  onReveal: (target: { sceneId: string; elementId?: string }) => void;
}

interface Pending {
  jobId: string | undefined;
  text: string;
}

/** Menunggu job selesai sambil meneruskan teks balasan yang tumbuh. Event yang datang sebelum berlangganan tetap terbaca (job store). */
function watchJob(jobId: string, onReply?: (text: string) => void) {
  const store = getJobStore();
  return new Promise<NonNullable<ReturnType<typeof store.get>>>((resolve) => {
    let last = '';
    const check = () => {
      const s = store.get(jobId);
      if (!s) return;
      if (onReply) {
        for (const d of s.deltas) {
          const parsed = ChatReplyDelta.safeParse(d);
          if (parsed.success && parsed.data.text !== last) {
            last = parsed.data.text;
            onReply(last);
          }
        }
      }
      if (s.status !== 'running') {
        off();
        resolve(s);
      }
    };
    const off = store.subscribe(check);
    check();
  });
}

let counter = 0;
const nextId = () => `m${(counter += 1)}`;

/**
 * Chat edit (docs/06 §4.5, T-072): permintaan bahasa sehari-hari → balasan + patch tervalidasi dari Stage EDIT. Patch
 * diterapkan di renderer sebagai SATU langkah undo; ChangeChip membatalkan tepat perubahan itu atau melompat ke sasarannya.
 * Permintaan yang terlalu besar (`needsRegenerate`) meminta konfirmasi sebelum adegan dibuat ulang.
 */
export function ChatPanel({ doc, projectId, controller, selection, session, onReveal }: ChatPanelProps) {
  const { t, i18n } = useTranslation();
  const sceneIndex = useSyncExternalStore(controller.subscribe, () => controller.sceneIndex, () => 0);
  const scene = doc.scenes[sceneIndex];
  const element = scene && selection?.sceneId === scene.id ? scene.elements.find((e) => e.id === selection.elementId) : undefined;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  // "Minta AI memperbaiki" dari inspector elemen code mengisi kotak pesan (pengguna tetap yang menekan Kirim).
  useEffect(() => {
    const onPrefill = (e: Event) => {
      const text = (e as CustomEvent<unknown>).detail;
      if (typeof text === 'string') setInput(text.slice(0, 2000));
    };
    window.addEventListener('gerak:chat-prefill', onPrefill);
    return () => window.removeEventListener('gerak:chat-prefill', onPrefill);
  }, []);
  const [pending, setPending] = useState<Pending | undefined>();
  const [working, setWorking] = useState(false);
  const [askRegen, setAskRegen] = useState<string | undefined>();
  const messagesRef = useRef<ChatMessage[]>([]);
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    messagesRef.current = messages;
    // Pesan terbaru (dan ChangeChip-nya) harus terlihat tanpa menggulir manual.
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages]);

  const add = (m: ChatMessage) => setMessages((list) => [...list, m]);
  const patchMessage = (id: string, change: Partial<ChatMessage>) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)));
  const busy = pending !== undefined || working;

  async function send(raw: string) {
    const text = raw.trim();
    if (text === '' || busy) return;
    const history = toTurns(messagesRef.current).slice(-10);
    add({ id: nextId(), role: 'user', text });
    setInput('');
    setPending({ jobId: undefined, text: '' });
    try {
      await session.flush();
      const { jobId } = await invoke('ai:chatEdit', {
        projectId,
        message: text,
        history,
        uiLanguage: i18n.language.slice(0, 2),
        quality: 'balanced',
        ...(scene ? { focus: { sceneId: scene.id, ...(element ? { elementId: element.id } : {}) } } : {}),
      });
      setPending({ jobId, text: '' });
      const job = await watchJob(jobId, (reply) => setPending((p) => (p ? { ...p, text: reply } : p)));
      if (job.status === 'error') {
        add({ id: nextId(), role: 'assistant', text: '', errorKey: job.error?.code === 'CANCELLED' ? 'studio.chat.errors.cancelled' : (job.error?.userMessage ?? 'studio.chat.errors.generic') });
        return;
      }
      const result = parseEditResult(job.result, ChatEditResult);
      if (!result) {
        add({ id: nextId(), role: 'assistant', text: '', errorKey: 'studio.chat.errors.generic' });
        return;
      }
      const id = nextId();
      if (result.needsRegenerate) {
        add({ id, role: 'assistant', text: result.reply, regenerate: result.needsRegenerate });
        setAskRegen(id);
        return;
      }
      if (result.patch.length === 0) {
        add({ id, role: 'assistant', text: result.reply });
        return;
      }
      const current = session.store.getState().doc;
      const outcome = current ? applyChatPatch(current, result.patch as Parameters<typeof applyChatPatch>[1]) : undefined;
      if (!outcome?.ok) {
        add({ id, role: 'assistant', text: result.reply, errorKey: 'studio.chat.errors.apply' });
        return;
      }
      session.applyDoc(t('studio.chat.changeLabel', { text: text.slice(0, 40) }), outcome.doc);
      add({ id, role: 'assistant', text: result.reply, change: outcome.change });
    } catch (e) {
      add({ id: nextId(), role: 'assistant', text: '', errorKey: e instanceof AppError ? e.userMessage : 'studio.chat.errors.generic' });
    } finally {
      setPending(undefined);
    }
  }

  function undo(message: ChatMessage) {
    const change = message.change;
    const current = session.store.getState().doc;
    if (!change || change.undone || !current) return;
    const outcome = undoChatChange(current, change);
    if (!outcome.ok) {
      toastQueue.add({ kind: 'error', title: t('studio.chat.errors.undo') });
      return;
    }
    session.applyDoc(t('studio.chat.undoLabel', { name: change.targetName }), outcome.doc);
    patchMessage(message.id, { change: { ...change, undone: true } });
  }

  async function regenerate(messageId: string) {
    const message = messagesRef.current.find((m) => m.id === messageId);
    const ids = (message?.regenerate?.sceneIds ?? []).flatMap((sid) => doc.scenes.find((s) => s.id === sid)?.storyboardId ?? []);
    if (!message?.regenerate) return;
    patchMessage(messageId, { regenerate: { ...message.regenerate, resolved: 'confirmed' } });
    if (ids.length === 0) {
      add({ id: nextId(), role: 'assistant', text: '', errorKey: 'studio.chat.errors.generic' });
      return;
    }
    setWorking(true);
    session.setLocked(true);
    try {
      await session.flush();
      const { jobId } = await invoke('ai:generateScenes', { projectId, storyboardIds: ids, quality: 'balanced' });
      const job = await watchJob(jobId);
      if (job.status === 'error') {
        add({ id: nextId(), role: 'assistant', text: '', errorKey: job.error?.userMessage ?? 'studio.chat.errors.generic' });
      } else {
        session.setLocked(false);
        session.load(await invoke('project:open', { id: projectId }));
        add({ id: nextId(), role: 'assistant', text: t('studio.chat.regenDone') });
      }
    } catch (e) {
      add({ id: nextId(), role: 'assistant', text: '', errorKey: e instanceof AppError ? e.userMessage : 'studio.chat.errors.generic' });
    } finally {
      session.setLocked(false);
      setWorking(false);
    }
  }

  const stop = () => {
    if (pending?.jobId) void invoke('ai:cancel', { jobId: pending.jobId });
  };
  const onSubmit = () => void send(input);
  const onDismissRegen = () => {
    if (!askRegen) return;
    const message = messagesRef.current.find((m) => m.id === askRegen);
    if (message?.regenerate && message.regenerate.resolved === undefined) patchMessage(askRegen, { regenerate: { ...message.regenerate, resolved: 'dismissed' } });
    setAskRegen(undefined);
  };
  const onConfirmRegen = () => {
    const id = askRegen;
    setAskRegen(undefined);
    if (id) void regenerate(id);
  };

  const context = scene ? (element ? t('studio.chat.editingElement', { scene: sceneIndex + 1, name: element.name }) : t('studio.chat.editingScene', { scene: sceneIndex + 1, name: scene.name })) : t('studio.chat.noContext');
  const suggestions = suggestionsFor(element !== undefined).map((key) => ({ key, label: t(`studio.chat.suggestions.${key}`), text: t(`studio.chat.suggestionTexts.${key}`) }));
  const regenMessage = askRegen ? messages.find((m) => m.id === askRegen) : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="shrink-0 text-caption font-semibold text-ui-ink-2">{context}</p>
      <div ref={logRef} role="log" aria-label={t('studio.chat.log')} aria-live="polite" className="flex min-h-40 flex-1 flex-col gap-3 overflow-y-auto">
        {messages.length === 0 ? <p className="text-body text-ui-ink-2">{t('studio.chat.empty')}</p> : null}
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <span className="text-caption font-bold text-ui-ink-2">{m.role === 'user' ? t('studio.chat.you') : t('studio.chat.assistant')}</span>
            {m.errorKey ? (
              <p role="alert" className="max-w-full rounded-md border-2 border-ui-danger px-3 py-2 text-body text-ui-ink">
                {t(m.errorKey, { defaultValue: t('studio.chat.errors.generic') })}
              </p>
            ) : (
              <p className={`max-w-full whitespace-pre-wrap rounded-md px-3 py-2 text-body ${m.role === 'user' ? 'bg-ui-overlay text-ui-ink' : 'border-2 border-ui-line text-ui-ink'}`}>{m.text}</p>
            )}
            {m.change ? (
              <ChangeChip
                label={m.change.targetName ? t('studio.chat.applied', { count: m.change.count, name: m.change.targetName }) : t('studio.chat.appliedNoName', { count: m.change.count })}
                undoLabel={t('studio.chat.undo')}
                viewLabel={t('studio.chat.view')}
                undoneLabel={t('studio.chat.undone')}
                undone={m.change.undone}
                onUndo={() => undo(m)}
                {...(m.change.target ? { onView: () => onReveal(m.change!.target!) } : {})}
              />
            ) : null}
            {m.regenerate ? <p className="text-caption text-ui-ink-2">{m.regenerate.resolved === 'confirmed' ? t('studio.chat.regenConfirmed') : m.regenerate.resolved === 'dismissed' ? t('studio.chat.regenDismissed') : t('studio.chat.regenWaiting')}</p> : null}
          </div>
        ))}
      </div>
      {pending ? (
        // Teks yang sedang mengalir sengaja di luar live region: pembaca layar hanya mendengar pesan final.
        <div aria-live="off" aria-busy="true" className="flex shrink-0 flex-col gap-1">
          <span className="text-caption font-bold text-ui-ink-2">{t('studio.chat.assistant')}</span>
          <p className="whitespace-pre-wrap rounded-md border-2 border-dashed border-ui-line-strong px-3 py-2 text-body text-ui-ink">{pending.text || t('studio.chat.thinking')}</p>
        </div>
      ) : null}
      {working ? <p role="status" className="shrink-0 text-body font-semibold text-ui-ink">{t('studio.chat.regenerating')}</p> : null}
      <div role="group" aria-label={t('studio.chat.suggestionsLabel')} className="flex shrink-0 flex-wrap gap-2">
        {suggestions.map((s) => (
          <Button key={s.key} variant="tertiary" size="sm" isDisabled={busy} onPress={() => void send(s.text)}>
            {s.label}
          </Button>
        ))}
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        <PromptBox label={t('studio.chat.inputLabel')} value={input} onChange={setInput} onSubmit={onSubmit} placeholder={t('studio.chat.placeholder')} maxLength={2000} isSubmitting={busy} minRows={1} maxRows={4} />
        <div className="flex justify-end gap-2">
          {pending ? (
            <Button variant="danger" size="sm" onPress={stop}>
              {t('studio.chat.stop')}
            </Button>
          ) : null}
          <Button size="sm" isDisabled={busy || input.trim() === ''} onPress={onSubmit}>
            {t('studio.chat.send')}
          </Button>
        </div>
      </div>
      <AlertDialog
        isOpen={askRegen !== undefined}
        onOpenChange={(open) => !open && onDismissRegen()}
        title={t('studio.chat.regenTitle')}
        confirmLabel={t('studio.chat.regenConfirm')}
        cancelLabel={t('studio.chat.regenCancel')}
        onConfirm={onConfirmRegen}
      >
        <p>{regenMessage?.regenerate?.reason}</p>
        <p className="mt-2">{t('studio.chat.regenBody')}</p>
      </AlertDialog>
    </div>
  );
}
