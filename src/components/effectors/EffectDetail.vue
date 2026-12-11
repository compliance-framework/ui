<template>
  <div class="space-y-6" data-test="effect-detail">
    <PageCard>
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 min-w-0">
          <h2
            class="text-lg font-semibold text-gray-900 dark:text-slate-200 font-mono break-all"
          >
            {{ effect.target }}
          </h2>
          <p class="text-sm text-gray-600 dark:text-slate-400">
            {{ effect.effectorAction }}
            <span v-if="documentEffect">
              · kind {{ documentEffect.action.effect }}</span
            >
            · effect
            {{ documentEffect?.rule.name ?? effect.ruleId }}
          </p>
        </div>
        <PrimaryButton
          v-if="canRedeliver"
          :disabled="redelivering"
          data-test="effect-redeliver"
          @click="emit('redeliver')"
        >
          {{ redelivering ? 'Redelivering...' : 'Redeliver' }}
        </PrimaryButton>
      </div>

      <dl class="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        <div>
          <dt class="text-xs text-gray-500 dark:text-slate-400">State</dt>
          <dd>
            <StatusTag :status="effect.state" />
            <p
              v-if="settledButFailed(effect)"
              class="mt-1 text-xs text-amber-700 dark:text-amber-400"
              data-test="effect-failed-report"
            >
              {{ failedReportNote(effect) }}
            </p>
          </dd>
        </div>
        <div>
          <dt class="text-xs text-gray-500 dark:text-slate-400">
            Last transition
          </dt>
          <dd class="dark:text-slate-200">{{ effect.transition || '—' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-gray-500 dark:text-slate-400">
            Generation (last reported)
          </dt>
          <dd class="dark:text-slate-200" data-test="effect-generations">
            {{ generationSummary(effect) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-gray-500 dark:text-slate-400">Repeats</dt>
          <dd class="dark:text-slate-200">{{ effect.repeatCount }}</dd>
        </div>
        <div>
          <dt class="text-xs text-gray-500 dark:text-slate-400">
            Active since
          </dt>
          <dd class="dark:text-slate-200">
            {{ formatDateTime(effect.activeSince) }}
          </dd>
        </div>
        <div>
          <dt
            class="text-xs text-gray-500 dark:text-slate-400"
            :title="HELD_HELP"
          >
            Held by the agent
          </dt>
          <dd class="dark:text-slate-200" data-test="effect-held">
            {{ effect.held ? 'Yes' : 'No' }}
            <span class="block text-xs text-gray-500 dark:text-slate-400">{{
              HELD_HELP
            }}</span>
          </dd>
        </div>
      </dl>
    </PageCard>

    <PageCard>
      <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
        Applied status
      </h3>
      <div
        v-if="effect.deliveryFailed"
        class="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm space-y-1 dark:border-red-900/60 dark:bg-red-900/20"
        data-test="effect-delivery-failed"
      >
        <p class="text-red-800 dark:text-red-300">
          The agent didn't get generation
          {{ effect.deliveryFailed.generation }}. It picks it up when it next
          starts{{
            canRedeliver
              ? ', or Redeliver sends it now.'
              : ', or when someone who can edit the effect redelivers it.'
          }}
        </p>
        <p class="text-gray-700 dark:text-slate-300">
          Delivery failed {{ formatAge(effect.deliveryFailed.at) }}:
          <span
            class="font-mono text-xs break-all"
            data-test="effect-delivery-failed-reason"
            >{{ effect.deliveryFailed.reason }}</span
          >
        </p>
      </div>
      <p
        v-if="!effect.applied"
        class="text-sm text-gray-500 dark:text-slate-400"
      >
        The effector hasn't reported on this instance yet.
      </p>
      <div v-else class="space-y-2 text-sm" data-test="effect-applied">
        <p>
          <StatusTag :status="effect.applied.status" />
          <span class="ml-2 text-gray-600 dark:text-slate-400"
            >for {{ formatAge(effect.applied.at).replace(' ago', '') }}</span
          >
        </p>
        <p
          v-if="effect.applied.message"
          class="text-gray-800 dark:text-slate-300"
        >
          {{ effect.applied.message }}
        </p>
        <ul v-if="effect.applied.links?.length" class="space-y-1">
          <li v-for="link in effect.applied.links" :key="link.href">
            <a
              :href="link.href"
              target="_blank"
              rel="noopener noreferrer"
              class="text-blue-700 dark:text-blue-300 hover:underline"
              data-test="effect-link"
              >{{ link.title || link.href }}</a
            >
            <span class="ml-1 text-xs text-gray-500">({{ link.rel }})</span>
          </li>
        </ul>
        <JsonBlock
          v-if="effect.applied.refs && Object.keys(effect.applied.refs).length"
          :value="effect.applied.refs"
          summary="Refs"
        />
      </div>
    </PageCard>

    <PageCard>
      <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
        Subjects ({{ subjects.length }})
      </h3>
      <p
        v-if="!subjects.length"
        class="text-sm text-gray-500 dark:text-slate-400"
      >
        No subject is behind this instance now.
      </p>
      <ul v-else class="divide-y divide-ccf-300 dark:divide-slate-700">
        <li
          v-for="s in subjects"
          :key="s.id"
          class="py-2 text-sm space-y-1"
          data-test="effect-subject"
        >
          <p>
            <RouterLink
              v-if="source === 'evidence'"
              :to="{ name: 'evidence:history', params: { uuid: s.id } }"
              class="text-blue-700 dark:text-blue-300 hover:underline"
              >{{ s.title || s.id }}</RouterLink
            >
            <a
              v-else-if="s.url"
              :href="s.url"
              class="text-blue-700 dark:text-blue-300 hover:underline"
              >{{ s.title || s.id }}</a
            >
            <span v-else class="dark:text-slate-200">{{
              s.title || s.id
            }}</span>
          </p>
          <p class="text-xs text-gray-500 dark:text-slate-400">
            Matched since {{ formatDateTime(s.matchedSince) }}
            <span v-if="s.enteredAt">
              · entered {{ formatDateTime(s.enteredAt) }}</span
            >
            <span v-else> · not counted yet (inside for or delay)</span>
          </p>
          <div v-if="labelsOf(s).length" class="flex flex-wrap gap-1">
            <span
              v-for="[k, v] in labelsOf(s)"
              :key="k"
              class="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-xs dark:text-slate-300"
              data-test="subject-label"
              >{{ k }}={{ v }}</span
            >
          </div>
          <JsonBlock
            v-if="s.document"
            :value="s.document"
            summary="Subject document"
          />
        </li>
      </ul>
    </PageCard>

    <PageCard>
      <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
        History (24h)
      </h3>
      <p
        v-if="historyError"
        class="text-sm text-red-500"
        data-test="effect-history-error"
      >
        {{ historyError }}
      </p>
      <p
        v-else-if="!history.length"
        class="text-sm text-gray-500 dark:text-slate-400"
      >
        No history in the last 24 hours.
      </p>
      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[640px] text-sm" data-test="effect-history">
          <thead class="bg-gray-50 dark:bg-slate-800">
            <tr>
              <th class="text-left p-2 font-semibold">Generation</th>
              <th class="text-left p-2 font-semibold">Transition</th>
              <th class="text-left p-2 font-semibold">State</th>
              <th class="text-left p-2 font-semibold">Subjects</th>
              <th class="text-left p-2 font-semibold">At</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="h in history"
              :key="h.generation"
              class="border-t border-ccf-300 dark:border-slate-700"
            >
              <td class="p-2">{{ h.generation }}</td>
              <td class="p-2">{{ h.transition }}</td>
              <td class="p-2"><StatusTag :status="h.state" /></td>
              <td class="p-2 text-xs text-gray-600 dark:text-slate-400">
                <span v-if="h.entered.length">+{{ h.entered.length }} </span>
                <span v-if="h.left.length">−{{ h.left.length }}</span>
                <span v-if="!h.entered.length && !h.left.length">—</span>
              </td>
              <td class="p-2 text-xs text-gray-600 dark:text-slate-400">
                {{ formatDateTime(h.at) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <PageCard>
      <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
        Deliveries (24h)
      </h3>
      <p
        v-if="deliveriesError"
        class="text-sm text-red-500"
        data-test="effect-deliveries-error"
      >
        {{ deliveriesError }}
      </p>
      <p
        v-else-if="!deliveries.length"
        class="text-sm text-gray-500 dark:text-slate-400"
      >
        No deliveries in the last 24 hours.
      </p>
      <div v-else class="overflow-x-auto">
        <table
          class="w-full min-w-[640px] text-sm"
          data-test="effect-deliveries"
        >
          <thead class="bg-gray-50 dark:bg-slate-800">
            <tr>
              <th class="text-left p-2 font-semibold">Generation</th>
              <th class="text-left p-2 font-semibold">Attempt</th>
              <th class="text-left p-2 font-semibold">Response</th>
              <th class="text-left p-2 font-semibold">Webhook</th>
              <th class="text-left p-2 font-semibold">At</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="d in deliveries"
              :key="`${d.webhookId}-${d.attempt}`"
              class="border-t border-ccf-300 dark:border-slate-700"
            >
              <td class="p-2">{{ d.generation }}</td>
              <td class="p-2">{{ d.attempt }}</td>
              <td class="p-2 text-xs">
                <StatusTag
                  v-if="d.statusCode"
                  :status="d.statusCode < 300 ? 'ok' : 'failed'"
                  :label="String(d.statusCode)"
                />
                <span v-if="d.error" class="ml-1 text-red-500">{{
                  d.error
                }}</span>
              </td>
              <td class="p-2 font-mono text-xs">{{ shortId(d.webhookId) }}</td>
              <td class="p-2 text-xs text-gray-600 dark:text-slate-400">
                {{ formatDateTime(d.at) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <PageCard v-if="effect.document">
      <JsonBlock
        :value="effect.document"
        summary="Instance document (as delivered now)"
      />
    </PageCard>
  </div>
</template>

<script setup lang="ts">
// One effect: its state and generations, a generation the agent didn't get (delivery
// failed), what the effector reported (status, message, links, refs), the subjects behind
// it, its history and deliveries over the last 24 hours.
// Subject labels are shown in full, including `_`-prefixed system labels. The effect
// document is kept verbatim (EFFECT_STOP_PATHS), so it shows as the effector receives it.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import PageCard from '@/components/PageCard.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import JsonBlock from './JsonBlock.vue';
import StatusTag from './StatusTag.vue';
import {
  failedReportNote,
  formatAge,
  formatDateTime,
  generationSummary,
  settledButFailed,
  shortId,
} from './format';
import { TOOLTIPS } from '@/config/tooltips';
import type {
  Effect,
  EffectDelivery,
  EffectHistoryEntry,
} from '@/types/effectors';

const HELD_HELP = TOOLTIPS['effect.instance.held'];

const props = withDefaults(
  defineProps<{
    effect: Effect;
    history?: EffectHistoryEntry[];
    deliveries?: EffectDelivery[];
    /** Why the history couldn't be loaded. */
    historyError?: string;
    /** Why the deliveries couldn't be loaded. */
    deliveriesError?: string;
    canRedeliver?: boolean;
    redelivering?: boolean;
  }>(),
  {
    history: () => [],
    deliveries: () => [],
    historyError: undefined,
    deliveriesError: undefined,
    canRedeliver: false,
    redelivering: false,
  },
);

const emit = defineEmits<{ redeliver: [] }>();

const documentEffect = computed(() => props.effect.document?.effect);
const source = computed(
  () => documentEffect.value?.trigger.source ?? 'evidence',
);

/** A subject behind the effect, with its title, URL and document. */
interface SubjectRow {
  id: string;
  title?: string;
  url?: string;
  document?: Record<string, unknown>;
  matchedSince: string;
  enteredAt?: string;
}

/** The effect's subjects, with title, URL and document from the effect document. */
const subjects = computed<SubjectRow[]>(() => {
  const docs = new Map(
    (documentEffect.value?.trigger.subjects ?? []).map((s) => [s.id, s]),
  );
  return props.effect.subjects.map((s) => {
    const doc = docs.get(s.id);
    return {
      id: s.id,
      title: doc?.title,
      url: doc?.url,
      document: doc?.document,
      matchedSince: s.matchedSince,
      enteredAt: s.enteredAt,
    };
  });
});

function labelsOf(s: SubjectRow): [string, string][] {
  const labels = s.document?.labels;
  if (!labels || typeof labels !== 'object') return [];
  return Object.entries(labels as Record<string, unknown>).map(([k, v]) => [
    k,
    String(v),
  ]);
}
</script>
