import { MASCOT_EXPRESSIONS, Mascot } from './Mascot';

export default { title: 'Mascot' };

export const SemuaEkspresi = () => (
  <div className="flex flex-wrap items-center gap-4">
    {MASCOT_EXPRESSIONS.map((expression) => (
      <div key={expression} className="flex flex-col items-center gap-1 rounded-md border border-ui-line bg-ui-raised p-3">
        <Mascot expression={expression} />
        <span className="text-caption text-ui-ink-2">{expression}</span>
      </div>
    ))}
  </div>
);
