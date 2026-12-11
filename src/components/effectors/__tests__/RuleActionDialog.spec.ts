import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrimeVue from 'primevue/config';
import PrimeDialog from 'primevue/dialog';
import RuleActionDialog from '../RuleActionDialog.vue';
import type { RuleActionDraft } from '../drafts';
import { evidenceSource, slackAction } from './fixtures';

const confirmRequire = vi.hoisted(() => vi.fn());
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire }),
}));
vi.mock('@/components/code-editor', async () => {
  const stub = await import('./codeEditorStub');
  const real =
    await import('@/components/code-editor/languages/cel-completion');
  return { CodeEditor: stub.CodeEditor, parseCelIssues: real.parseCelIssues };
});

const action: RuleActionDraft = {
  id: 'a1',
  agent: 'agent-notify',
  agentName: 'platform-notify',
  action: 'notify-platform',
  targetMode: 'expr',
  identity: '',
  expr: '"slack-channel:#platform"',
  delay: '',
  repeat: '',
  maxRepeats: null,
  params: {},
};

function mountDialog() {
  return mount(RuleActionDialog, {
    props: {
      visible: true,
      action,
      effectorActions: [slackAction],
      source: evidenceSource,
    },
    global: { plugins: [PrimeVue], stubs: { teleport: true } },
  });
}

/** Escape pressed in the target expression's CEL editor. */
async function escapeInEditor(wrapper: ReturnType<typeof mountDialog>) {
  await wrapper
    .find('[data-test="cel-editor"] textarea')
    .trigger('keydown', { key: 'Escape' });
}

beforeEach(() => confirmRequire.mockReset());

describe('RuleActionDialog', () => {
  it('handles Escape itself, not through the document', async () => {
    const wrapper = mountDialog();
    await flushPromises();
    const prime = wrapper.findAllComponents(PrimeDialog).at(-1)!;
    expect(prime.props('closeOnEscape')).toBe(false);
  });

  it('keeps Escape working after a click on non-focusable content', async () => {
    const wrapper = mountDialog();
    await flushPromises();
    // A focusable root takes focus from such a click instead of <body>.
    const root = wrapper.find('[data-test="action-dialog"]');
    expect(root.attributes('tabindex')).toBe('-1');
    await root.trigger('keydown', { key: 'Escape' });
    expect(confirmRequire).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
  });

  it('closes on Escape at once while the draft is unchanged', async () => {
    const wrapper = mountDialog();
    await flushPromises();
    await escapeInEditor(wrapper);
    expect(confirmRequire).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
  });

  it('asks before Escape or × discards a changed draft', async () => {
    const wrapper = mountDialog();
    await flushPromises();
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('"slack-channel:#ops"');
    await escapeInEditor(wrapper);
    // The × emits update:visible false from the Dialog.
    wrapper
      .findAllComponents(PrimeDialog)
      .at(-1)!
      .vm.$emit('update:visible', false);
    expect(confirmRequire).toHaveBeenCalledTimes(2);
    expect(confirmRequire.mock.calls[0][0]).toMatchObject({
      header: 'Discard action changes?',
    });
    expect(wrapper.emitted('update:visible')).toBeUndefined();
    // Keep editing (reject) leaves the dialog open; Discard (accept) closes it.
    confirmRequire.mock.calls[0][0].accept();
    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
  });

  it('closes on Cancel without asking', async () => {
    const wrapper = mountDialog();
    await flushPromises();
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('"slack-channel:#ops"');
    const cancel = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Cancel')!;
    await cancel.trigger('click');
    expect(confirmRequire).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
  });
});
