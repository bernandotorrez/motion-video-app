import { Tab as RACTab, TabList as RACTabList, TabPanel as RACTabPanel, Tabs as RACTabs, type TabListProps, type TabPanelProps, type TabProps, type TabsProps as RACTabsProps } from 'react-aria-components';
import { createContext, useContext } from 'react';
import { focusRing } from '../styles';

type Variant = 'line' | 'segmented';
const VariantContext = createContext<Variant>('line');

export interface TabsProps extends Omit<RACTabsProps, 'className' | 'style'> {
  variant?: Variant;
}

/** Tabs: ←/→ memindah tab (aktivasi otomatis), Home/End ke ujung, Tab masuk ke panel. */
export function Tabs({ variant = 'line', ...props }: TabsProps) {
  return (
    <VariantContext.Provider value={variant}>
      <RACTabs {...props} className="flex flex-col gap-3 data-[orientation=vertical]:flex-row" />
    </VariantContext.Provider>
  );
}

export function TabList<T extends object>(props: Omit<TabListProps<T>, 'className' | 'style' | 'aria-label'> & { 'aria-label': string }) {
  const variant = useContext(VariantContext);
  const cls = variant === 'segmented' ? 'inline-flex w-fit gap-0.5 rounded-md border-2 border-ui-line-strong bg-ui-surface p-0.5 data-[orientation=vertical]:flex-col' : 'flex gap-1 border-b-2 border-ui-line data-[orientation=vertical]:w-56 data-[orientation=vertical]:shrink-0 data-[orientation=vertical]:flex-col data-[orientation=vertical]:border-b-0 data-[orientation=vertical]:border-r-2';
  return <RACTabList {...props} className={cls} />;
}

export function Tab(props: Omit<TabProps, 'className' | 'style'>) {
  const variant = useContext(VariantContext);
  const cls =
    variant === 'segmented'
      ? 'h-8 rounded-sm px-3 text-label font-semibold text-ui-ink data-[hovered]:bg-ui-overlay data-[selected]:bg-ui-accent data-[selected]:text-ui-on-accent'
      : '-mb-0.5 h-10 border-b-2 border-transparent px-3 text-left text-label font-semibold text-ui-ink-2 data-[hovered]:text-ui-ink data-[selected]:border-ui-accent data-[selected]:text-ui-ink in-data-[orientation=vertical]:mb-0 in-data-[orientation=vertical]:-mr-0.5 in-data-[orientation=vertical]:border-b-0 in-data-[orientation=vertical]:border-r-2';
  return <RACTab {...props} className={`${cls} cursor-pointer ${focusRing} data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50`} />;
}

export function TabPanel(props: Omit<TabPanelProps, 'className' | 'style'>) {
  return <RACTabPanel {...props} className={`rounded-md ${focusRing}`} />;
}
