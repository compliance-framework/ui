<template>
  <!-- No v-else: the parent SystemView shows NoActiveSystem when no SSP is selected. -->
  <ExportOfferingsPanel v-if="sspId" :ssp-id="sspId" />
</template>

<script setup lang="ts">
import ExportOfferingsPanel from '@/components/system-security-plans/ExportOfferingsPanel.vue';
import { useActiveSspId } from '@/composables/useActiveSspId';

// The System tab's host: same panel as the SSP-editor route, but scoped to the *selected*
// SSP rather than a route param.
const sspId = useActiveSspId();
</script>
