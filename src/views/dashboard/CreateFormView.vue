<template>
  <PageHeader> New Evidence Filter </PageHeader>
  <PageCard class="mt-8 w-1/2">
    <FilterForm
      :initial-filter="initialFilter"
      :initial-ssp-id="initialSspId"
      @submit="submit"
    />
  </PageCard>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import PageHeader from '@/components/PageHeader.vue';
import PageCard from '@/components/PageCard.vue';
import FilterForm from '@/views/dashboard/partials/FilterForm.vue';
import type { Dashboard, DashboardCreate } from '@/stores/filters.ts';
import { serializeFilter } from '@/parsers/labelfilter.ts';
import { useDataApi } from '@/composables/axios';
import { useToast } from 'primevue/usetoast';
import { isAxiosError } from 'axios';
import { formatError } from '@/utils/error-formatting';

const router = useRouter();
const route = useRoute();
const toast = useToast();

const initialFilter = ref<string>((route.query['filter'] as string) ?? '');
// Set when the search was saved from This System > Evidence: pre-select that SSP and
// go back to that page afterwards.
const initialSspId =
  typeof route.query['sspId'] === 'string' ? route.query['sspId'] : null;

const { execute: createDashboard } = useDataApi<Dashboard>(
  '/api/filters',
  {
    method: 'POST',
    // /api/filters is a camelCase API: no decamelizeKeys, or followSspScope and sspId
    // would go out kebab-cased.
  },
  { immediate: false },
);

async function submit(payload: DashboardCreate) {
  let created: Dashboard | undefined;
  try {
    const response = await createDashboard({ data: payload });
    created = response?.data.value?.data;
  } catch (error) {
    console.error(error);
    // A 403 already raised the global "Permission denied" toast.
    if (isAxiosError(error) && error.response?.status === 403) return;
    // 400 and 409 carry the API's reason, such as a badge slug already in use.
    const { detail } = formatError(error, {
      defaultDetail: 'Failed to create filter',
    });
    toast.add({
      severity: 'error',
      summary: 'Failed to create filter',
      detail,
      life: 5000,
    });
    return;
  }
  // A published badge's URL and Markdown are shown on the filters list, which opens
  // them for the new filter (`badge` is read once and dropped from the URL).
  if (payload.badge?.enabled && created?.id) {
    return router.push({ name: 'dashboards', query: { badge: created.id } });
  }
  return router.push({
    name: initialSspId ? 'system:evidence' : 'evidence:index',
    query: { filter: serializeFilter(payload.filter) },
  });
}
</script>
