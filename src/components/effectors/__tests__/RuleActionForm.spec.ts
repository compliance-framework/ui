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
      'platform-github / apply-branch-baseline — remediate-apply · offline',
    );
    await wrapper
      .find('[data-test="action-picker"]')
      .setValue('agent-notify::notify-platform');
    expect(current(wrapper)).toMatchObject({
      agent: 'agent-notify',
      action: 'notify-platform',
      agentName: 'platform-notify',
    });
    const details = wrapper.find('[data-test="action-details"]').text();
    expect(details).toContain('slack-channel:#platform-*');
    expect(details).toContain('Agent platform-notify');
    expect(details).toContain('kind notify');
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
    expect(wrapper.find('[data-test="target-identity-error"]').text()).toBe(
      'Enter a slack-channel value (channel name with #), e.g. #platform.',
    );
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
    // The scheme's example (#platform-alerts) isn't one the action takes (#ccf-*): the
    // placeholder follows the action's include pattern.
    expect(
      wrapper.find('[data-test="target-value"]').attributes('placeholder'),
    ).toBe('#ccf-alerts');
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

  it('edits params with the schema form and prunes them on action change', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-owner',
        identity: 'slack-handle:alice',
      },
      {},
      [notifyChannel, notifyOwner],
    );
    const form = wrapper.find('[data-test="params-form"]');
    expect(form.exists()).toBe(true);
    expect(form.text()).toContain('Customise (0 set)');
    await wrapper.find('[data-test="params-toggle"]').trigger('click');
    await wrapper.find('[data-param-path="layout"] select').setValue('short');
    await wrapper
      .find('[data-test="params-panel-toggle-on.activated"]')
      .trigger('click');
    await wrapper
      .find('[data-param-path="on.activated.style"] select')
      .setValue('bad');
    expect(current(wrapper).params).toEqual({
      layout: 'short',
      on: { activated: { style: 'bad' } },
    });

    // notify-channel locks layout: switching drops it and shows the operator's value.
    await wrapper
      .find('[data-test="action-picker"]')
      .setValue('agent-notify::notify-channel');
    expect(current(wrapper).params).toEqual({
      on: { activated: { style: 'bad' } },
    });
    await wrapper.find('[data-test="params-toggle"]').trigger('click');
    expect(
      wrapper
        .find('[data-param-path="layout"] [data-test="param-locked"]')
        .text(),
    ).toContain('short');
  });

  it("shows the API's params errors on their fields", async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-owner',
        identity: 'slack-handle:alice',
        params: { on: { activated: { style: 'bad' } } },
      },
      { 'params.on.activated.style': 'nope' },
      [notifyChannel, notifyOwner],
    );
    await nextTick();
    expect(
      wrapper.find('[data-test="param-error-on.activated.style"]').text(),
    ).toBe('nope');
  });

  it('passes the rule kind and the repeat to the params form', async () => {
    const wrapper = mount(RuleActionForm, {
      props: {
        modelValue: {
          ...emptyActionDraft(),
          agent: 'agent-notify',
          action: 'notify-owner',
          identity: 'slack-handle:alice',
        },
        'onUpdate:modelValue': (v: RuleActionDraft) =>
          wrapper.setProps({ modelValue: v }),
        effectorActions: [notifyOwner],
        source: evidenceSource,
        ruleKind: 'state' as const,
      },
    });
    await wrapper.find('[data-test="params-toggle"]').trigger('click');
    const panel = (p: string) =>
      wrapper.find(`[data-test="params-panel-${p}"]`);
    expect(panel('on.occurred').exists()).toBe(false);
    expect(
      panel('on.repeated').find('[data-test="params-panel-summary"]').text(),
    ).toBe('Set Repeat to use this');
    await wrapper.find('input[data-test="action-repeat"]').setValue('24h');
    expect(current(wrapper).repeat).toBe('24h');
    expect(
      panel('on.repeated').find('[data-test="params-panel-summary"]').text(),
    ).toBe('Defaults');
  });

  it("drops a field's server error once it is edited", async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-platform',
        identity: 'slack-channel:#platform',
        delay: '1d',
      },
      { delay: 'too long for this action', target: 'no target' },
    );
    await nextTick();
    expect(wrapper.text()).toContain('too long for this action');
    expect(wrapper.find('[data-test="action-other-errors"]').text()).toBe(
      'target: no target',
    );
    await wrapper.find('[data-test="action-delay"]').setValue('2d');
    expect(wrapper.text()).not.toContain('too long for this action');
    // Its own check shows again.
    await wrapper.find('[data-test="action-delay"]').setValue('2 days');
    expect(wrapper.text()).toContain('Use a number and a unit');
    await wrapper.find('[data-test="target-value"]').setValue('#platform-a');
    expect(wrapper.find('[data-test="action-other-errors"]').exists()).toBe(
      false,
    );
    // A new server response shows its errors again.
    await wrapper.setProps({ errors: { delay: 'still too long' } });
    expect(wrapper.text()).toContain('still too long');
  });

  it('lists server errors without a field (params, target) in the form', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-platform',
        identity: 'slack-channel:#platform',
      },
      { params: 'invalid params', 'params.on.activated.title': 'bad template' },
    );
    await nextTick();
    const other = wrapper.find('[data-test="action-other-errors"]').text();
    expect(other).toBe('params: invalid params');
  });

  it("lands a template error on its parameter's field", async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-owner',
        identity: 'slack-handle:alice',
        params: { on: { activated: { title: '{{.Nope' } } },
      },
      {
        'params.on.activated.title': 'template: title:1: unclosed action',
      },
      [notifyChannel, notifyOwner],
    );
    await nextTick();
    expect(
      wrapper.find('[data-test="param-error-on.activated.title"]').text(),
    ).toBe('template: title:1: unclosed action');
  });

  it('checks a constant target expression like a fixed identity', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'agent-notify',
        action: 'notify-channel',
        targetMode: 'expr',
        expr: '"slack-channel:#random"',
      },
      {},
      [notifyChannel, notifyOwner],
    );
    await nextTick();
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain(
      'notify-channel only targets slack-channel:#ccf-*',
    );
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('["slack-channel:#ccf-alerts", \'slack-handle:bob\']');
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain(
      '"slack-handle:bob"',
    );
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('["slack-channel:#ccf-alerts"]');
    expect(wrapper.find('[data-test="cel-errors"]').exists()).toBe(false);
    // Anything else is only known when it runs.
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('"slack-channel:#" + subject.labels["team"]');
    expect(wrapper.find('[data-test="cel-errors"]').exists()).toBe(false);
  });
});
