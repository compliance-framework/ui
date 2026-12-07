import { computed, onMounted, ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useConfigStore } from '@/stores/config';
import { publicBadgeUrl } from '@/utils/filter-badge';

/**
 * The anonymous badge URL for a slug, or '' without one. Until the UI configuration is
 * read, it uses the UI's own origin, as an empty API URL means.
 */
export function usePublicBadgeUrl(slug: MaybeRefOrGetter<string | null>) {
  const apiUrl = ref('');
  onMounted(async () => {
    try {
      apiUrl.value = (await useConfigStore().getConfig()).API_URL ?? '';
    } catch (error) {
      console.error('Error reading the UI configuration:', error);
    }
  });
  return computed(() => {
    const value = toValue(slug);
    return value ? publicBadgeUrl(apiUrl.value, value) : '';
  });
}
