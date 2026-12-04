<template>
  <Dialog
    v-model:visible="visible"
    modal
    header="Edit Filter"
    :draggable="false"
    class="w-full max-w-2xl"
  >
    <FilterForm
      v-if="dashboard"
      :dashboard="dashboard"
      submit-label="Save"
      show-cancel
      @submit="submit"
      @cancel="visible = false"
    />
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from '@/volt/Dialog.vue';
import FilterForm from '@/views/dashboard/partials/FilterForm.vue';
import type { Dashboard, DashboardCreate } from '@/stores/filters.ts';
import { useDataApi } from '@/composables/axios';
import { useToast } from 'primevue/usetoast';
import { isAxiosError } from 'axios';
import { formatError } from '@/utils/error-formatting';

const visible = defineModel<boolean>('visible', { required: true });

const props = defineProps<{
  dashboard: Dashboard | null;
}>();

const emit = defineEmits<{
  saved: [];
}>();

const toast = useToast();

const { execute: updateDashboard } = useDataApi<Dashboard>(
  null,
  {
    method: 'PUT',
    // /api/filters is a camelCase API: no decamelizeKeys, or followSspScope and sspId
    // would go out kebab-cased.
  },
  { immediate: false },
);

async function submit(payload: DashboardCreate) {
  if (!props.dashboard?.id) {
    return;
  }
  try {
    await updateDashboard(`/api/filters/${props.dashboard.id}`, {
      data: payload,
    });
    visible.value = false;
    emit('saved');
    toast.add({
      severity: 'success',
      summary: 'Saved',
      detail: `Filter "${payload.name}" updated`,
      life: 3000,
    });
  } catch (error) {
    console.error(error);
    // A 403 already raised the global "Permission denied" toast.
    if (isAxiosError(error) && error.response?.status === 403) return;
    // 400 and 409 carry the API's reason, such as a badge slug already in use.
    const { detail } = formatError(error, {
      defaultDetail: 'Failed to update filter',
    });
    toast.add({
      severity: 'error',
      summary: 'Failed to update filter',
      detail,
      life: 5000,
    });
  }
}
</script>
