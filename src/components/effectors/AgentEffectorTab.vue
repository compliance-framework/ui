<template>
  <div class="pt-4 space-y-6" data-test="agent-effector-tab">
    <p v-if="loading" class="text-gray-500 dark:text-slate-400">
      Loading effector...
    </p>
    <p v-else-if="loadError" class="text-red-500" data-test="effector-error">
      {{ loadError }}
    </p>
    <p
      v-else-if="notFound"
      class="text-red-500"
      data-test="effector-agent-not-found"
    >
      Agent not found: it may have been deleted.
    </p>
    <template v-else>
      <section class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <h3 class="font-semibold text-gray-900 dark:text-slate-200">
              Webhook
            </h3>
            <StatusTag :status="status" data-test="effector-status" />
          </div>
          <SecondaryButton
            v-if="isAdmin && effector?.baseUrl"
            :disabled="resyncing"
            data-test="effector-resync"
            @click="doResync"
          >
            {{ resyncing ? 'Requesting...' : 'Resync' }}
          </SecondaryButton>
        </div>
        <p
          class="text-sm text-gray-600 dark:text-slate-400"
          data-test="effector-status-text"
        >
          {{ STATUS_TEXT[status] }}
        </p>
        <dl
          v-if="effector?.baseUrl"
          class="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm"
        >
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">
              Deliveries to
            </dt>
            <dd class="font-mono text-xs break-all dark:text-slate-200">
              {{ effector.webhookUrl || effector.baseUrl }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">Verified</dt>
            <dd class="dark:text-slate-200">
              {{ formatDateTime(effector.verifiedAt) }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500 dark:text-slate-400">
              Deliveries (24h)
            </dt>
            <dd class="dark:text-slate-200" data-test="effector-deliveries">
              {{ deliverySummary }}
            </dd>
          </div>
        </dl>

        <form
          v-if="isAdmin"
          class="flex flex-wrap items-start gap-2"
          data-test="effector-base-url-form"
          @submit.prevent="saveBaseUrl"
        >
          <div class="flex-1 min-w-[280px]">
            <label
              :for="`${uid}-base-url`"
              class="inline-block pb-1 text-sm dark:text-slate-300"
              >Base URL</label
            >
            <FormInput
              :id="`${uid}-base-url`"
              v-model="baseUrl"
              type="url"
              placeholder="https://agent-platform.acme.internal"
              :disabled="saving"
              data-test="effector-base-url"
            />
            <p
              v-if="baseUrlError"
              class="text-sm text-red-500 mt-1"
              data-test="effector-base-url-error"
            >
              {{ baseUrlError }}
            </p>
            <p v-else class="text-xs text-gray-500 dark:text-slate-400 mt-1">
              The API delivers to {base URL}/v1/webhook. Changing it resets the
              agent to pending-verify until it answers a challenge.
            </p>
          </div>
          <PrimaryButton
            type="submit"
            class="mt-6"
            :disabled="saving || !baseUrlChanged || !!clientBaseUrlError"
            data-test="effector-base-url-save"
          >
            {{ saving ? 'Saving...' : 'Save' }}
          </PrimaryButton>
        </form>
      </section>

      <section>
        <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
          Instances
        </h3>
        <p
          v-if="!effector?.instances.length"
          class="text-sm text-gray-500 dark:text-slate-400"
        >
          No instance has registered as an effector yet.
        </p>
        <table v-else class="w-full text-sm" data-test="effector-instances">
          <thead class="bg-gray-50 dark:bg-slate-800">
            <tr>
              <th class="text-left p-2 font-semibold">Instance</th>
              <th class="text-left p-2 font-semibold">Version</th>
              <th class="text-left p-2 font-semibold">Health</th>
              <th class="text-left p-2 font-semibold">Last heartbeat</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="i in effector.instances"
              :key="i.instanceId"
              class="border-t border-ccf-300 dark:border-slate-700"
            >
              <td class="p-2 font-mono text-xs" :title="i.instanceId">
                {{ shortId(i.instanceId) }}
              </td>
              <td class="p-2">{{ i.version || '—' }}</td>
              <td class="p-2">
                <StatusTag :status="i.fresh ? 'fresh' : 'stale'" />
              </td>
              <td class="p-2 text-xs text-gray-600 dark:text-slate-400">
                {{ formatAge(i.heartbeatAt ?? i.registeredAt) }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-1">
          Registered effector actions
        </h3>
        <p class="text-xs text-gray-500 dark:text-slate-400 mb-2">
          They come from the agent's configuration and can't be changed here.
        </p>
        <p
          v-if="!effector?.actions.length"
          class="text-sm text-gray-500 dark:text-slate-400"
        >
          No effector actions registered.
        </p>
        <div v-else class="overflow-x-auto">
          <table
            class="w-full min-w-[720px] text-sm"
            data-test="effector-actions"
          >
            <thead class="bg-gray-50 dark:bg-slate-800">
              <tr>
                <th class="text-left p-2 font-semibold">Action</th>
                <th class="text-left p-2 font-semibold">Plugin</th>
                <th class="text-left p-2 font-semibold">Effect</th>
                <th class="text-left p-2 font-semibold">Rule kinds</th>
                <th class="text-left p-2 font-semibold">Targets</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="a in effector.actions"
                :key="a.name"
                class="border-t border-ccf-300 dark:border-slate-700 align-top"
              >
                <td class="p-2">
                  <span class="font-medium dark:text-slate-200">{{
                    a.name
                  }}</span>
                  <StatusTag
                    v-if="!a.fresh"
                    status="stale"
                    label="offline"
                    class="ml-1"
                  />
                  <p
                    v-if="a.description"
                    class="text-xs text-gray-500 dark:text-slate-400"
                  >
                    {{ a.description }}
                  </p>
                </td>
                <td class="p-2 font-mono text-xs">{{ a.plugin }}</td>
                <td class="p-2">{{ a.effect }}</td>
                <td class="p-2">{{ a.ruleKinds.join(', ') }}</td>
                <td class="p-2 text-xs">
                  <code v-if="a.targets.include.length">{{
                    a.targets.include.join(', ')
                  }}</code>
                  <span v-if="a.targets.exclude.length" class="block">
                    except <code>{{ a.targets.exclude.join(', ') }}</code>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-1">
          Used by
        </h3>
        <p
          class="text-sm text-gray-600 dark:text-slate-400 mb-2"
          data-test="effector-used-by"
        >
          {{ usedBySummary }}
        </p>
        <ul v-if="effector?.usedBy.length" class="text-sm space-y-1">
          <li v-for="u in effector.usedBy" :key="u.ruleActionId">
            <!-- Linked to the rule once the rule routes land. -->
            <span class="font-medium" data-test="effector-used-by-rule">{{
              u.ruleName
            }}</span>
            <span class="text-gray-500 dark:text-slate-400">
              · {{ u.effectorAction }}</span
            >
            <StatusTag :status="u.status" class="ml-1" />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
// An agent's effector side: the webhook base URL and its verification status, instances
// (fresh or stale), the effector actions it registered, the rule actions using it, and a
// Resync button. Changes need admin:manage; reading needs agent:read.
import { computed, onMounted, ref, shallowRef, useId, watch } from 'vue';
import { useToast } from 'primevue/usetoast';
import FormInput from '@/components/forms/FormInput.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import StatusTag from './StatusTag.vue';
import { formatAge, formatDateTime, shortId } from './format';
import {
  errorMessage,
  fieldErrorsOf,
  useAgentEffector,
} from '@/composables/effectors';
import type { AgentEffector, AgentEffectorStatus } from '@/types/effectors';

const props = defineProps<{ agentId: string; isAdmin: boolean }>();

const STATUS_TEXT: Record<AgentEffectorStatus, string> = {
  'not-set':
    'No base URL is set, so nothing is delivered. Set one to use this agent as an effector.',
  'pending-verify':
    'Waiting for the agent to answer the verification challenge at its base URL. Nothing is delivered until it does.',
  ready: 'Verified: effects are delivered to this agent.',
  failing: 'Deliveries to this agent are failing.',
};

const uid = `agent-effector-${useId()}`;
const toast = useToast();
const { getAgentEffector, setBaseUrl, resync } = useAgentEffector();

const effector = shallowRef<AgentEffector>();
const loading = ref(true);
const loadError = ref<string>();
const notFound = ref(false);
const baseUrl = ref('');
const serverBaseUrlError = ref<string>();
const saving = ref(false);
const resyncing = ref(false);

const status = computed<AgentEffectorStatus>(
  () => effector.value?.status ?? 'not-set',
);

const baseUrlChanged = computed(
  () => baseUrl.value.trim() !== (effector.value?.baseUrl ?? ''),
);

const clientBaseUrlError = computed(() => {
  const v = baseUrl.value.trim();
  if (!v) return 'Enter the agent’s base URL.';
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return 'Enter a full URL, such as https://agent.example.com.';
  }
  if (url.protocol !== 'https:') return 'The base URL must use https.';
  if (url.search || url.hash)
    return 'The base URL can’t have a query or fragment.';
  return undefined;
});

const baseUrlError = computed(
  () =>
    serverBaseUrlError.value ??
    (baseUrlChanged.value && baseUrl.value
      ? clientBaseUrlError.value
      : undefined),
);

// The API's error is about the value it was given: editing the field clears it.
watch(baseUrl, () => {
  serverBaseUrlError.value = undefined;
});

const deliverySummary = computed(() => {
  const d = effector.value?.deliveries;
  if (!d || !d.attempts) return 'None';
  const pct = Math.round((d.delivered / d.attempts) * 1000) / 10;
  return `${pct}% delivered (${d.delivered} of ${d.attempts}${d.failed ? `, ${d.failed} failed` : ''})`;
});

const usedBySummary = computed(() => {
  const used = effector.value?.usedBy ?? [];
  if (!used.length) return 'No rule uses this agent.';
  const rules = new Set(used.map((u) => u.ruleId)).size;
  const degraded = used.filter((u) => u.status === 'degraded').length;
  return `${used.length} rule action(s) in ${rules} rule(s)${degraded ? ` (${degraded} degraded)` : ''}.`;
});

async function load() {
  loadError.value = undefined;
  try {
    const view = await getAgentEffector(props.agentId);
    notFound.value = view === null;
    effector.value = view ?? undefined;
    baseUrl.value = effector.value?.baseUrl ?? '';
  } catch (error) {
    loadError.value = errorMessage(error, 'Error loading the effector.');
  }
}

onMounted(async () => {
  await load();
  loading.value = false;
});

async function saveBaseUrl() {
  if (clientBaseUrlError.value) return;
  saving.value = true;
  serverBaseUrlError.value = undefined;
  try {
    const view = await setBaseUrl(props.agentId, baseUrl.value.trim());
    if (view) effector.value = view;
    else await load();
    baseUrl.value = effector.value?.baseUrl ?? baseUrl.value;
    toast.add({
      severity: 'success',
      summary: 'Base URL saved',
      detail: 'The agent is verified when it next registers or heartbeats.',
      life: 3000,
    });
  } catch (error) {
    const fields = fieldErrorsOf(error);
    serverBaseUrlError.value =
      fields?.['base-url'] ??
      (fields ? Object.values(fields).join('; ') : undefined) ??
      errorMessage(error, 'Failed to save the base URL.');
  } finally {
    saving.value = false;
  }
}

async function doResync() {
  resyncing.value = true;
  try {
    await resync(props.agentId);
    toast.add({
      severity: 'success',
      summary: 'Resync requested',
      detail: 'The agent resyncs all its effects on its next heartbeat.',
      life: 3000,
    });
    await load();
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: 'Resync failed',
      detail: errorMessage(error, 'Failed to request a resync.'),
      life: 4000,
    });
  } finally {
    resyncing.value = false;
  }
}
</script>
