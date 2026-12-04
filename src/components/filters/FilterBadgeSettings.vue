<template>
  <section
    class="rounded-md border border-ccf-300 p-4 dark:border-slate-700"
    data-testid="filter-badge-settings"
  >
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h3 class="font-medium text-gray-900 dark:text-slate-200">
          Public badge
        </h3>
        <p class="mt-1 text-sm text-gray-600 dark:text-slate-400">
          An SVG image of this filter's compliance state, for a README or a
          status page. It shows the label and one state: passing, failing, no
          evidence or unknown. It never shows evidence, counts or the filter.
        </p>
      </div>
      <div class="shrink-0 text-right" data-testid="badge-preview">
        <img
          v-if="previewSrc"
          :src="previewSrc"
          alt="Badge preview"
          class="inline-block h-5"
          data-testid="badge-preview-image"
        />
        <span
          v-else-if="previewState === 'loading'"
          class="text-xs text-gray-500 dark:text-slate-400"
        >
          Loading preview…
        </span>
        <span
          v-else-if="previewState === 'failed'"
          class="text-xs text-gray-500 dark:text-slate-400"
          data-testid="badge-preview-error"
        >
          Could not load the preview.
          <button type="button" class="underline" @click="loadPreview">
            Retry
          </button>
        </span>
        <p
          v-if="previewSrc"
          class="mt-1 text-xs text-gray-500 dark:text-slate-400"
        >
          Saved settings, current state
        </p>
      </div>
    </div>

    <Message
      v-if="!canPublish"
      severity="secondary"
      class="mt-3"
      data-testid="badge-no-permission"
    >
      Only users allowed to publish filter badges can change these settings.
    </Message>

    <label
      class="mt-4 flex items-center gap-2 text-sm text-gray-800 dark:text-slate-300"
    >
      <input
        :checked="badge.enabled"
        type="checkbox"
        :disabled="!canPublish"
        data-testid="badge-enabled"
        @change="setEnabled(($event.target as HTMLInputElement).checked)"
      />
      Publish the badge at a public URL
    </label>

    <div class="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <label for="badge-label" class="inline-block pb-2 text-sm">
          Label
        </label>
        <FormInput
          id="badge-label"
          :model-value="badge.label"
          :disabled="!canPublish"
          data-testid="badge-label"
          @update:model-value="update({ label: String($event) })"
        />
        <p
          v-if="errors.label"
          class="mt-1 text-sm text-red-600 dark:text-red-400"
          data-testid="badge-label-error"
        >
          {{ errors.label }}
        </p>
      </div>
      <div>
        <label for="badge-slug" class="inline-block pb-2 text-sm">
          URL slug
        </label>
        <FormInput
          id="badge-slug"
          :model-value="badge.slug ?? ''"
          :disabled="!canPublish"
          :maxlength="BADGE_SLUG_MAX"
          placeholder="payments-service"
          data-testid="badge-slug"
          @update:model-value="setSlug(String($event))"
        />
        <p
          v-if="errors.slug"
          class="mt-1 text-sm text-red-600 dark:text-red-400"
          data-testid="badge-slug-error"
        >
          {{ errors.slug }}
        </p>
        <p v-else class="mt-1 text-xs text-gray-500 dark:text-slate-400">
          Slugs are public names, not secrets. A disabled badge keeps its slug.
        </p>
      </div>
    </div>

    <Message
      v-if="publishing"
      severity="info"
      class="mt-4"
      data-testid="badge-publishing"
    >
      When you save, anyone with the URL can see this badge.
    </Message>
    <Message
      v-if="unpublishing"
      severity="info"
      class="mt-4"
      data-testid="badge-unpublishing"
    >
      When you save, the badge URL stops working. The slug stays reserved, so
      publishing again restores the same URL.
    </Message>
    <Message
      v-if="releasingSlug && saved.enabled"
      severity="warn"
      class="mt-4"
      data-testid="badge-releasing-slug"
    >
      When you save,
      <code class="break-all">{{ savedUrl }}</code>
      stops working and does not redirect. Embeds that use it will break, and
      another filter can claim the slug.
    </Message>
    <Message
      v-else-if="releasingSlug"
      severity="info"
      class="mt-4"
      data-testid="badge-releasing-slug"
    >
      When you save, the reserved slug
      <code class="break-all">{{ saved.slug }}</code>
      is released, and another filter can claim it.
    </Message>

    <div
      v-if="savedUrl && saved.enabled"
      class="mt-4"
      data-testid="badge-embed"
    >
      <p class="pb-2 text-sm text-gray-800 dark:text-slate-300">
        Published
        <span v-if="dirty" class="text-gray-500 dark:text-slate-400">
          (the saved badge)
        </span>
      </p>
      <div class="flex flex-col gap-2">
        <div class="flex items-center gap-2">
          <code
            class="min-w-0 flex-1 truncate rounded bg-gray-100 px-2 py-1 text-xs dark:bg-slate-800"
            data-testid="badge-public-url"
            >{{ savedUrl }}</code
          >
          <SecondaryButton
            type="button"
            size="small"
            data-testid="badge-copy-url"
            @click="copy(savedUrl, 'URL')"
          >
            Copy URL
          </SecondaryButton>
        </div>
        <div class="flex items-center gap-2">
          <code
            class="min-w-0 flex-1 truncate rounded bg-gray-100 px-2 py-1 text-xs dark:bg-slate-800"
            data-testid="badge-markdown"
            >{{ savedMarkdown }}</code
          >
          <SecondaryButton
            type="button"
            size="small"
            data-testid="badge-copy-markdown"
            @click="copy(savedMarkdown, 'Markdown')"
          >
            Copy Markdown
          </SecondaryButton>
        </div>
      </div>
      <p class="mt-2 text-xs text-gray-500 dark:text-slate-400">
        Image proxies, such as GitHub's, may keep showing an old badge for a
        while after a change.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useToast } from 'primevue/usetoast';
import FormInput from '@/components/forms/FormInput.vue';
import Message from '@/volt/Message.vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import type { FilterBadge } from '@/stores/filters';
import { useAuthenticatedInstance } from '@/composables/axios';
import { usePermissions } from '@/composables/usePermissions';
import { RESOURCES, ACTIONS } from '@/constants/permissions';
import { useConfigStore } from '@/stores/config';
import {
  BADGE_SLUG_MAX,
  badgeMarkdown,
  filterBadgeErrors,
  normalizeFilterBadge,
  publicBadgeUrl,
  sameFilterBadge,
  suggestBadgeSlug,
} from '@/utils/filter-badge';

const props = defineProps<{
  filterId: string;
  /** The filter's name, to suggest a slug from. */
  filterName: string;
  /** The badge settings as stored, to describe what saving changes. */
  saved: FilterBadge;
}>();

const badge = defineModel<FilterBadge>({ required: true });

const toast = useToast();
const { can } = usePermissions();
const canPublish = computed(() => can(RESOURCES.FILTER, ACTIONS.PUBLISH));
// The preview needs filter:read (held, to be editing) and evidence:read.
const canPreview = computed(() => can(RESOURCES.EVIDENCE, ACTIONS.READ));

function update(patch: Partial<FilterBadge>) {
  badge.value = { ...badge.value, ...patch };
}

function setSlug(value: string) {
  update({ slug: value === '' ? null : value });
}

// The slug the Publish toggle filled in, so unticking it can take the suggestion back.
let suggestedSlug: string | null = null;

function setEnabled(enabled: boolean) {
  // Publishing needs a slug: offer one from the filter's name.
  if (enabled && badge.value.slug === null) {
    suggestedSlug = suggestBadgeSlug(props.filterName);
    update({ enabled, slug: suggestedSlug });
    return;
  }
  // Unticking takes back an unedited suggestion: a slug the user never chose would
  // otherwise be reserved on save. A suggestion only ever replaces an empty slug,
  // so the slug goes back to empty, not to the saved one the user may have cleared.
  if (
    !enabled &&
    suggestedSlug !== null &&
    badge.value.slug === suggestedSlug
  ) {
    suggestedSlug = null;
    update({ enabled, slug: null });
    return;
  }
  update({ enabled });
}

const errors = computed(() => filterBadgeErrors(badge.value));
const pending = computed(() => normalizeFilterBadge(badge.value));
const dirty = computed(() => !sameFilterBadge(badge.value, props.saved));

const publishing = computed(
  () => !props.saved.enabled && pending.value.enabled,
);
// Only when the slug is kept: otherwise the release note below applies.
const unpublishing = computed(
  () =>
    props.saved.enabled &&
    !pending.value.enabled &&
    pending.value.slug === props.saved.slug,
);
// Renaming or clearing a slug releases the old one.
const releasingSlug = computed(
  () => props.saved.slug !== null && pending.value.slug !== props.saved.slug,
);

const apiUrl = ref('');
onMounted(async () => {
  try {
    apiUrl.value = (await useConfigStore().getConfig()).API_URL ?? '';
  } catch (error) {
    console.error('Error reading the UI configuration:', error);
  }
});
const savedUrl = computed(() =>
  props.saved.slug ? publicBadgeUrl(apiUrl.value, props.saved.slug) : '',
);
const savedMarkdown = computed(() =>
  savedUrl.value ? badgeMarkdown(props.saved.label, savedUrl.value) : '',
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

// The authenticated preview renders the saved filter, published or not. Fetched as text:
// it is raw SVG, not the JSON envelope the default interceptors expect, and shown as a
// data URI in an <img>, where SVG cannot run scripts.
const api = useAuthenticatedInstance();
const previewSrc = ref('');
const previewState = ref<'idle' | 'loading' | 'failed'>('idle');
async function loadPreview() {
  const filterId = props.filterId;
  previewSrc.value = '';
  if (!canPreview.value) {
    previewState.value = 'idle';
    return;
  }
  previewState.value = 'loading';
  try {
    const response = await api.get<string>(
      `/api/filters/${encodeURIComponent(filterId)}/badge.svg`,
      { responseType: 'text' },
    );
    if (props.filterId !== filterId) return;
    previewSrc.value = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(response.data)}`;
    previewState.value = 'idle';
  } catch (error) {
    if (props.filterId !== filterId) return;
    console.error(
      `Error loading the badge preview of filter ${filterId}:`,
      error,
    );
    previewState.value = 'failed';
  }
}
watch(() => props.filterId, loadPreview, { immediate: true });
</script>
