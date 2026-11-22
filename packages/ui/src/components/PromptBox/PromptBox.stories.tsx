import { useState } from 'react';
import { PromptBox } from './PromptBox';

export default { title: 'PromptBox' };

function Demo({ initial = '', error }: { initial?: string; error?: string }) {
  const [v, setV] = useState(initial);
  return (
    <div className="w-full max-w-xl">
      <PromptBox
        label="Mau bikin video apa hari ini?"
        value={v}
        onChange={setV}
        onSubmit={() => undefined}
        placeholder="Mis. Jelaskan kenapa langit berwarna biru untuk anak SD"
        hint="Ctrl+Enter untuk membuat storyboard"
        counterLabel={(n, m) => `${n} dari ${m} karakter`}
        {...(error ? { errorMessage: error } : {})}
      />
    </div>
  );
}
export const Kosong = () => <Demo />;
export const Terisi = () => <Demo initial={'Jelaskan kenapa langit berwarna biru.\nUntuk anak SD, gaya ceria, 30 detik.'} />;
export const Galat = () => <Demo error="Tulis ide videomu dulu." />;
