import { IconButton, SplitView, Tab, TabList, TabPanel, Tabs } from '@gerak/ui';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { innerPreviewSize, inspectorFromInner, LAYOUT_LIMITS, type StudioLayoutState, type StudioMode } from './layoutStore';

export interface StudioLayoutProps {
  mode: StudioMode;
  layout: StudioLayoutState;
  onLayoutChange: (patch: Partial<StudioLayoutState>) => void;
  titleBar: ReactNode;
  chat: ReactNode;
  preview: ReactNode;
  inspector: ReactNode;
  layers: ReactNode;
  timeline: ReactNode;
}

const WIDE_RIGHT_SCALE = 1.6;

type RightTab = 'chat' | 'inspector' | 'layers';

const LayersIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
    <path d="M8 2 2 5.5 8 9l6-3.5L8 2Z" />
    <path d="m2 8.5 6 3.5 6-3.5" />
  </svg>
);

function PanelHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b-2 border-ui-line px-3">
      <h2 className="text-label font-bold text-ui-ink">{children}</h2>
      {action}
    </div>
  );
}

/**
 * Tata letak Studio (docs/05 §5.1–5.2). `compact`: Chat & Inspector jadi tab di satu panel kanan, Lapisan jadi tab ketiga;
 * `regular`: Chat · Preview · Inspector, Lapisan sebagai laci; `wide`: Lapisan permanen di samping Inspector.
 * Semua pemisah bisa dioperasikan dengan keyboard (←/→/↑/↓, Shift = langkah besar) dan ukurannya diingat lewat `onLayoutChange`.
 */
export function StudioLayout({ mode, layout, onLayoutChange, titleBar, chat, preview, inspector, layers, timeline }: StudioLayoutProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<RightTab>('chat');
  const [layersOpen, setLayersOpen] = useState(false);
  // Pada mode wide, Lapisan berbagi kolom kanan dengan Inspector: kolom diperlebar agar Inspector tetap selebar yang dipilih.
  const scale = mode === 'wide' ? WIDE_RIGHT_SCALE : 1;

  const previewSection = (
    <section aria-label={t('studio.preview.label')} className="flex min-h-0 min-w-0 flex-1 flex-col bg-ui-canvas">
      {preview}
    </section>
  );

  const chatPanel = (
    <aside aria-label={t('studio.chat.label')} className="flex min-h-0 min-w-0 flex-1 flex-col bg-ui-surface">
      <PanelHeading>{t('studio.chat.title')}</PanelHeading>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-3">{chat}</div>
    </aside>
  );

  const closeDrawerOnEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && layersOpen) {
      e.stopPropagation();
      setLayersOpen(false);
    }
  };

  const inspectorPanel = (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Esc menutup laci Lapisan; fokus ada di elemen interaktif di dalam
    <aside aria-label={t('studio.inspector.label')} onKeyDown={closeDrawerOnEscape} className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-ui-surface">
      <PanelHeading
        action={
          mode === 'regular' ? (
            <IconButton aria-label={t('studio.layers.toggle')} icon={<LayersIcon />} isSelected={layersOpen} onChange={setLayersOpen} />
          ) : undefined
        }
      >
        {t('studio.inspector.title')}
      </PanelHeading>
      <div className="min-h-0 flex-1 overflow-auto p-3">{inspector}</div>
      {mode === 'regular' && layersOpen ? (
        <div className="absolute inset-0 z-10 flex flex-col bg-ui-surface">
          <PanelHeading
            action={<IconButton aria-label={t('studio.layers.close')} icon={<LayersIcon />} isSelected onChange={() => setLayersOpen(false)} />}
          >
            {t('studio.layers.title')}
          </PanelHeading>
          <div className="min-h-0 flex-1 overflow-auto p-3">{layers}</div>
        </div>
      ) : null}
    </aside>
  );

  const layersPanel = (
    <section aria-label={t('studio.layers.label')} className="flex min-h-0 min-w-0 flex-1 flex-col border-l-2 border-ui-line bg-ui-surface">
      <PanelHeading>{t('studio.layers.title')}</PanelHeading>
      <div className="min-h-0 flex-1 overflow-auto p-3">{layers}</div>
    </section>
  );

  let upper: ReactNode;
  if (layout.panelsHidden) {
    upper = previewSection;
  } else if (mode === 'compact') {
    upper = (
      <SplitView
        fill
        aria-label={t('studio.splitter.panel')}
        primary={previewSection}
        secondary={
          <aside aria-label={t('studio.panels.label')} className="flex min-h-0 min-w-0 flex-1 flex-col bg-ui-surface">
            <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(k as RightTab)}>
              <TabList aria-label={t('studio.panels.label')}>
                <Tab id="chat">{t('studio.chat.title')}</Tab>
                <Tab id="inspector">{t('studio.inspector.title')}</Tab>
                <Tab id="layers">{t('studio.layers.title')}</Tab>
              </TabList>
              <TabPanel id="chat">
                <div className="p-3">{chat}</div>
              </TabPanel>
              <TabPanel id="inspector">
                <div className="p-3">{inspector}</div>
              </TabPanel>
              <TabPanel id="layers">
                <div className="p-3">{layers}</div>
              </TabPanel>
            </Tabs>
          </aside>
        }
        size={100 - layout.compactRight}
        min={100 - LAYOUT_LIMITS.compactRight.max}
        max={100 - LAYOUT_LIMITS.compactRight.min}
        onSizeChange={(v) => onLayoutChange({ compactRight: 100 - v })}
      />
    );
  } else {
    const inner = (
      <SplitView
        fill
        aria-label={t('studio.splitter.inspector')}
        primary={previewSection}
        secondary={mode === 'wide' ? (
          <div className="flex min-h-0 min-w-0 flex-1">
            <div className="flex min-w-0 flex-1">{inspectorPanel}</div>
            <div className="flex min-w-52 basis-[37.5%]">{layersPanel}</div>
          </div>
        ) : inspectorPanel}
        size={innerPreviewSize(layout.chat, layout.inspector * scale)}
        min={innerPreviewSize(layout.chat, LAYOUT_LIMITS.inspector.max * scale)}
        max={innerPreviewSize(layout.chat, LAYOUT_LIMITS.inspector.min * scale)}
        onSizeChange={(v) => onLayoutChange({ inspector: inspectorFromInner(layout.chat, v) / scale })}
      />
    );
    upper = (
      <SplitView
        fill
        aria-label={t('studio.splitter.chat')}
        primary={chatPanel}
        secondary={inner}
        size={layout.chat}
        min={LAYOUT_LIMITS.chat.min}
        max={LAYOUT_LIMITS.chat.max}
        onSizeChange={(v) => onLayoutChange({ chat: v })}
      />
    );
  }

  return (
    <div className="flex size-full min-h-0 flex-col" data-studio-mode={mode}>
      {titleBar}
      <div className="min-h-0 flex-1">
        <SplitView
        fill
          direction="vertical"
          aria-label={t('studio.splitter.timeline')}
          primary={upper}
          secondary={
            <section aria-label={t('studio.timeline.label')} className="flex min-h-0 min-w-0 flex-1 flex-col bg-ui-surface">
              {timeline}
            </section>
          }
          size={layout.top}
          min={LAYOUT_LIMITS.top.min}
          max={LAYOUT_LIMITS.top.max}
          onSizeChange={(v) => onLayoutChange({ top: v })}
        />
      </div>
    </div>
  );
}
