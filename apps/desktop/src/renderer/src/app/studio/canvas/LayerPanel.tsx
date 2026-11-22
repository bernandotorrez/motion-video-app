import { IconButton, TextField, TreeList, type TreeNode } from '@gerak/ui';
import type { ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';
import type { Draft } from 'immer';
import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayerController } from '../../../studio/player';
import { locate } from './elementOps';
import { renameElement, reorderElement, setHidden, setLocked } from './layerOps';

export interface LayerSelection {
  sceneId: string;
  elementId: string;
}

export interface LayerPanelProps {
  doc: Pick<ProjectDocumentData, 'scenes'>;
  controller: PlayerController;
  selection: LayerSelection | undefined;
  onSelect: (selection: LayerSelection | undefined) => void;
  onEdit: (label: string, recipe: (draft: Draft<ProjectDocumentData>) => void) => void;
}

interface LayerNode extends TreeNode {
  element: SceneElementData;
  children?: LayerNode[];
}

/** Daftar tampil: paling depan di atas (kebalikan urutan z di dokumen), termasuk anak grup. */
function nodes(list: readonly SceneElementData[], stateText: (e: SceneElementData) => string): LayerNode[] {
  return [...list].reverse().map((element) => ({
    id: element.id,
    textValue: `${element.name}${stateText(element)}`,
    element,
    ...(element.type === 'group' ? { children: nodes(element.children, stateText) } : {}),
  }));
}

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
    {off ? <path d="M2.5 13.5 13.5 2.5" /> : null}
  </svg>
);
const Lock = ({ closed }: { closed: boolean }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="7" width="9" height="6.5" rx="1" />
    <path d={closed ? 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2' : 'M5.5 7V5a2.5 2.5 0 0 1 4.6-1.3'} />
  </svg>
);
const Arrow = ({ up }: { up: boolean }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={up ? 'M8 13V3M4 7l4-4 4 4' : 'M8 3v10M4 9l4 4 4-4'} />
  </svg>
);
const Pencil = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.5 2.5 13.5 5.5 5.5 13.5H2.5v-3Z" />
  </svg>
);

/**
 * Daftar Lapisan (docs/05 §6, T-071): pohon elemen adegan yang sedang diputar. Seleksi tersinkron dengan kanvas;
 * sembunyikan/kunci/urutan/ganti nama masuk riwayat undo. Padanan keyboard: H, L, F2, Alt+↑/↓.
 */
export function LayerPanel({ doc, controller, selection, onSelect, onEdit }: LayerPanelProps) {
  const { t } = useTranslation();
  const sceneIndex = useSyncExternalStore(controller.subscribe, () => controller.sceneIndex, () => 0);
  const scene = doc.scenes[sceneIndex];
  const [renaming, setRenamingState] = useState<{ id: string; value: string } | undefined>();
  // Ref menjaga agar Esc/Enter dan blur susulan saat kolom dilepas tidak menyimpan dua kali atau menyimpan yang dibatalkan.
  const renameRef = useRef<{ id: string; value: string } | undefined>(undefined);
  const setRenaming = (next: { id: string; value: string } | undefined) => {
    renameRef.current = next;
    setRenamingState(next);
  };
  const [announcement, setAnnouncement] = useState('');

  const stateText = (e: SceneElementData) => `${e.hidden ? `, ${t('studio.layers.hiddenState')}` : ''}${e.locked ? `, ${t('studio.layers.lockedState')}` : ''}`;
  const tree = scene ? nodes(scene.elements, stateText) : [];
  const selectedId = scene && selection?.sceneId === scene.id && locate(doc as ProjectDocumentData, scene.id, selection.elementId) ? selection.elementId : undefined;
  const selectedElement = scene && selectedId ? locate(doc as ProjectDocumentData, scene.id, selectedId)?.element : undefined;

  if (!scene) return <p className="text-body text-ui-ink-2">{t('studio.layers.noScene')}</p>;
  const sid = scene.id;
  const nameOf = (id: string) => locate(doc as ProjectDocumentData, sid, id)?.element.name ?? '';

  const toggleHidden = (id: string, hidden: boolean) => {
    onEdit(t(hidden ? 'studio.layers.actions.hide' : 'studio.layers.actions.show', { name: nameOf(id) }), (d) => void setHidden(d, sid, id, hidden));
    setAnnouncement(t(hidden ? 'studio.layers.announceHidden' : 'studio.layers.announceShown', { name: nameOf(id) }));
  };
  const toggleLocked = (id: string, locked: boolean) => {
    onEdit(t(locked ? 'studio.layers.actions.lock' : 'studio.layers.actions.unlock', { name: nameOf(id) }), (d) => void setLocked(d, sid, id, locked));
    setAnnouncement(t(locked ? 'studio.layers.announceLocked' : 'studio.layers.announceUnlocked', { name: nameOf(id) }));
  };
  const reorder = (id: string, delta: -1 | 1) => {
    const hit = locate(doc as ProjectDocumentData, sid, id);
    if (!hit) return;
    const to = hit.index + delta;
    if (to < 0 || to >= hit.siblings.length) {
      setAnnouncement(t(delta > 0 ? 'studio.layers.alreadyFront' : 'studio.layers.alreadyBack', { name: hit.element.name }));
      return;
    }
    onEdit(t(delta > 0 ? 'studio.layers.actions.forward' : 'studio.layers.actions.backward', { name: hit.element.name }), (d) => void reorderElement(d, sid, id, delta));
    setAnnouncement(t('studio.layers.announceOrder', { name: hit.element.name, pos: hit.siblings.length - to, count: hit.siblings.length }));
  };
  const commitRename = () => {
    const current = renameRef.current;
    if (!current) return;
    const { id, value } = current;
    setRenaming(undefined);
    if (value.trim().length > 0) onEdit(t('studio.layers.actions.rename', { name: nameOf(id) }), (d) => void renameElement(d, sid, id, value));
  };

  const onItemKeyDown = (e: KeyboardEvent<HTMLElement>, id: string) => {
    const el = locate(doc as ProjectDocumentData, sid, id)?.element;
    if (!el) return;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      reorder(id, e.key === 'ArrowUp' ? 1 : -1); // lebih atas di daftar = lebih depan
    } else if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'h' || e.key === 'H')) {
      e.preventDefault();
      toggleHidden(id, !el.hidden);
    } else if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'l' || e.key === 'L')) {
      e.preventDefault();
      toggleLocked(id, !el.locked);
    } else if (e.key === 'F2') {
      e.preventDefault();
      setRenaming({ id, value: el.name });
    }
  };

  return (
    <div className="flex size-full min-h-0 flex-col gap-2">
      <div role="group" aria-label={t('studio.layers.actionsLabel')} className="flex shrink-0 items-center gap-1">
        <IconButton aria-label={t('studio.layers.rename')} icon={<Pencil />} shortcut="F2" isDisabled={!selectedElement} onPress={() => selectedElement && setRenaming({ id: selectedElement.id, value: selectedElement.name })} />
        <IconButton aria-label={t('studio.layers.forward')} icon={<Arrow up />} shortcut="Alt+↑" isDisabled={!selectedElement} onPress={() => selectedElement && reorder(selectedElement.id, 1)} />
        <IconButton aria-label={t('studio.layers.backward')} icon={<Arrow up={false} />} shortcut="Alt+↓" isDisabled={!selectedElement} onPress={() => selectedElement && reorder(selectedElement.id, -1)} />
      </div>
      {renaming ? (
        <TextField
          label={t('studio.layers.nameLabel')}
          value={renaming.value}
          maxLength={80}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- fokus pindah ke kolom nama setelah pengguna meminta ganti nama (F2/tombol)
          autoFocus
          onChange={(value) => setRenaming({ id: renaming.id, value })}
          // react-aria menghentikan perambatan tombol yang ditangani kolom, jadi Enter dan Esc diurus di sini.
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitRename();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setRenaming(undefined);
            }
          }}
          onBlur={commitRename}
        />
      ) : null}
      {tree.length === 0 ? (
        <p className="text-body text-ui-ink-2">{t('studio.layers.empty')}</p>
      ) : (
        <div className="min-h-0 flex-1">
          <TreeList
            aria-label={t('studio.layers.treeLabel')}
            items={tree}
            selectedId={selectedId}
            onSelectionChange={(id) => onSelect({ sceneId: sid, elementId: id })}
            onItemKeyDown={onItemKeyDown}
            renderItem={(node) => (
              <div className="flex min-h-11 items-center gap-1 px-2">
                <span className="flex min-w-0 flex-1 flex-col py-1">
                  <span className={`truncate text-label font-semibold ${node.element.hidden ? 'text-ui-ink-2 line-through' : 'text-ui-ink'}`}>{node.element.name}</span>
                  <span aria-hidden="true" className="truncate text-caption font-medium text-ui-ink-2">
                    {t(`studio.layers.types.${node.element.type}`, { defaultValue: node.element.type })}
                  </span>
                </span>
                <IconButton
                  aria-label={t('studio.layers.hide', { name: node.element.name })}
                  icon={<Eye off={node.element.hidden === true} />}
                  shortcut="H"
                  isSelected={node.element.hidden === true}
                  onChange={(hidden) => toggleHidden(node.element.id, hidden)}
                />
                <IconButton
                  aria-label={t('studio.layers.lock', { name: node.element.name })}
                  icon={<Lock closed={node.element.locked === true} />}
                  shortcut="L"
                  isSelected={node.element.locked === true}
                  onChange={(locked) => toggleLocked(node.element.id, locked)}
                />
              </div>
            )}
          />
        </div>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
