<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="filter ? `Public badge: ${filter.name}` : 'Public badge'"
    :draggable="false"
    class="w-full max-w-2xl"
  >
    <div v-if="badge" data-testid="badge-embed-dialog">
      <p class="text-sm text-gray-600 dark:text-slate-400">
        Anyone with this URL can see the badge. Add the Markdown to a README or
        a status page.
      </p>
      <img
        v-if="url"
        :src="url"
        :alt="`${badge.label} badge`"
        class="my-4 inline-block h-5"
        data-testid="badge-embed-dialog-image"
      />
      <FilterBadgeEmbed :label="badge.label" :slug="badge.slug!" />
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import Dialog from '@/volt/Dialog.vue';
import FilterBadgeEmbed from '@/components/filters/FilterBadgeEmbed.vue';
import { usePublicBadgeUrl } from '@/composables/usePublicBadgeUrl';
import type { Dashboard } from '@/stores/filters';

// The embed of a filter's published badge, as served anonymously.
const props = defineProps<{
  filter: Dashboard | null;
}>();

const visible = defineModel<boolean>('visible', { required: true });

const badge = computed(() => {
  const value = props.filter?.badge;
  return value?.enabled && value.slug ? value : null;
});
const url = usePublicBadgeUrl(() => badge.value?.slug ?? null);
</script>
