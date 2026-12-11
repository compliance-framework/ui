<template>
  <PageHeader>Effects</PageHeader>
  <PageSubHeader>
    When a condition holds over a source's subjects, have effectors act on
    targets
  </PageSubHeader>

  <div class="mt-6 space-y-4">
    <div v-if="canCreate" class="flex justify-end">
      <RouterLinkButton
        :to="{ name: 'admin-effect-create' }"
        data-test="rule-create"
      >
        New effect
      </RouterLinkButton>
    </div>
    <RuleList
      :rules="rules"
      :loading="loading"
      :error="loadFailed"
      :can-update="canUpdate"
      :can-delete="canDelete"
      :busy-id="busyId"
      @toggle="onToggle"
      @delete="onDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import PageHeader from '@/components/PageHeader.vue';
import PageSubHeader from '@/components/PageSubHeader.vue';
import RouterLinkButton from '@/components/RouterLinkButton.vue';
import RuleList from '@/components/effectors/RuleList.vue';
import { useRules, errorMessage } from '@/composables/effectors';
import { usePermissions } from '@/composables/usePermissions';
import { ACTIONS, RESOURCES } from '@/constants/permissions';
import type { Rule } from '@/types/effectors';

const toast = useToast();
const confirm = useConfirm();
const { can } = usePermissions();
const canCreate = computed(() => can(RESOURCES.RULE, ACTIONS.CREATE));
const canUpdate = computed(() => can(RESOURCES.RULE, ACTIONS.UPDATE));
const canDelete = computed(() => can(RESOURCES.RULE, ACTIONS.DELETE));

const { listRules, setRuleEnabled, deleteRule } = useRules();
const rules = shallowRef<Rule[]>([]);
const loading = ref(true);
const loadFailed = ref(false);
const busyId = ref<string>();

async function load() {
  loading.value = true;
  loadFailed.value = false;
  try {
    rules.value = await listRules();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

async function applyEnabled(rule: Rule, enabled: boolean) {
  busyId.value = rule.id;
  try {
    await setRuleEnabled(rule.id, enabled);
    toast.add({
      severity: 'success',
      summary: enabled ? 'Effect enabled' : 'Effect disabled',
      detail: enabled
        ? `"${rule.name}" is evaluated again from scratch.`
        : `"${rule.name}" is disabled and its instances are cleared.`,
      life: 3000,
    });
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: 'Update failed',
      detail: errorMessage(error, 'Failed to change the effect.'),
      life: 4000,
    });
  } finally {
    busyId.value = undefined;
    await load();
  }
}

function onToggle(rule: Rule, enabled: boolean) {
  if (enabled) {
    void applyEnabled(rule, true);
    return;
  }
  // Accepting reloads once the change is saved; cancelling (or closing) reloads to put the
  // toggle back. One reload each: a second listRules would abort the first.
  let accepted = false;
  confirm.require({
    header: 'Disable effect',
    message: `Disable "${rule.name}"? Every active instance is cleared: blocks are lifted and notifications resolved.`,
    rejectProps: { label: 'Cancel', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Disable', severity: 'danger' },
    accept: () => {
      accepted = true;
      return applyEnabled(rule, false);
    },
    onHide: () => {
      if (!accepted) void load();
    },
  });
}

function onDelete(rule: Rule) {
  confirm.require({
    header: 'Delete effect',
    message: `Delete "${rule.name}"? Its instances are cleared. This can't be undone.`,
    rejectProps: { label: 'Cancel', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Delete', severity: 'danger' },
    accept: async () => {
      try {
        await deleteRule(rule.id);
        toast.add({
          severity: 'success',
          summary: 'Effect deleted',
          detail: `"${rule.name}" was deleted.`,
          life: 3000,
        });
      } catch (error) {
        toast.add({
          severity: 'error',
          summary: 'Delete failed',
          detail: errorMessage(error, 'Failed to delete the effect.'),
          life: 4000,
        });
      }
      await load();
    },
  });
}
</script>
