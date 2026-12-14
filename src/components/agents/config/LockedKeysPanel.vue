<template>
  <section
    class="rounded-md border border-ccf-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60"
    data-test="locked-keys"
  >
    <h4 class="mb-1 text-sm font-semibold text-gray-900 dark:text-slate-200">
      <i class="pi pi-lock mr-1 text-xs text-gray-400" />Set on the agent host
    </h4>
    <p class="mb-3 text-xs text-gray-500 dark:text-slate-400">
      {{ FORBIDDEN_TOOLTIP }}.
    </p>
    <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-2">
      <div
        v-for="row in rows"
        :key="row.key"
        class="flex items-start gap-2"
        data-state="forbidden"
        :data-test="`locked-${row.key}`"
      >
        <dt class="font-mono text-xs text-gray-400 dark:text-slate-500">
          <i
            v-tooltip.top="FORBIDDEN_TOOLTIP"
            role="img"
            tabindex="0"
            class="pi pi-lock mr-2 text-xs text-gray-400"
            :aria-label="FORBIDDEN_TOOLTIP"
            data-test="lock-icon"
          />{{ row.key }}
        </dt>
        <dd class="break-all text-gray-500 dark:text-slate-400">
          <template v-if="Array.isArray(row.value)">
            <span v-if="!row.value.length" class="text-gray-400">none</span>
            <span
              v-for="v in row.value"
              :key="v"
              class="mr-1 inline-block rounded bg-slate-200 px-1.5 font-mono text-xs dark:bg-slate-700"
              >{{ v }}</span
            >
          </template>
          <template v-else>{{ row.value }}</template>
        </dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
// R71 "forbidden" state: api.*, daemon, remote_config.* and effector.* are muted, locked and
// never get a pencil; they can only change on the agent host (file, environment or CLI, R30).
// The effector block is only needed when an effector plugin is enabled (API types.go), so its
// rows show only when the host's file sets it, with the API's defaults for unset fields.
import { computed } from 'vue';
import type { ConfigDoc, EffectorDoc } from '@/types/agent-config';
import { FORBIDDEN_TOOLTIP } from '@/utils/agent-config/field-access';

const props = defineProps<{ doc: ConfigDoc | null }>();

const show = (v: unknown, fallback = '—') =>
  v === undefined || v === null || v === '' ? fallback : String(v);

// api.auth.client_secret is never shown (only client_id).
const rows = computed(() => {
  const d = props.doc ?? {};
  const rc = d.remote_config ?? {};
  return [
    { key: 'api.url', value: show(d.api?.url) },
    { key: 'api.auth.client_id', value: show(d.api?.auth?.client_id) },
    { key: 'daemon', value: show(d.daemon) },
    // R29: an unset mode is report with API credentials, off without.
    {
      key: 'remote_config.mode',
      value: show(rc.mode, d.api?.auth?.client_id ? 'report' : 'off'),
    },
    {
      key: 'remote_config.poll_interval',
      value: show(rc.poll_interval, '60s'),
    },
    { key: 'remote_config.trusted_sources', value: rc.trusted_sources ?? [] },
    {
      key: 'remote_config.overridable_config_flags',
      value: rc.overridable_config_flags ?? [],
    },
    {
      key: 'remote_config.allow_local_sources',
      value: show(rc.allow_local_sources, 'false'),
    },
    ...(d.effector ? effectorRows(d.effector) : []),
  ];
});

function effectorRows(ef: EffectorDoc) {
  const df = ef.defaults ?? {};
  return [
    { key: 'effector.listen', value: show(ef.listen) },
    { key: 'effector.public_url', value: show(ef.public_url) },
    { key: 'effector.tls.cert', value: show(ef.tls?.cert) },
    { key: 'effector.stale_after', value: show(ef.stale_after, '15m') },
    { key: 'effector.defaults.on_stale', value: show(df.on_stale, 'keep') },
    {
      key: 'effector.defaults.reconcile_interval',
      value: show(df.reconcile_interval, '10m'),
    },
    {
      key: 'effector.defaults.targets_refresh',
      value: show(df.targets_refresh, '15m'),
    },
  ];
}
</script>
