import { Button, Dialog, Select, Slider, Switch } from '@gerak/ui';
import type { ChannelOutput } from '@gerak/ipc-contract';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import type { Draft } from 'immer';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../../lib/api';
import { playBase64Sample } from '../../settings/VoiceSection';
import type { TrackMixState } from '../../../studio/audio/AudioEngine';

interface AudioTrackRowsProps {
  projectId: string;
  doc: ProjectDocumentData;
  currentFrame: number;
  mix: TrackMixState;
  onMixChange: (patch: Partial<TrackMixState>) => void;
  onEdit: (label: string, recipe: (draft: Draft<ProjectDocumentData>) => void, gesture?: string) => void;
  onSyncExternalDoc?: (next: ProjectDocumentData) => void;
}

const WAVE_BARS = [4, 9, 13, 7, 11, 14, 6, 10, 12, 8, 5, 11, 13, 6, 9];

function WaveformPreview({ seed }: { seed: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 60 18" className="h-4 w-16 shrink-0 text-ui-accent">
      {WAVE_BARS.map((h, i) => {
        const barH = Math.max(3, ((h + seed * (i + 1)) % 13) + 3);
        const y = Math.round((18 - barH) / 2);
        return <rect key={i} x={i * 4} y={y} width={2.5} height={barH} rx={1} fill="currentColor" opacity={0.85} />;
      })}
    </svg>
  );
}

/**
 * Jalur trek audio (Voiceover, Musik, SFX) dan kontrol takarir ringkas di Timeline (T-102, T-103, T-105).
 */
export function AudioTrackRows({ projectId, doc, currentFrame, mix, onMixChange, onEdit, onSyncExternalDoc }: AudioTrackRowsProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'id';
  const [libraryOpen, setLibraryOpen] = useState<'music' | 'sfx' | undefined>();
  const [library, setLibrary] = useState<ChannelOutput<'audio:listLibrary'> | undefined>();
  const [announcement, setAnnouncement] = useState('');
  const [selectedSfxId, setSelectedSfxId] = useState<string | undefined>();

  useEffect(() => {
    if (!libraryOpen || library) return;
    void invoke('audio:listLibrary', undefined).then(setLibrary, () => undefined);
  }, [libraryOpen, library]);

  const toggleMute = (track: 'vo' | 'music' | 'sfx') => {
    if (track === 'vo') onMixChange({ voMuted: !mix.voMuted });
    else if (track === 'music') onMixChange({ musicMuted: !mix.musicMuted });
    else onMixChange({ sfxMuted: !mix.sfxMuted });
  };

  const toggleSolo = (track: 'vo' | 'music' | 'sfx') => {
    onMixChange({ solo: mix.solo === track ? undefined : track });
  };

  async function previewBuiltin(kind: 'music' | 'sfx', id: string) {
    try {
      const res = await invoke('audio:previewBuiltin', { kind, id });
      playBase64Sample(res.base64Wav, res.mime);
    } catch {
      // abaikan
    }
  }

  async function chooseMusic(trackId: string) {
    try {
      const res = await invoke('audio:attachMusic', { projectId, trackId, volume: doc.audio.music?.volume ?? 0.25 });
      onSyncExternalDoc?.(res.doc);
      setLibraryOpen(undefined);
    } catch {
      // abaikan
    }
  }

  async function chooseSfx(sfxId: string) {
    try {
      const res = await invoke('audio:addSfx', { projectId, sfxId, atFrame: currentFrame, volume: 0.8 });
      onSyncExternalDoc?.(res.doc);
      setLibraryOpen(undefined);
    } catch {
      // abaikan
    }
  }

  const nudgeSfx = (sfxId: string, delta: number) => {
    onEdit(t('studio.audio.actions.moveSfx'), (d) => {
      const item = d.audio.sfx.find((x) => x.id === sfxId);
      if (item) {
        item.atFrame = Math.max(0, item.atFrame + delta);
        setAnnouncement(t('studio.audio.sfxItem', { frame: item.atFrame }));
      }
    }, `sfx-move-${sfxId}`);
  };

  const onSfxKey = (e: KeyboardEvent<HTMLButtonElement>, sfxId: string) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      nudgeSfx(sfxId, e.key === 'ArrowLeft' ? -step : step);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onEdit(t('studio.audio.actions.removeSfx'), (d) => {
        d.audio.sfx = d.audio.sfx.filter((x) => x.id !== sfxId);
      });
    }
  };

  const captionPresetOptions = [
    { id: 'clean', label: t('studio.audio.presetClean') },
    { id: 'bold-pop', label: t('studio.audio.presetBoldPop') },
    { id: 'karaoke', label: t('studio.audio.presetKaraoke') },
    { id: 'boxed', label: t('studio.audio.presetBoxed') },
    { id: 'kids', label: t('studio.audio.presetKids') },
  ];
  const onCaptionPresetChange = (k: string | null) => {
    if (k === 'clean' || k === 'bold-pop' || k === 'karaoke' || k === 'boxed' || k === 'kids') {
      onEdit(t('studio.audio.actions.captions'), (d) => {
        d.captions.style.preset = k;
      });
    }
  };
  const onMuteVo = () => toggleMute('vo');
  const onSoloVo = () => toggleSolo('vo');
  const onMuteMusic = () => toggleMute('music');
  const onSoloMusic = () => toggleSolo('music');
  const onOpenMusicLibrary = () => setLibraryOpen('music');
  const onDetectBeats = async () => {
    try {
      const res = await invoke('audio:detectBeats', { projectId, snapCuts: true });
      onSyncExternalDoc?.(res.doc);
      setAnnouncement(t('studio.audio.beatsSynced', { bpm: res.bpm, count: res.beats.length }));
    } catch {
      // abaikan
    }
  };
  const onMusicVolumeChange = (v: number) =>
    onEdit(
      t('studio.audio.actions.musicVolume'),
      (d) => {
        if (d.audio.music) d.audio.music.volume = v / 100;
      },
      'music-vol',
    );
  const onMuteSfx = () => toggleMute('sfx');
  const onSoloSfx = () => toggleSolo('sfx');
  const onOpenSfxLibrary = () => setLibraryOpen('sfx');
  const handlePreviewMusic = (id: string) => () => void previewBuiltin('music', id);
  const handlePreviewSfx = (id: string) => () => void previewBuiltin('sfx', id);

  return (
    <section aria-label={t('studio.audio.tracksHeading')} className="flex flex-col gap-1.5 border-t-2 border-ui-line bg-ui-surface px-3 py-2 text-caption">
      {/* Kontrol Takarir cepat */}
      <div className="flex flex-wrap items-center gap-3 pb-1">
        <Switch
          isSelected={doc.captions.enabled}
          onChange={(enabled) =>
            onEdit(t('studio.audio.actions.captions'), (d) => {
              d.captions.enabled = enabled;
            })
          }
        >
          {t('studio.audio.captionEnabled')}
        </Switch>
        {doc.captions.enabled ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              label={t('studio.audio.captionPreset')}
              placeholder={t('studio.audio.captionPresetPlaceholder')}
              options={captionPresetOptions}
              selectedKey={doc.captions.style.preset}
              onSelectionChange={onCaptionPresetChange}
            />
          </div>
        ) : null}
      </div>

      {/* Jalur Voiceover */}
      <div className="flex flex-wrap items-center gap-2 rounded-sm border border-ui-line bg-ui-raised px-2 py-1">
        <span className="w-24 shrink-0 font-semibold text-ui-ink">{t('studio.audio.voTrack')}</span>
        <Button size="sm" variant={mix.voMuted ? 'danger' : 'ghost'} onPress={onMuteVo}>
          {mix.voMuted ? t('studio.audio.unmute') : t('studio.audio.mute')}
        </Button>
        <Button size="sm" variant={mix.solo === 'vo' ? 'primary' : 'ghost'} onPress={onSoloVo}>
          {mix.solo === 'vo' ? t('studio.audio.unsolo') : t('studio.audio.solo')}
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
          {doc.audio.voiceover.length === 0 ? (
            <span className="text-ui-ink-2">{t('studio.audio.noVo')}</span>
          ) : (
            doc.audio.voiceover.map((vo, i) => (
              <span key={`${vo.sceneId}-${i}`} className="inline-flex items-center gap-1 rounded-sm border border-ui-line bg-ui-surface px-1.5 py-0.5 text-ui-ink">
                <WaveformPreview seed={i + 1} />
                <span className="tabular-nums">{t('studio.audio.framesShort', { frames: vo.durationInFrames })}</span>
              </span>
            ))
          )}
        </div>
      </div>

      {/* Jalur Musik */}
      <div className="flex flex-wrap items-center gap-2 rounded-sm border border-ui-line bg-ui-raised px-2 py-1">
        <span className="w-24 shrink-0 font-semibold text-ui-ink">{t('studio.audio.musicTrack')}</span>
        <Button size="sm" variant={mix.musicMuted ? 'danger' : 'ghost'} onPress={onMuteMusic}>
          {mix.musicMuted ? t('studio.audio.unmute') : t('studio.audio.mute')}
        </Button>
        <Button size="sm" variant={mix.solo === 'music' ? 'primary' : 'ghost'} onPress={onSoloMusic}>
          {mix.solo === 'music' ? t('studio.audio.unsolo') : t('studio.audio.solo')}
        </Button>
        <Button size="sm" variant="secondary" onPress={onOpenMusicLibrary}>
          {t('studio.audio.chooseMusic')}
        </Button>
        {doc.audio.music ? (
          <>
            <div className="w-32">
              <Slider
                label={t('studio.audio.musicVolume')}
                minValue={0}
                maxValue={100}
                step={5}
                value={Math.round(doc.audio.music.volume * 100)}
                onChange={onMusicVolumeChange}
              />
            </div>
            <Switch
              isSelected={doc.audio.music.ducking}
              onChange={(ducking) =>
                onEdit(t('studio.audio.actions.ducking'), (d) => {
                  if (d.audio.music) d.audio.music.ducking = ducking;
                })
              }
            >
              {t('studio.audio.ducking')}
            </Switch>
            <Button size="sm" variant="secondary" onPress={() => void onDetectBeats()}>
              {t('studio.audio.detectBeats')}
            </Button>
          </>
        ) : (
          <span className="text-ui-ink-2">{t('studio.audio.noMusic')}</span>
        )}
      </div>

      {/* Jalur SFX */}
      <div className="flex flex-wrap items-center gap-2 rounded-sm border border-ui-line bg-ui-raised px-2 py-1">
        <span className="w-24 shrink-0 font-semibold text-ui-ink">{t('studio.audio.sfxTrack')}</span>
        <Button size="sm" variant={mix.sfxMuted ? 'danger' : 'ghost'} onPress={onMuteSfx}>
          {mix.sfxMuted ? t('studio.audio.unmute') : t('studio.audio.mute')}
        </Button>
        <Button size="sm" variant={mix.solo === 'sfx' ? 'primary' : 'ghost'} onPress={onSoloSfx}>
          {mix.solo === 'sfx' ? t('studio.audio.unsolo') : t('studio.audio.solo')}
        </Button>
        <Button size="sm" variant="secondary" onPress={onOpenSfxLibrary}>
          {t('studio.audio.addSfx')}
        </Button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {doc.audio.sfx.map((s) => (
            <button
              key={s.id}
              type="button"
              title={t('studio.audio.sfxMoveHint')}
              onClick={() => setSelectedSfxId(s.id)}
              onKeyDown={(e) => onSfxKey(e, s.id)}
              className={`rounded-sm border px-2 py-0.5 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ui-focus ${selectedSfxId === s.id ? 'border-ui-accent bg-ui-accent text-ui-on-accent' : 'border-ui-line bg-ui-surface text-ui-ink'}`}
            >
              {t('studio.audio.sfxItem', { frame: s.atFrame })}
            </button>
          ))}
        </div>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      <Dialog
        isOpen={libraryOpen !== undefined}
        onOpenChange={(open) => !open && setLibraryOpen(undefined)}
        title={libraryOpen === 'music' ? t('studio.audio.chooseMusic') : t('studio.audio.addSfx')}
      >
        {(close) => (
          <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
            <p className="text-caption text-ui-ink-2">{t('studio.audio.libraryNote')}</p>
            <ul className="flex flex-col gap-2">
              {libraryOpen === 'music'
                ? (library?.music ?? []).map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2 rounded-md border border-ui-line bg-ui-raised p-2">
                      <div>
                        <p className="text-label font-semibold text-ui-ink">{m.title[lang]}</p>
                        <p className="text-caption text-ui-ink-2">{m.mood}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onPress={handlePreviewMusic(m.id)}>
                          {t('studio.audio.preview')}
                        </Button>
                        <Button size="sm" variant="primary" onPress={() => void chooseMusic(m.id).then(close)}>
                          {t('studio.audio.attach')}
                        </Button>
                      </div>
                    </li>
                  ))
                : (library?.sfx ?? []).map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 rounded-md border border-ui-line bg-ui-raised p-2">
                      <div>
                        <p className="text-label font-semibold text-ui-ink">{s.title[lang]}</p>
                        <p className="text-caption text-ui-ink-2">{s.category}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onPress={handlePreviewSfx(s.id)}>
                          {t('studio.audio.preview')}
                        </Button>
                        <Button size="sm" variant="primary" onPress={() => void chooseSfx(s.id).then(close)}>
                          {t('studio.audio.attach')}
                        </Button>
                      </div>
                    </li>
                  ))}
            </ul>
            <div className="flex justify-end">
              <Button variant="ghost" onPress={close}>
                {t('studio.audio.pickerClose')}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}
