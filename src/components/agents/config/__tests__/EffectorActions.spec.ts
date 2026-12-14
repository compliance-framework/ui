// Effector plugins on Effective → Summary: the type, timings and actions render with their
// provenance, the narrowing edits write the expected merge patch, and the widening ones are
// locked without a control (effector_classify.go).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils';
import type { AgentConfigApi } from '@/composables/agent-config/api-types';
import type { ConfigWorkspace } from '@/composables/agent-config/useConfigWorkspace';
import { resetAgentDrafts } from '@/composables/agent-config/draftRegistry';
import type {
  AgentInstanceDetail,
  AgentInstanceSummary,
  ConfigDoc,
  OverlayDoc,
  PluginDoc,
} from '@/types/agent-config';
import {
  baseConfig,
  configRev7,
  instancesMixed,
  instanceIds,
} from '@/composables/agent-config/__tests__/fixtures';
import { clone, mergePatch } from '@/utils/agent-config/merge-patch';
import { getAt } from '@/utils/agent-config/json-pointer';
import Select from '@/volt/Select.vue';
import {
  ADMIN,
  fakeApi,
  globalWith,
  pagedListInstances,
  piniaWith,
  workspaceHost,
} from './helpers';

vi.mock('@/components/code-editor', () => import('./codeEditorMock'));
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({
    require: (o: { accept?: () => void }) => o.accept?.(),
  }),
}));

import PluginSummaryCard from '../PluginSummaryCard.vue';

enableAutoUnmount(afterEach);

const SLACK: PluginDoc = {
  type: 'effector',
  source: 'ghcr.io/compliance-framework/plugin-slack:v1.0.0',
  reconcile_interval: '5m',
  max_concurrency: 2,
  config: { workspace: 'acme' },
  actions: {
    notify: {
      description: 'Post to Slack',
      effect: 'notify',
      targets: {
        include: ['slack:#ops', 'slack:#sec'],
        exclude: ['slack:#ceo'],
      },
      rule_kinds: ['state', 'event'],
      on_clear: 'resolve',
      publish_targets: true,
      config: { channel: '#ops', token: '••••', retries: 3 },
      params: { defaults: { text: 'hello' }, locked: ['on.repeated.text'] },
    },
    page: {
      effect: 'page',
      targets: { include: ['pd:svc'] },
    },
  },
};

const A = '/plugins/slack/actions/notify';
const P = '/plugins/slack/actions/page';

/** Two fresh instances (apply_safe with one action flag, and apply_all) running `slack`. */
function effectorApi(overlay: OverlayDoc = {}): AgentConfigApi {
  const [a, f] = instancesMixed.items;
  const summaries: AgentInstanceSummary[] = [
    {
      ...clone(a),
      warnings: [],
      remoteConfig: {
        ...a.remoteConfig,
        overridable_action_config_flags: ['slack:notify:channel'],
      },
    },
    {
      ...clone(f),
      instanceId: instanceIds.b,
      mode: 'apply_all',
      remoteConfig: { ...f.remoteConfig, mode: 'apply_all' },
    },
  ];
  return fakeApi({
    getConfig: vi.fn().mockResolvedValue({ ...configRev7, overlay }),
    listInstances: pagedListInstances(summaries),
    getInstance: vi.fn(async (_agent: string, id: string) => {
      const s = summaries.find((x) => x.instanceId === id)!;
      const base = fileWithSlack();
      base.remote_config = clone(s.remoteConfig!);
      const detail: AgentInstanceDetail = {
        ...s,
        base,
        effective: mergePatch<ConfigDoc>(base, overlay),
      };
      return detail;
    }),
  });
}

function fileWithSlack(): ConfigDoc {
  const base = clone(baseConfig);
  base.plugins!.slack = clone(SLACK);
  return base;
}

async function mountCard(name: string, overlay: OverlayDoc = {}) {
  const base = fileWithSlack();
  const eff = mergePatch<ConfigDoc>(base, overlay);
  const out: { ws?: ConfigWorkspace } = {};
  const host = workspaceHost(
    effectorApi(overlay),
    PluginSummaryCard,
    () => ({ name, plugin: eff.plugins![name], base, overlay }),
    out,
  );
  const wrapper = mount(host, { global: globalWith(piniaWith(ADMIN)) });
  await flushPromises();
  return { wrapper, ws: out.ws! };
}

const field = (w: VueWrapper, ptr: string) =>
  w.find(`[data-test="field-${ptr}"]`);
const editBtn = (w: VueWrapper, ptr: string) =>
  w.find(`[data-test="edit-${ptr}"]`);

async function openEditor(w: VueWrapper, ptr: string) {
  await editBtn(w, ptr).trigger('click');
  return w.find(`[data-test="editor-${ptr}"]`);
}

const overlayAt = (ws: ConfigWorkspace, ptr: string) =>
  getAt(ws.draft.overlay.value, ptr);

/** The volt Select passes its options and value through to PrimeVue as attrs. */
const selectAttrs = (select: VueWrapper) =>
  select.vm.$attrs as {
    options: { label: string; value: unknown }[];
    modelValue: unknown;
  };

describe('effector actions on Effective → Summary', () => {
  beforeEach(() => resetAgentDrafts());

  it('renders the type, timings and every action field of an effector plugin', async () => {
    const { wrapper } = await mountCard('slack');
    const section = wrapper.find('[data-test="effector-slack"]');
    expect(section.exists()).toBe(true);
    expect(field(wrapper, '/plugins/slack/type').text()).toContain('effector');
    expect(
      field(wrapper, '/plugins/slack/reconcile_interval').text(),
    ).toContain('5m');
    expect(field(wrapper, '/plugins/slack/max_concurrency').text()).toContain(
      '2',
    );
    // Unset plugin-level fields are not shown.
    expect(field(wrapper, '/plugins/slack/apply_timeout').exists()).toBe(false);
    // Collector-only fields are not shown for an effector.
    expect(field(wrapper, '/plugins/slack/schedule').exists()).toBe(false);
    expect(field(wrapper, '/plugins/slack/policies').exists()).toBe(false);

    const notify = wrapper.find('[data-test="effector-action-notify"]');
    expect(notify.text()).toContain('Post to Slack');
    expect(field(wrapper, `${A}/effect`).text()).toContain('notify');
    expect(field(wrapper, `${A}/targets/include`).text()).toContain(
      'slack:#sec',
    );
    expect(field(wrapper, `${A}/targets/exclude`).text()).toContain(
      'slack:#ceo',
    );
    expect(field(wrapper, `${A}/rule_kinds`).text()).toContain('event');
    expect(field(wrapper, `${A}/on_clear`).text()).toContain('resolve');
    expect(field(wrapper, `${A}/publish_targets`).text()).toContain('yes');
    expect(field(wrapper, `${A}/params/locked`).text()).toContain(
      'on.repeated.text',
    );
    expect(field(wrapper, `${A}/params/defaults/text`).text()).toContain(
      'hello',
    );
    // Masked values stay masked; non-strings render as JSON.
    expect(field(wrapper, `${A}/config/token`).text()).toContain('••••');
    expect(field(wrapper, `${A}/config/retries`).text()).toContain('3');
    expect(field(wrapper, `${P}/rule_kinds`).text()).toContain(
      'all the plugin supports',
    );
  });

  it('renders a collector plugin exactly as before', async () => {
    const { wrapper } = await mountCard('local-ssh');
    expect(wrapper.find('[data-test^="effector-"]').exists()).toBe(false);
    expect(field(wrapper, '/plugins/local-ssh/schedule').exists()).toBe(true);
    expect(field(wrapper, '/plugins/local-ssh/policies').exists()).toBe(true);
    expect(field(wrapper, '/plugins/local-ssh/type').exists()).toBe(false);
  });

  it('greys an action the applied overlay removed, and can restore it', async () => {
    const overlay = { plugins: { slack: { actions: { page: null } } } };
    const { wrapper, ws } = await mountCard('slack', overlay);
    const page = wrapper.find('[data-test="effector-action-page"]');
    expect(page.classes()).toContain('opacity-60');
    expect(page.find('[data-test="action-removed"]').exists()).toBe(true);
    expect(page.text()).toContain('removed by overlay');
    // notify is now the only action: it cannot be removed.
    const notify = wrapper.find('[data-test="effector-action-notify"]');
    expect(
      notify.find('[data-test="remove-action"]').attributes('disabled'),
    ).toBeDefined();

    await page.find('[data-test="action-undo-removal"]').trigger('click');
    expect(overlayAt(ws, P)).toBeUndefined();
  });

  describe('allowed edits write the overlay merge patch', () => {
    it('removes an action (null), with Undo', async () => {
      const { wrapper, ws } = await mountCard('slack');
      const page = () => wrapper.find('[data-test="effector-action-page"]');
      await page().find('[data-test="remove-action"]').trigger('click');
      expect(overlayAt(ws, P)).toBeNull();
      expect(page().find('[data-test="action-pending-removal"]').exists()).toBe(
        true,
      );
      await page().find('[data-test="action-undo-removal"]').trigger('click');
      expect(ws.draft.isDirty.value).toBe(false);
    });

    it('removes an include pattern and adds an exclude pattern', async () => {
      const { wrapper, ws } = await mountCard('slack');
      let editor = await openEditor(wrapper, `${A}/targets/include`);
      expect(editor.find('[data-test="new-entry"]').exists()).toBe(false);
      await editor.find('[data-test="remove-entry"]').trigger('click');
      expect(overlayAt(ws, `${A}/targets/include`)).toEqual(['slack:#sec']);
      // The last pattern stays.
      expect(
        editor.find('[data-test="remove-entry"]').attributes('disabled'),
      ).toBeDefined();

      editor = await openEditor(wrapper, `${A}/targets/exclude`);
      expect(editor.find('[data-test="remove-entry"]').exists()).toBe(false);
      await editor.find('[data-test="new-entry"]').setValue('slack:#hr');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, `${A}/targets/exclude`)).toEqual([
        'slack:#ceo',
        'slack:#hr',
      ]);
    });

    it('narrows rule_kinds, turns publish_targets off and adds a locked param', async () => {
      const { wrapper, ws } = await mountCard('slack');
      let editor = await openEditor(wrapper, `${A}/rule_kinds`);
      await editor.findAll('[data-test="remove-entry"]')[1].trigger('click');
      expect(overlayAt(ws, `${A}/rule_kinds`)).toEqual(['state']);

      editor = await openEditor(wrapper, `${A}/publish_targets`);
      await editor.find('[data-test="publish-off"]').trigger('click');
      expect(overlayAt(ws, `${A}/publish_targets`)).toBe(false);

      editor = await openEditor(wrapper, `${A}/params/locked`);
      await editor.find('[data-test="new-entry"]').setValue('*');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, `${A}/params/locked`)).toEqual([
        'on.repeated.text',
        '*',
      ]);
    });

    it('edits data-only and unsafe scalars', async () => {
      const { wrapper, ws } = await mountCard('slack');
      let editor = await openEditor(wrapper, `${A}/description`);
      await editor.find('[data-test="scalar-input"]').setValue('Ping ops');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, `${A}/description`)).toBe('Ping ops');

      editor = await openEditor(wrapper, '/plugins/slack/reconcile_interval');
      await editor.find('[data-test="scalar-input"]').setValue('10m');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, '/plugins/slack/reconcile_interval')).toBe('10m');

      editor = await openEditor(wrapper, '/plugins/slack/max_concurrency');
      await editor.find('[data-test="scalar-input"]').setValue('x');
      expect(editor.find('[data-test="scalar-error"]').exists()).toBe(true);
      await editor.find('[data-test="scalar-input"]').setValue('8');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, '/plugins/slack/max_concurrency')).toBe(8);

      editor = await openEditor(wrapper, `${A}/on_clear`);
      await editor.findComponent(Select).vm.$emit('update:modelValue', 'none');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, `${A}/on_clear`)).toBe('none');
    });

    it.each([
      ['on_clear', "Plugin's default"],
      ['on_stale', 'Default (keep)'],
    ])('the %s default option writes null (R56)', async (key, label) => {
      const { wrapper, ws } = await mountCard('slack');
      const editor = await openEditor(wrapper, `${A}/${key}`);
      const select = editor.findComponent(Select);
      const opt = selectAttrs(select).options.find((o) => o.label === label)!;
      await select.vm.$emit('update:modelValue', opt.value);
      await editor.find('form').trigger('submit');
      expect(ws.draft.overlay.value).toEqual({
        plugins: { slack: { actions: { notify: { [key]: null } } } },
      });
    });

    it.each([
      ['on_clear', "Plugin's default"],
      ['on_stale', 'Default (keep)'],
    ])(
      'an overlay null at %s reopens on the default option, not "File value"',
      async (key, label) => {
        const { wrapper } = await mountCard('slack', {
          plugins: { slack: { actions: { notify: { [key]: null } } } },
        });
        const editor = await openEditor(wrapper, `${A}/${key}`);
        const { options, modelValue } = selectAttrs(
          editor.findComponent(Select),
        );
        const selected = options.find((o) => o.value === modelValue);
        expect(selected?.label).toBe(label);
      },
    );

    it('changes and removes action config keys and param defaults', async () => {
      const { wrapper, ws } = await mountCard('slack');
      let editor = await openEditor(wrapper, `${A}/config/channel`);
      await editor.find('[data-test="scalar-input"]').setValue('#sec');
      await editor.find('form').trigger('submit');
      expect(overlayAt(ws, `${A}/config/channel`)).toBe('#sec');

      editor = await openEditor(wrapper, `${A}/config/retries`);
      await editor.find('[data-test="remove-key"]').trigger('click');
      expect(overlayAt(ws, `${A}/config/retries`)).toBeNull();

      editor = await openEditor(wrapper, `${A}/params/defaults/text`);
      await editor.find('[data-test="scalar-remove"]').trigger('click');
      expect(overlayAt(ws, `${A}/params/defaults/text`)).toBeNull();
    });
  });

  it('locks the widening-only fields and offers no control for them', async () => {
    const { wrapper } = await mountCard('slack');
    for (const ptr of [
      '/plugins/slack/type',
      `${A}/effect`,
      // Off: only turning it on is left.
      `${P}/publish_targets`,
      // One include pattern: removing it is invalid, adding one forbidden.
      `${P}/targets/include`,
      // Empty rule_kinds (every kind): only adding kinds is left.
      `${P}/rule_kinds`,
    ]) {
      expect([ptr, field(wrapper, ptr).attributes('data-state')]).toEqual([
        ptr,
        'forbidden',
      ]);
      expect([ptr, editBtn(wrapper, ptr).exists()]).toEqual([ptr, false]);
      expect(
        field(wrapper, ptr).find('[data-test="field-forbidden"]').exists(),
      ).toBe(true);
    }
    expect(wrapper.text()).not.toMatch(/add action/i);
  });

  it('marks unsafe and non-overridable fields restricted on a mixed apply_safe / apply_all fleet', async () => {
    const { wrapper } = await mountCard('slack');
    const st = (ptr: string) => field(wrapper, ptr).attributes('data-state');
    expect(st(`${A}/description`)).toBe('editable');
    expect(st(`${A}/config/channel`)).toBe('editable');
    expect(st(`${A}/config/token`)).toBe('restricted');
    expect(st(`${A}/on_clear`)).toBe('restricted');
    expect(st(`${A}/params/defaults/text`)).toBe('restricted');
    expect(st(`${A}/params/locked`)).toBe('restricted');
  });
});
