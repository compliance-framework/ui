<template>
  <template v-if="importsLoading || backmatterLoading">
    <PageHeader>Loading profile controls...</PageHeader>
  </template>
  <template v-else>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8 py-3">
      <div class="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg">
        <div class="text-2xl font-bold text-blue-600 dark:text-blue-400">
          {{ importedCatalogsCount }}
        </div>
        <div class="text-sm text-blue-600 dark:text-blue-400">
          Imported Catalogs
        </div>
      </div>
      <div class="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg">
        <div class="text-2xl font-bold text-green-600 dark:text-green-400">
          {{ includedControlsCount }}
        </div>
        <div class="text-sm text-green-600 dark:text-green-400">
          Included Controls
        </div>
      </div>
      <div class="bg-purple-50 dark:bg-purple-900/20 p-4 rounded-lg">
        <div class="text-2xl font-bold text-purple-600 dark:text-purple-400">
          {{ excludedControlsCount }}
        </div>
        <div class="text-sm text-purple-600 dark:text-purple-400">
          Excluded Controls
        </div>
      </div>
    </div>
    <CollapsableGroup v-for="imp in imports" :key="imp.href">
      <template #header>
        <div
          class="py-4 px-4 bg-white dark:bg-slate-900 border border-ccf-300 dark:border-slate-700 flex flex-inline"
        >
          <span class="grow font-medium">
            {{ findResourceByHref(imp.href)?.title || 'No Title' }}</span
          >
          <PrimaryButton
            class="flex gap-2"
            @click="removeImport(imp)"
            :disabled="!can(RESOURCES.PROFILE, ACTIONS.UPDATE)"
            v-tooltip.top="{
              value: permissionTooltip(RESOURCES.PROFILE, ACTIONS.UPDATE),
              disabled: can(RESOURCES.PROFILE, ACTIONS.UPDATE),
            }"
            >Remove</PrimaryButton
          >
        </div>
      </template>
      <div
        class="px-4 py-4 bg-white dark:bg-slate-950 border border-ccf-300 dark:border-slate-700"
      >
        <p>Included Controls</p>
        <ProfileControlGroups
          :groups="imp.includeControls as ProfileSelectControlByID[]"
          :catalog="importedCatalogsByHref[imp.href]"
        />
        <hr class="my-4 border-ccf-300 dark:border-slate-700 border-dashed" />
        <p>Excluded Controls</p>
        <ProfileControlGroups
          :groups="imp.excludeControls as ProfileSelectControlByID[]"
          :catalog="importedCatalogsByHref[imp.href]"
        />
        <PrimaryButton
          class="mt-2"
          @click="save(toValue(imp))"
          :disabled="!can(RESOURCES.PROFILE, ACTIONS.UPDATE)"
          v-tooltip.top="{
            value: permissionTooltip(RESOURCES.PROFILE, ACTIONS.UPDATE),
            disabled: can(RESOURCES.PROFILE, ACTIONS.UPDATE),
          }"
          >Save</PrimaryButton
        >
      </div>
    </CollapsableGroup>
    <PrimaryButton
      class="mt-4"
      @click="openCatalogDialog()"
      :disabled="!can(RESOURCES.PROFILE, ACTIONS.UPDATE)"
      v-tooltip.top="{
        value: permissionTooltip(RESOURCES.PROFILE, ACTIONS.UPDATE),
        disabled: can(RESOURCES.PROFILE, ACTIONS.UPDATE),
      }"
      >Add Catalog Import</PrimaryButton
    >
    <CatalogImportDialog
      :visible="catalogDialogVisible"
      :importedCatalogs="importedCatalogsByUUID"
      @update:visible="catalogDialogVisible = $event"
      @import="addImport"
    />
  </template>
</template>

<script setup lang="ts">
import { type Import } from '@/oscal';
import type {
  BackMatterResource,
  BackMatter,
  ProfileSelectControlByID,
} from '@/oscal';
import { useRoute } from 'vue-router';
import { ref, computed, toValue, watch } from 'vue';
import CollapsableGroup from '@/components/CollapsableGroup.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import ProfileControlGroups from '@/components/profiles/ProfileControlGroups.vue';
import PageHeader from '@/components/PageHeader.vue';
import CatalogImportDialog from '@/components/profiles/CatalogImportDialog.vue';
import { useToast } from 'primevue/usetoast';
import { useConfirm } from 'primevue/useconfirm';
import { type Catalog } from '@/oscal';
import { useDataApi, decamelizeKeys } from '@/composables/axios';
import type { ErrorResponse, ErrorBody } from '@/stores/types';
import { type AxiosError } from 'axios';
import { usePermissions } from '@/composables/usePermissions';
import { RESOURCES, ACTIONS } from '@/constants/permissions';

const { can, permissionTooltip } = usePermissions();
const route = useRoute();
const toast = useToast();
const confirm = useConfirm();
const id = route.params.id as string;

const importedCatalogsByUUID = ref<{ [key: string]: string }>({});
const importedCatalogsByHref = ref<{ [key: string]: string }>({});

const {
  data: imports,
  isLoading: importsLoading,
  execute: loadImports,
} = useDataApi<Import[]>(
  `/api/oscal/profiles/${id}/imports`,
  {},
  { immediate: true },
);
const {
  data: backmatter,
  isLoading: backmatterLoading,
  execute: loadBackmatter,
} = useDataApi<BackMatter>(
  `/api/oscal/profiles/${id}/back-matter`,
  {},
  { immediate: true },
);
const { data: updatedImport, execute: updateImport } = useDataApi<Import>(
  null,
  { method: 'PUT', transformRequest: [decamelizeKeys] },
  { immediate: false },
);
const { execute: deleteImport } = useDataApi(
  null,
  { method: 'DELETE' },
  { immediate: false },
);
const { execute: addImportExecute } = useDataApi<Import>(
  null,
  { method: 'POST' },
  { immediate: false },
);

// The API leaves out empty lists, since an empty array is never valid OSCAL, but
// the control group editors add to these lists in place, so give them one to add to.
watch(
  imports,
  (list) => {
    for (const imp of list ?? []) {
      imp.includeControls ??= [];
      imp.excludeControls ??= [];
      for (const group of [...imp.includeControls, ...imp.excludeControls]) {
        group.withIds ??= [];
      }
    }
  },
  { immediate: true },
);

const catalogDialogVisible = ref(false);

const importedCatalogsCount = computed<number>(
  () => imports.value?.length ?? 0,
);
const includedControlsCount = computed<number>(
  () =>
    imports.value?.reduce(
      (acc, imp) =>
        acc +
        (imp.includeControls ?? []).reduce(
          (innerAcc, group) => innerAcc + (group.withIds?.length || 0),
          0,
        ),
      0,
    ) ?? 0,
);
const excludedControlsCount = computed<number>(
  () =>
    imports.value?.reduce(
      (acc, imp) =>
        acc +
        (imp.excludeControls ?? []).reduce(
          (innerAcc, group) => innerAcc + (group.withIds?.length || 0),
          0,
        ),
      0,
    ) ?? 0,
);

function findResourceByHref(href: string): BackMatterResource | undefined {
  const hrefUUID = href.startsWith('#') ? href.substring(1) : href;
  return backmatter.value?.resources.find(
    (resource) => resource.uuid === hrefUUID,
  );
}

async function save(imp: Import) {
  try {
    await updateImport(
      `/api/oscal/profiles/${id}/imports/${encodeURIComponent(imp.href)}`,
      { data: imp },
    );
    await loadImports();
    toast.add({
      severity: 'success',
      summary: 'Import saved successfully',
      detail: `Import ${findResourceByHref(updatedImport.value?.href ?? '')?.title || 'No Title'} has been updated.`,
      life: 3000,
    });
  } catch (error) {
    console.error('Error saving import:', error);
  }
}

// Imports point at back-matter resources, so the map can only be built once
// both have loaded, in whichever order they arrive.
watch([imports, backmatter], () => {
  importedCatalogsByUUID.value = {};
  importedCatalogsByHref.value = {};
  if (!imports.value) return;
  for (const imp of imports.value) {
    const resource = findResourceByHref(imp.href);
    if (resource) {
      for (const rlink of resource.rlinks ?? []) {
        if (
          rlink.mediaType === 'application/ccf+oscal+json' &&
          rlink.href.startsWith('#')
        ) {
          const uuid = rlink.href.substring(1, rlink.href.length);
          importedCatalogsByUUID.value[uuid] = imp.href;
          importedCatalogsByHref.value[imp.href] = uuid;
        }
      }
    }
  }
});

async function addImport(catalog: Catalog) {
  try {
    await addImportExecute(`/api/oscal/profiles/${id}/imports/add`, {
      data: {
        uuid: catalog.uuid,
        type: 'catalog',
      },
    });

    await loadBackmatter();
    await loadImports();

    toast.add({
      severity: 'success',
      summary: 'Catalog imported successfully',
      detail: `Catalog ${catalog.metadata.title} has been imported.`,
      life: 3000,
    });
    catalogDialogVisible.value = false;
  } catch (error) {
    const errorResponse = error as AxiosError<ErrorResponse<ErrorBody>>;
    toast.add({
      severity: 'error',
      summary: 'Error importing catalog',
      detail:
        errorResponse.response?.data.errors.body ||
        'An error occurred while importing the catalog.',
      life: 3000,
    });
  }
}

function removeImport(imp: Import) {
  confirm.require({
    message: `Are you sure you want to remove the import for ${findResourceByHref(imp.href)?.title || 'No Title'}?`,
    header: 'Confirm Removal',
    icon: 'pi pi-exclamation-triangle',
    rejectProps: {
      label: 'Cancel',
      severity: 'secondary',
    },
    acceptProps: {
      label: 'Remove',
      severity: 'danger',
    },
    accept: async () => {
      try {
        await deleteImport(
          `/api/oscal/profiles/${id}/imports/${encodeURIComponent(imp.href)}`,
        );
        toast.add({
          severity: 'success',
          summary: 'Import removed successfully',
          detail: `Import ${findResourceByHref(imp.href)?.title ?? imp.href} has been removed.`,
          life: 3000,
        });
        await loadBackmatter();
        await loadImports();
      } catch (error) {
        const errorResponse = error as AxiosError<ErrorResponse<ErrorBody>>;
        toast.add({
          severity: 'error',
          summary: 'Error removing import',
          detail:
            errorResponse?.response?.data?.errors.body ??
            'An error occurred while removing the import.',
          life: 3000,
        });
      }
    },
  });
}

function openCatalogDialog() {
  catalogDialogVisible.value = true;
}
</script>
