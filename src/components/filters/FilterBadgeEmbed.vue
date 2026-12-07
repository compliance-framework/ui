<template>
  <div>
    <div class="flex flex-col gap-2">
      <div class="flex items-center gap-2">
        <code
          class="min-w-0 flex-1 truncate rounded bg-gray-100 px-2 py-1 text-xs dark:bg-slate-800"
          data-testid="badge-public-url"
          >{{ url }}</code
        >
        <SecondaryButton
          type="button"
          size="small"
          data-testid="badge-copy-url"
          @click="copy(url, 'URL')"
        >
          Copy URL
        </SecondaryButton>
      </div>
      <div class="flex items-center gap-2">
        <code
          class="min-w-0 flex-1 truncate rounded bg-gray-100 px-2 py-1 text-xs dark:bg-slate-800"
          data-testid="badge-markdown"
          >{{ markdown }}</code
        >
        <SecondaryButton
          type="button"
          size="small"
          data-testid="badge-copy-markdown"
          @click="copy(markdown, 'Markdown')"
        >
          Copy Markdown
        </SecondaryButton>
      </div>
    </div>
    <p class="mt-2 text-xs text-gray-500 dark:text-slate-400">
      Image proxies, such as GitHub's, may keep showing an old badge for a while
      after a change.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useToast } from 'primevue/usetoast';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import { usePublicBadgeUrl } from '@/composables/usePublicBadgeUrl';
import { badgeMarkdown } from '@/utils/filter-badge';

// The public URL and README Markdown of a published badge, with copy buttons.
const props = defineProps<{
  label: string;
  slug: string;
}>();

const toast = useToast();

const url = usePublicBadgeUrl(() => props.slug);
const markdown = computed(() =>
  url.value ? badgeMarkdown(props.label, url.value) : '',
);

async function copy(text: string, what: string) {
  try {
    if (!navigator.clipboard) throw new Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(text);
    toast.add({
      severity: 'success',
      summary: 'Copied',
      detail: `Badge ${what} copied to the clipboard`,
      life: 2000,
    });
  } catch (error) {
    console.error(error);
    toast.add({
      severity: 'error',
      summary: 'Copy failed',
      detail: `Could not copy the badge ${what}`,
      life: 3000,
    });
  }
}
</script>
