// @vitest-environment jsdom
import '../testSetup';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { installBridge } from '../onboarding/testBridge';
import { useCodeAccess } from './useCodeAccess';

const settings = (codeScenes: 'auto' | 'off') => ({ ai: { codeScenes } });

describe('useCodeAccess (gagal-tertutup)', () => {
  it('sebelum IPC menjawab: tidak dijalankan, tidak Pro, tidak dipercaya', () => {
    installBridge({ 'app:entitlements': () => new Promise(() => undefined), 'project:codeTrust': () => new Promise(() => undefined), 'settings:get': () => new Promise(() => undefined) });
    const { result } = renderHook(() => useCodeAccess('p1'));
    expect(result.current).toMatchObject({ enabled: false, pro: false, trusted: false });
  });

  it('setelah dijawab: tepercaya + auto → enabled; belum disetujui atau off → tidak', async () => {
    installBridge({ 'app:entitlements': () => ({ pro: true }), 'project:codeTrust': () => ({ trusted: true }), 'settings:get': () => settings('auto') });
    const ok = renderHook(() => useCodeAccess('p1'));
    await waitFor(() => expect(ok.result.current.enabled).toBe(true));
    expect(ok.result.current.pro).toBe(true);

    installBridge({ 'app:entitlements': () => ({ pro: true }), 'project:codeTrust': () => ({ trusted: false }), 'settings:get': () => settings('auto') });
    const untrusted = renderHook(() => useCodeAccess('p2'));
    await waitFor(() => expect(untrusted.result.current.trusted).toBe(false));
    await act(async () => undefined);
    expect(untrusted.result.current.enabled).toBe(false);

    installBridge({ 'app:entitlements': () => ({ pro: true }), 'project:codeTrust': () => ({ trusted: true }), 'settings:get': () => settings('off') });
    const off = renderHook(() => useCodeAccess('p3'));
    await waitFor(() => expect(off.result.current.trusted).toBe(true));
    expect(off.result.current.enabled).toBe(false);
  });

  it('IPC gagal → tetap tertutup (tidak dipercaya)', async () => {
    installBridge({ 'app:entitlements': () => { throw new Error('x'); }, 'project:codeTrust': () => { throw new Error('x'); }, 'settings:get': () => settings('auto') });
    const { result } = renderHook(() => useCodeAccess('p1'));
    await act(async () => undefined);
    expect(result.current).toMatchObject({ enabled: false, trusted: false });
  });

  it('pindah proyek: kembali tertutup sampai jawaban proyek baru datang', async () => {
    installBridge({ 'app:entitlements': () => ({ pro: true }), 'project:codeTrust': (input: unknown) => ((input as { id: string }).id === 'a' ? { trusted: true } : new Promise(() => undefined)), 'settings:get': () => settings('auto') });
    const { result, rerender } = renderHook(({ id }) => useCodeAccess(id), { initialProps: { id: 'a' } });
    await waitFor(() => expect(result.current.enabled).toBe(true));
    rerender({ id: 'b' });
    expect(result.current.enabled).toBe(false);
  });
});
