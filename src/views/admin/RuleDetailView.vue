<template>
  <PageHeader>{{ rule?.name ?? 'Effect' }}</PageHeader>
  <PageSubHeader>{{
    rule?.description || 'An effect, its actions and instances'
  }}</PageSubHeader>

  <div class="mt-6 space-y-6">
    <p v-if="loading" class="text-gray-500 dark:text-slate-400">
      Loading effect...
    </p>
    <p v-else-if="loadFailed || !rule" class="text-red-500">
      Error loading the effect.
    </p>
    <template v-else>
      <div class="flex flex-wrap justify-end gap-2">
        <RouterLinkButton :to="{ name: 'admin-effects' }"
          >All effects</RouterLinkButton
        >
        <RouterLinkButton
          v-if="canUpdate"
          :to="{ name: 'admin-effect-edit', params: { id: rule.id } }"
          data-test="rule-edit"
        >
          Edit
        </RouterLinkButton>
      </div>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-3"
        >
          Trigger
        </h2>
        <dl class="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm mb-3">
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">Source</dt>
            <dd class="dark:text-slate-200">{{ rule.trigger.source }}</dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">For</dt>
            <dd class="dark:text-slate-200">{{ rule.trigger.for || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">Enabled</dt>
            <dd>
              <StatusTag
                :status="rule.enabled ? 'enabled' : 'disabled'"
                data-test="rule-enabled-status"
              />
            </dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">Updated</dt>
            <dd class="dark:text-slate-200">
              {{ formatDateTime(rule.updatedAt) }}
            </dd>
          </div>
        </dl>
        <span class="text-xs text-gray-500 dark:text-slate-400">When</span>
        <pre
          class="mt-1 whitespace-pre-wrap rounded bg-slate-50 dark:bg-slate-800 p-2 font-mono text-sm text-gray-800 dark:text-slate-200"
          data-test="rule-when"
          >{{ rule.trigger.when }}</pre>
      </PageCard>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-3"
        >
          Actions
        </h2>
        <RuleActionList
          :actions="actionDrafts"
          :effector-actions="effectorActions"
        />
      </PageCard>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-3"
        >
          Effect instances
        </h2>
        <EffectTable
          v-model:state="stateFilter"
          :effects="effects"
          :actions="rule.actions"
          :loading="effectsLoading"
          :error="effectsError"
        />
      </PageCard>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-3"
        >
          Recent expression errors
        </h2>
        <RuleErrors :errors="rule.errors ?? []" :actions="rule.actions" />
      </PageCard>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import PageHeader from '@/components/PageHeader.vue';
import PageSubHeader from '@/components/PageSubHeader.vue';
import PageCard from '@/components/PageCard.vue';
import RouterLinkButton from '@/components/RouterLinkButton.vue';
import RuleActionList from '@/components/effectors/RuleActionList.vue';
import RuleErrors from '@/components/effectors/RuleErrors.vue';
import EffectTable from '@/components/effectors/EffectTable.vue';
import StatusTag from '@/components/effectors/StatusTag.vue';
import { draftFromAction } from '@/components/effectors/drafts';
import { formatDateTime } from '@/components/effectors/format';
import {
  errorMessage,
  useEffectorActions,
  useEffects,
  useRules,
} from '@/composables/effectors';
import { usePermissions } from '@/composables/usePermissions';
import { ACTIONS, RESOURCES } from '@/constants/permissions';
import type { Effect, EffectorAction, Rule } from '@/types/effectors';

const route = useRoute();
const { can } = usePermissions();
const canUpdate = computed(() => can(RESOURCES.RULE, ACTIONS.UPDATE));

const { getRule } = useRules();
const { listRuleEffects } = useEffects();
const { listEffectorActions } = useEffectorActions();
// Their parameter schemas title the actions' values; without them the keys show.
const effectorActions = shallowRef<EffectorAction[]>([]);

const ruleId = computed(() => String(route.params.id));
const rule = shallowRef<Rule>();
const loading = ref(true);
const loadFailed = ref(false);
const effects = shallowRef<Effect[]>([]);
const effectsLoading = ref(false);
const effectsError = ref<string>();
const stateFilter = ref('');

const actionDrafts = computed(() =>
  (rule.value?.actions ?? []).map(draftFromAction),
);

async function loadEffects() {
  effectsLoading.value = true;
  effectsError.value = undefined;
  try {
    effects.value = await listRuleEffects(
      ruleId.value,
      stateFilter.value || undefined,
    );
  } catch (error) {
    effects.value = [];
    effectsError.value = errorMessage(error, 'Error loading the instances.');
  } finally {
    effectsLoading.value = false;
  }
}

watch(stateFilter, loadEffects);

onMounted(async () => {
  try {
    rule.value = await getRule(ruleId.value);
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
  if (rule.value) {
    await Promise.all([
      loadEffects(),
      listEffectorActions()
        .then((list) => {
          effectorActions.value = list;
        })
        .catch(() => undefined),
    ]);
  }
});
</script>
