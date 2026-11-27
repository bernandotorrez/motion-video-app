import type { CodeDrawResult } from '@gerak/engine';

type ErrorResult = Extract<CodeDrawResult, { kind: 'error' }>;

/** Galat runtime elemen code terakhir per elemen (dari CodeHost pratinjau), dibaca inspector. Satu per jendela. */
function createCodeErrorStore() {
  const errors = new Map<string, ErrorResult>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    get: (elementId: string): ErrorResult | undefined => errors.get(elementId),
    set(elementId: string, result: ErrorResult) {
      errors.set(elementId, result);
      emit();
    },
    clear(elementId: string) {
      if (errors.delete(elementId)) emit();
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
export const codeErrorStore = createCodeErrorStore();
