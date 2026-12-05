import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import RuleActionForm from '../RuleActionForm.vue';
import { emptyActionDraft, type RuleActionDraft } from '../drafts';
import {
  evidenceSource,
  githubAction,
  notifyChannel,
  notifyOwner,
  slackAction,
} from './fixtures';
import type { EffectorAction } from '@/types/effectors';

vi.mock('@/components/code-editor', async () => {
  const stub = await import('./codeEditorStub');
  const real =
    await import('@/components/code-editor/languages/cel-completion');
  return { CodeEditor: stub.CodeEditor, parseCelIssues: real.parseCelIssues };
});

function mountForm(
  draft: RuleActionDraft = emptyActionDraft(),
  errors = {},
  effectorActions: EffectorAction[] = [slackAction, githubAction],
) {
  const wrapper = mount(RuleActionForm, {
    props: {
      modelValue: draft,
      'onUpdate:modelValue': (v: RuleActionDraft) =>
        wrapper.setProps({ modelValue: v }),
      effectorActions,
      source: evidenceSource,
      errors,
    },
  });
  return wrapper;
}

const current = (w: ReturnType<typeof mountForm>) =>
  w.props('modelValue') as RuleActionDraft;

describe('RuleActionForm', () => {
  it('groups effector actions by agent and picks one', async () => {
    const wrapper = mountForm();
    const groups = wrapper.findAll('optgroup');
    expect(groups.map((g) => g.attributes('label'))).toEqual([
      'platform-github',
      'platform-notify',
    ]);
    expect(groups[0].text()).toContain(
      'apply-branch-baseline — remediate-apply (state) · offline',
    );
    await wrapper
      .find('[data-test="action-picker"]')
      .setValue('agent-notify::notify-platform');
    expect(current(wrapper)).toMatchObject({
      agent: 'agent-notify',
      action: 'notify-platform',
      agentName: 'platform-notify',
    });
    expect(wrapper.find('[data-test="action-details"]').text()).toContain(
      'slack-channel:#platform-*',
    );
    const hints = wrapper.find('[data-test="scheme-hints"]').text();
    expect(hints).toContain('slack-channel: channel name with #');
    expect(hints).toContain('Format: #[a-z0-9_-]+');
    expect(hints).toContain('e.g. slack-channel:#platform');
    expect(hints).toContain('only targets slack-channel:#platform-*');
  });

  it('validates a fixed identity against the value-pattern', async () => {
    const wrapper = mountForm({
      ...emptyActionDraft(),
      agent: 'agent-notify',
      action: 'notify-platform',
    });
    const input = wrapper.find('[data-test="target-value"]');
    expect(wrapper.find('[data-test="target-identity-error"]').exists()).toBe(
      false,
    );
    await input.setValue('platform');
    expect(current(wrapper).identity).toBe('slack-channel:platform');
    expect(
      wrapper.find('[data-test="target-identity-error"]').text(),
    ).toContain('must match #[a-z0-9_-]+ (channel name with #)');
    await input.setValue('#general');
    expect(
      wrapper.find('[data-test="target-identity-error"]').text(),
    ).toContain('only targets slack-channel:#platform-*');
    await input.setValue('#platform-alerts');
    expect(current(wrapper).identity).toBe('slack-channel:#platform-alerts');
    expect(wrapper.find('[data-test="target-identity-error"]').exists()).toBe(
      false,
    );
  });

  it('switches between a fixed identity and an expression', async () => {
    const wrapper = mountForm({
      ...emptyActionDraft(),
      agent: 'agent-notify',
      action: 'notify-platform',
    });
    await wrapper.find('[data-test="target-mode-expr"]').setValue(true);
    expect(current(wrapper).targetMode).toBe('expr');
    expect(wrapper.find('[data-test="target-identity"]').exists()).toBe(false);
    const editor = wrapper.find('[data-test="cel-editor"] textarea');
    expect(editor.exists()).toBe(true);
    await editor.setValue('"slack-channel:#" + subject.labels["team"]');
    expect(current(wrapper).expr).toContain('subject.labels');
    await wrapper.find('[data-test="target-mode-identity"]').setValue(true);
    expect(current(wrapper).targetMode).toBe('identity');
  });

  it('shows server errors and keeps an unregistered action selectable', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'gone',
        agentName: 'old-agent',
        action: 'notify',
        identity: 'slack-channel:#a',
      },
      { 'effector.action': 'old-agent has no effector action "notify"' },
    );
    await nextTick();
    expect(wrapper.text()).toContain('old-agent / notify (not registered)');
    expect(wrapper.text()).toContain('has no effector action');
  });

  it('narrows the scheme dropdown to the schemes the action accepts', async () => {
    const actions = [notifyChannel, notifyOwner];
    const wrapper = mountForm(emptyActionDraft(), {}, actions);
    // No action yet: a free-text identity.
    expect(wrapper.find('[data-test="target-identity"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="target-scheme"]').exists()).toBe(false);

    const picker = wrapper.find('[data-test="action-picker"]');
    await picker.setValue('agent-notify::notify-channel');
    const options = () =>
      wrapper
        .findAll('[data-test="target-scheme"] option')
        .map((o) => o.text());
    // The plugin declares three schemes; the action accepts one.
    expect(options()).toEqual(['slack-channel']);
    expect(
      wrapper.find('[data-test="target-value"]').attributes('placeholder'),
    ).toBe('#platform-alerts');
    await wrapper.find('[data-test="target-value"]').setValue('#ccf-alerts');
    expect(current(wrapper).identity).toBe('slack-channel:#ccf-alerts');
    expect(wrapper.find('[data-test="target-identity-error"]').exists()).toBe(
      false,
    );

    // Switching to an action that rejects the scheme resets the identity.
    await picker.setValue('agent-notify::notify-owner');
    expect(options()).toEqual(['slack-handle']);
    expect(current(wrapper).identity).toBe('');
    await wrapper.find('[data-test="target-value"]').setValue('alice');
    expect(current(wrapper).identity).toBe('slack-handle:alice');

    // Expression mode lists the accepted schemes as hints.
    await wrapper.find('[data-test="target-mode-expr"]').setValue(true);
    const hints = wrapper.find('[data-test="expr-scheme-hints"]').text();
    expect(hints).toContain('slack-handle:');
    expect(hints).not.toContain('slack-channel:');
    expect(hints).toContain('Allowed: slack-handle:*');
  });

  it('keeps a compatible identity and shows an unaccepted scheme as such', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-channel',
        identity: 'slack-user:U0123ABCDE',
      },
      {},
      [notifyChannel, notifyOwner],
    );
    await nextTick();
    expect(
      wrapper
        .findAll('[data-test="target-scheme"] option')
        .map((o) => o.text()),
    ).toEqual(['slack-user (not accepted)', 'slack-channel']);
    expect(
      wrapper.find('[data-test="target-identity-error"]').text(),
    ).toContain("doesn't accept the slack-user scheme (accepts slack-channel)");
    // Picking the accepted scheme starts the value over.
    await wrapper.find('[data-test="target-scheme"]').setValue('slack-channel');
    expect(current(wrapper).identity).toBe('');
  });

  it('keeps params on the same action and drops them on another', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-channel',
        params: { layout: 'short' },
      },
      {},
      [notifyChannel, notifyOwner],
    );
    const picker = wrapper.find('[data-test="action-picker"]');
    await picker.setValue('agent-notify::notify-channel');
    expect(current(wrapper).params).toEqual({ layout: 'short' });
    await picker.setValue('agent-notify::notify-owner');
    expect(current(wrapper).params).toEqual({});
  });
});
