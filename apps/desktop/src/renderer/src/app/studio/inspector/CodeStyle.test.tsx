// @vitest-environment jsdom
import '../../testSetup';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { SceneElementData } from '@gerak/scene-spec';
import { axe } from '../../../../../../../../packages/ui/src/test-utils';
import { codeErrorStore } from '../../../../../sandbox-host/codeErrors';
import { createI18n } from '../../../i18n';
import { CodeStyle, type CodeAccess } from './CodeStyle';

const i18n = await createI18n('id');
const el = { id: 'kode', name: 'Gelombang', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 10, height: 10 },
  props: [{ name: 'amp', value: 3 }, { name: 'on', value: true }, { name: 'label', value: 'Biru' }] } as unknown as Extract<SceneElementData, { type: 'code' }>;

function setup(access: Partial<CodeAccess> = {}) {
  const edits: { label: string }[] = [];
  const onTrust = vi.fn();
  const full: CodeAccess = { pro: true, trusted: true, onTrust, ...access };
  const r = render(
    <I18nextProvider i18n={i18n}>
      <CodeStyle sceneId="s1" el={el} access={full} edit={(label) => void edits.push({ label })} renderColor={() => null} />
    </I18nextProvider>,
  );
  return { ...r, edits, onTrust };
}

describe('CodeStyle', () => {
  it('props tampil sebagai kontrol bertipe; mengubah angka menghasilkan satu aksi edit', async () => {
    const { edits } = setup();
    const amp = screen.getByRole('textbox', { name: 'amp' });
    await userEvent.clear(amp);
    await userEvent.type(amp, '7{Enter}');
    expect(edits.length).toBeGreaterThan(0);
    expect(screen.getByRole('switch', { name: 'on' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'label' })).toBeTruthy();
  });

  it('dialog sunting kode menolak sintaks rusak dengan pesan baris:kolom; Simpan kode valid = satu aksi edit', async () => {
    const { edits } = setup();
    await userEvent.click(screen.getByRole('button', { name: /Sunting kode/ }));
    const area = screen.getByRole('textbox', { name: /Kode/ });
    await userEvent.clear(area);
    await userEvent.type(area, 'return <g');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(screen.getByRole('alert').textContent).toMatch(/1:\d+/);
    expect(edits).toHaveLength(0);
    await userEvent.clear(area);
    await userEvent.type(area, 'return "ok";');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(edits).toHaveLength(1);
  });

  it('pengguna Gratis: lencana Pro, kontrol props terkunci, tombol sunting tidak ada', () => {
    setup({ pro: false });
    expect(screen.getByText('Pro')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'amp' }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Sunting kode/ })).toBeNull();
  });

  it('kode dari sumber luar belum dipercaya: tombol Jalankan kode memanggil onTrust', async () => {
    const { onTrust } = setup({ trusted: false });
    await userEvent.click(screen.getByRole('button', { name: 'Jalankan kode' }));
    expect(onTrust).toHaveBeenCalled();
  });

  it('galat runtime tampil; Minta AI memperbaiki mengirim event isi chat dengan konteks galat', async () => {
    setup();
    const heard = vi.fn();
    window.addEventListener('gerak:chat-prefill', (e) => heard((e as CustomEvent<string>).detail));
    act(() => codeErrorStore.set('kode', { kind: 'error', phase: 'draw', message: 'api.x is undefined' }));
    expect(screen.getByText(/api.x is undefined/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Minta AI memperbaiki' }));
    expect(heard).toHaveBeenCalledWith(expect.stringContaining('api.x is undefined'));
    act(() => codeErrorStore.clear('kode'));
  });

  it('lolos axe', async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});
