import { describe, expect, it } from 'vitest';
import { currentEntitlements } from './entitlements';

describe('currentEntitlements', () => {
  it('build terpaket: tidak Pro sampai verifikasi lisensi (T-172) ada, walau env diset', () => {
    expect(currentEntitlements({ packaged: true, env: { GERAK_DEV_PRO: '1' } })).toEqual({ pro: false });
  });
  it('pengembangan: Pro hanya bila GERAK_DEV_PRO=1', () => {
    expect(currentEntitlements({ packaged: false, env: { GERAK_DEV_PRO: '1' } })).toEqual({ pro: true });
    expect(currentEntitlements({ packaged: false, env: {} })).toEqual({ pro: false });
  });
});
