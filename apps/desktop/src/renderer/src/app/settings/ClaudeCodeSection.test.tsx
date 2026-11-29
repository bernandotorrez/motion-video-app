// @vitest-environment jsdom
import '../testSetup';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import type { ClaudeCodeStatusData } from '@gerak/ipc-contract';
import { afterEach, describe, expect, it } from 'vitest';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../i18n';
import { installBridge, ipcError } from '../onboarding/testBridge';
import { ClaudeCodeSection } from './ClaudeCodeSection';

const TARGET = '/Users/aku/.claude/skills/gerak/SKILL.md';
const COMMAND = 'claude mcp add gerak -- "/Applications/Gerak Studio.app/Contents/MacOS/Gerak Studio" --mcp';
const status = (over: Partial<ClaudeCodeStatusData> = {}): ClaudeCodeStatusData => ({ state: 'missing', bundledVersion: 2, targetPath: TARGET, command: COMMAND, ...over });

async function setup(initial: ClaudeCodeStatusData, handlers: Record<string, (i: unknown) => unknown> = {}, installResult: () => unknown = () => ({ written: true })) {
  let current = initial;
  const bridge = installBridge({
    'claudeCode:status': () => current,
    'claudeCode:installSkill': () => {
      current = status({ state: 'current', version: 2 });
      return installResult();
    },
    'claudeCode:easySetup': () => {
      current = status({ state: 'current', version: 2, antigravityInstalled: true });
      return { claudeSkillOk: true, claudeMcpConnected: true, antigravityOk: true };
    },
    ...handlers,
  });
  const i18n = await createI18n('id');
  const view = render(
    <I18nextProvider i18n={i18n}>
      <ClaudeCodeSection />
    </I18nextProvider>,
  );
  return { ...bridge, ...view };
}

afterEach(() => document.documentElement.removeAttribute('data-theme'));

describe('ClaudeCodeSection', () => {
  it('belum terpasang: status, jalur tujuan, perintah dan tombol Pasang skill', async () => {
    await setup(status());
    expect(await screen.findByText('Belum terpasang')).toBeInTheDocument();
    expect(screen.getByText(TARGET)).toBeInTheDocument();
    expect(screen.getByText(COMMAND)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pasang skill' })).toBeInTheDocument();
  });

  it('Salin menyalin persis string command dari status', async () => {
    const user = userEvent.setup();
    await setup(status());
    await user.click(await screen.findByRole('button', { name: 'Salin' }));
    expect(await navigator.clipboard.readText()).toBe(COMMAND);
    expect(await screen.findByText('Perintah disalin')).toBeInTheDocument();
  });

  it('Pasang skill: dialog menyebut jalur tujuan; hanya setelah Setuju memanggil installSkill {overwrite:false}; Batal tidak memanggil apa pun', async () => {
    const user = userEvent.setup();
    const { calls } = await setup(status());
    await user.click(await screen.findByRole('button', { name: 'Pasang skill' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(new RegExp(TARGET.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(calls.filter((c) => c.channel === 'claudeCode:installSkill')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    expect(calls.filter((c) => c.channel === 'claudeCode:installSkill')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Pasang skill' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Setuju' }));
    expect(await screen.findByText('Skill terpasang.')).toBeInTheDocument();
    expect(calls.filter((c) => c.channel === 'claudeCode:installSkill').map((c) => c.input)).toEqual([{ overwrite: false }]);
    expect(await screen.findByText(/versi 2 \(terbaru\)/)).toBeInTheDocument();
  });

  it('perlu diperbarui: status menyebut dua versi; Perbarui skill memanggil {overwrite:false}; hasil dengan cadangan menyebut jalurnya', async () => {
    const user = userEvent.setup();
    const backup = `${TARGET}.bak`;
    const { calls } = await setup(status({ state: 'outdated', version: 1 }), {}, () => ({ written: true, backupPath: backup }));
    expect(await screen.findByText('Terpasang versi 1; tersedia versi 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Perbarui skill' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Setuju' }));
    expect(await screen.findByText(new RegExp(backup.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(calls.filter((c) => c.channel === 'claudeCode:installSkill').map((c) => c.input)).toEqual([{ overwrite: false }]);
  });

  it('diubah pengguna: peringatan, tidak ada tombol Pasang; Timpa memanggil {overwrite:true} setelah persetujuan', async () => {
    const user = userEvent.setup();
    const { calls } = await setup(status({ state: 'modified', version: 2 }));
    expect(await screen.findByText(/berbeda dari versi aplikasi/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pasang skill' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Timpa dengan versi aplikasi' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/SKILL\.md\.bak/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Setuju' }));
    await screen.findByText('Skill terpasang.');
    expect(calls.filter((c) => c.channel === 'claudeCode:installSkill').map((c) => c.input)).toEqual([{ overwrite: true }]);
  });

  it('terbaru: tidak ada tombol pasang/perbarui', async () => {
    await setup(status({ state: 'current', version: 2 }));
    expect(await screen.findByText('Terpasang, versi 2 (terbaru)')).toBeInTheDocument();
    for (const name of ['Pasang skill', 'Perbarui skill', 'Timpa dengan versi aplikasi']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('command null: penjelasan, tanpa tombol Salin', async () => {
    await setup(status({ command: null }));
    expect(await screen.findByText(/tidak bisa dikutip dengan aman/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salin' })).toBeNull();
  });

  it('galat memuat status → pesan peringatan; galat memasang → pesan peringatan dan status tetap', async () => {
    await setup(status(), { 'claudeCode:status': () => { throw ipcError('UNKNOWN', 'error.generic'); } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Status Claude Code belum bisa dimuat.');
  });

  it('galat memasang → pesan peringatan', async () => {
    const user = userEvent.setup();
    await setup(status(), { 'claudeCode:installSkill': () => { throw ipcError('UNKNOWN', 'error.generic'); } });
    await user.click(await screen.findByRole('button', { name: 'Pasang skill' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Setuju' }));
    expect(await screen.findByText('Skill belum bisa dipasang.')).toBeInTheDocument();
  });

  it('lolos axe di tema terang, gelap dan kontras tinggi', async () => {
    const { container } = await setup(status());
    await screen.findByText('Belum terpasang');
    for (const theme of ['light', 'dark', 'high-contrast']) {
      document.documentElement.setAttribute('data-theme', theme);
      expect(await axe(container), theme).toHaveNoViolations();
    }
  });

  it('Pasang Otomatis 1-Klik menghubungkan semua saluran dan tombol Salin Kalimat menyalin contoh prompt', async () => {
    const user = userEvent.setup();
    const { calls } = await setup(status());
    await user.click(await screen.findByRole('button', { name: 'Pasang Otomatis Sekarang (1 Klik)' }));
    expect(calls.filter((c) => c.channel === 'claudeCode:easySetup')).toHaveLength(1);
    expect(await screen.findByText(/Claude Code, Antigravity, dan Gemini sudah terhubung/)).toBeInTheDocument();
    expect(await screen.findByText('Siap Dipakai')).toBeInTheDocument();

    const copyBtns = screen.getAllByRole('button', { name: 'Salin Kalimat' });
    await user.click(copyBtns[0]!);
    expect(await navigator.clipboard.readText()).toContain('bulan seperti mengikuti kita');
    expect(await screen.findByText('Tersalin!')).toBeInTheDocument();
  });
});
