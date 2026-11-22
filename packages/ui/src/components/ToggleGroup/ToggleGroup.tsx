import { ToggleButton as RACToggleButton, ToggleButtonGroup as RACToggleButtonGroup, type ToggleButtonGroupProps, type ToggleButtonProps } from 'react-aria-components';
import { focusRing } from '../styles';

/** Grup segmented (rasio video, perataan teks). `aria-label` wajib: grup tanpa nama tidak bisa dipahami pembaca layar. */
export interface ToggleGroupProps extends Omit<ToggleButtonGroupProps, 'className' | 'style' | 'aria-label'> {
  'aria-label': string;
}

export function ToggleGroup(props: ToggleGroupProps) {
  return <RACToggleButtonGroup {...props} className="inline-flex rounded-md border-2 border-ui-line-strong bg-ui-surface p-0.5 data-[orientation=vertical]:flex-col" />;
}

export function ToggleButton(props: Omit<ToggleButtonProps, 'className' | 'style'>) {
  return (
    <RACToggleButton
      {...props}
      className={`inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-sm border-2 border-transparent px-3 text-label font-semibold text-ui-ink ${focusRing} ` +
        'data-[hovered]:bg-ui-overlay data-[selected]:bg-ui-accent data-[selected]:text-ui-on-accent data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50'}
    />
  );
}
