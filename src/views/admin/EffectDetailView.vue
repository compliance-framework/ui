<template>
  <PageHeader>Effect instance</PageHeader>
  <PageSubHeader>
    One instance of an effect: an action applied to one target
  </PageSubHeader>

  <div class="mt-6 space-y-6">
    <div class="flex justify-end">
      <RouterLinkButton
        :to="{ name: 'admin-effect-detail', params: { id: ruleId } }"
        >Back to effect</RouterLinkButton
      >
    </div>
    <p v-if="loading" class="text-gray-500 dark:text-slate-400">
      Loading instance...
    </p>
    <p v-else-if="!effect" class="text-red-500">Error loading the instance.</p>
    <EffectDetail
      v-else
      :effect="effect"
      :history="history"
      :deliveries="deliveries"
      :history-error="historyError"
      :deliveries-error="deliveriesError"
      :can-redeliver="canRedeliver"
      :redelivering="redelivering"
      @redeliver="redeliver"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import PageHeader from '@/components/PageHeader.vue';
import PageSubHeader from '@/components/PageSubHeader.vue';
import RouterLinkButton from '@/components/RouterLinkButton.vue';
import EffectDetail from '@/components/effectors/EffectDetail.vue';
import { errorMessage, useEffects } from '@/composables/effectors';
import { usePermissions } from '@/composables/usePermissions';
import { ACTIONS, RESOURCES } from '@/constants/permissions';
import type {
  Effect,
  EffectDelivery,
  EffectHistoryEntry,
} from '@/types/effectors';

const route = useRoute();
const toast = useToast();
const { can } = usePermissions();
const canRedeliver = computed(() => can(RESOURCES.RULE, ACTIONS.UPDATE));

const { getEffect, getEffectHistory, getEffectDeliveries, redeliverEffect } =
  useEffects();

const ruleId = computed(() => String(route.params.id));
const effectId = computed(() => String(route.params.effectId));
const effect = shallowRef<Effect>();
const history = shallowRef<EffectHistoryEntry[]>([]);
const deliveries = shallowRef<EffectDelivery[]>([]);
const historyError = ref<string>();
const deliveriesError = ref<string>();
const loading = ref(true);
const redelivering = ref(false);

async function load() {
  try {
    effect.value = await getEffect(effectId.value);
  } catch {
    effect.value = undefined;
  }
  // History and deliveries are secondary: a failure shows in their section only.
  historyError.value = undefined;
  deliveriesError.value = undefined;
  history.value = await getEffectHistory(effectId.value).catch((error) => {
    historyError.value = errorMessage(error, 'Error loading the history.');
    return [];
  });
  deliveries.value = await getEffectDeliveries(effectId.value).catch(
    (error) => {
      deliveriesError.value = errorMessage(
        error,
        'Error loading the deliveries.',
      );
      return [];
    },
  );
}

onMounted(async () => {
  await load();
  loading.value = false;
});

async function redeliver() {
  redelivering.value = true;
  try {
    await redeliverEffect(effectId.value);
    toast.add({
      severity: 'success',
      summary: 'Redelivery queued',
      detail: 'A new generation with the same content goes to the effector.',
      life: 3000,
    });
    await load();
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: 'Redeliver failed',
      detail: errorMessage(error, 'Failed to redeliver the instance.'),
      life: 4000,
    });
  } finally {
    redelivering.value = false;
  }
}
</script>
