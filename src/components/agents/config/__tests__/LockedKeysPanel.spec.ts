import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import LockedKeysPanel from '../LockedKeysPanel.vue';
import { globalWith, piniaWith, READER } from './helpers';

const panel = (doc: object) =>
  mount(LockedKeysPanel, {
    props: { doc },
    global: globalWith(piniaWith(READER)),
  });
const modeRow = (doc: object) =>
  panel(doc).find('[data-test="locked-remote_config.mode"] dd').text();

describe('LockedKeysPanel', () => {
  it('shows an unset remote_config.mode as the API default (R29: report with credentials, off without)', () => {
    expect(
      modeRow({ api: { auth: { client_id: 'c' } }, remote_config: {} }),
    ).toBe('report');
    expect(modeRow({ remote_config: {} })).toBe('off');
    expect(
      modeRow({
        api: { auth: { client_id: 'c' } },
        remote_config: { mode: 'apply_all' },
      }),
    ).toBe('apply_all');
  });

  it('shows the effector block as locked when the file sets it, with the API defaults', () => {
    const w = panel({
      effector: { listen: ':8443', defaults: { reconcile_interval: '5m' } },
    });
    const row = (k: string) => w.find(`[data-test="locked-${k}"]`);
    expect(row('effector.listen').attributes('data-state')).toBe('forbidden');
    expect(row('effector.listen').find('dd').text()).toBe(':8443');
    expect(row('effector.public_url').find('dd').text()).toBe('—');
    expect(row('effector.stale_after').find('dd').text()).toBe('15m');
    expect(row('effector.defaults.on_stale').find('dd').text()).toBe('keep');
    expect(row('effector.defaults.reconcile_interval').find('dd').text()).toBe(
      '5m',
    );
    expect(row('effector.defaults.targets_refresh').find('dd').text()).toBe(
      '15m',
    );
  });

  it('has no effector rows when the file has no effector block', () => {
    expect(
      panel({ remote_config: {} })
        .find('[data-test^="locked-effector"]')
        .exists(),
    ).toBe(false);
  });
});
