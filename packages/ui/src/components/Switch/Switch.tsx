import { Switch as RACSwitch, type SwitchProps as RACSwitchProps } from 'react-aria-components';
import { focusRing } from '../styles';

export type SwitchProps = Omit<RACSwitchProps, 'className' | 'style'>;

/** Saklar nyala/mati; label = `children` (terlihat, ikut diklik). Spasi mengubah keadaan. */
export function Switch({ children, ...props }: SwitchProps) {
  return (
    <RACSwitch {...props} className="group inline-flex items-center gap-3 text-body text-ui-ink data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50">
      {(renderProps) => (
        <>
          <span
            aria-hidden="true"
            className={`flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-ui-line-strong bg-ui-surface px-0.5 transition-colors group-data-[selected]:border-ui-accent group-data-[selected]:bg-ui-accent ${
              renderProps.isFocusVisible ? 'ring-2 ring-ui-focus ring-offset-2 ring-offset-ui-surface' : ''
            } ${focusRing.includes('outline-none') ? 'outline-none' : ''}`}
          >
            <span className="size-4 rounded-full bg-ui-ink transition-transform group-data-[selected]:translate-x-5 group-data-[selected]:bg-ui-on-accent" />
          </span>
          {typeof children === 'function' ? children(renderProps) : children}
        </>
      )}
    </RACSwitch>
  );
}
