<template>
  <form @submit.prevent="submit">
    <div class="mb-4">
      <label class="inline-block pb-2">Name</label>
      <FormInput v-model="name" />
    </div>
    <div class="mb-4">
      <label class="inline-block pb-2">Result Filter</label>
      <FormInput v-model="filter" />
      <p
        v-if="showingBase && selectedSspId === props.dashboard?.sspId"
        class="mt-2 text-sm text-gray-600 dark:text-slate-400"
        data-testid="effective-filter"
      >
        Effective filter, with the scope:
        <code class="break-all">{{ effectiveFilter }}</code>
      </p>
    </div>
    <div class="mb-4">
      <label class="inline-block pb-2">Scope</label>
      <Select
        v-model="selectedSspId"
        :options="sspScopeOptions"
        optionLabel="label"
        optionValue="value"
        class="w-full"
      />
      <label
        v-if="followVisible"
        class="mt-2 flex items-center gap-2 text-sm text-gray-800 dark:text-slate-300"
      >
        <input
          v-model="followScope"
          type="checkbox"
          data-testid="follow-ssp-scope"
        />
        Follow this SSP's scope
      </label>
      <Message
        v-if="scopeCheck === 'failed'"
        severity="error"
        class="mt-2"
        data-testid="scope-error"
      >
        Could not read this SSP's scope, so the filter cannot follow it yet.
        <button
          type="button"
          class="underline"
          @click="checkScope(selectedSspId)"
        >
          Retry
        </button>
      </Message>
    </div>
    <div class="mb-4">
      <label class="inline-block pb-2">Controls</label>
      <MultiSelect
        v-model="selectedControls"
        :options="controls"
        filter
        dataKey="value"
        optionLabel="label"
        optionGroupLabel="label"
        optionGroupChildren="items"
        display="chip"
        placeholder="Select Controls"
        class="w-full"
        :class="
          disableControlSelection
            ? 'opacity-50 cursor-not-allowed bg-gray-100'
            : ''
        "
        :virtualScrollerOptions="{ itemSize: 44 }"
        :disabled="disableControlSelection"
      >
        <template #optiongroup="slotProps">
          <div class="flex items-center gap-2">
            <img
              :alt="slotProps.option.label"
              src="https://primefaces.org/cdn/primevue/images/flag/flag_placeholder.png"
              :class="`flag flag-${slotProps.option.code.toLowerCase()}`"
              style="width: 18px"
            />
            <div>{{ slotProps.option.label }}</div>
          </div>
        </template>
      </MultiSelect>
    </div>

    <div v-if="filterComponentLinkingEnabled" class="mb-4">
      <label class="inline-block pb-2">Components</label>
      <MultiSelect
        v-model="selectedComponents"
        :options="components"
        filter
        dataKey="value"
        optionLabel="label"
        optionGroupLabel="label"
        optionGroupChildren="items"
        display="chip"
        placeholder="Select Components"
        class="w-full"
        :class="
          disableComponentSelection
            ? 'opacity-50 cursor-not-allowed bg-gray-100'
            : ''
        "
        :virtualScrollerOptions="{ itemSize: 44 }"
        :disabled="disableComponentSelection"
      >
        <template #optiongroup="slotProps">
          <div class="flex items-center gap-2">
            <img
              :alt="slotProps.option.label"
              src="https://primefaces.org/cdn/primevue/images/flag/flag_placeholder.png"
              :class="`flag flag-${slotProps.option.code.toLowerCase()}`"
              style="width: 18px"
            />
            <div>{{ slotProps.option.label }}</div>
          </div>
        </template>
      </MultiSelect>
    </div>

    <Message
      v-if="publishedSelectionLocked"
      severity="info"
      class="mb-4"
      data-testid="published-selection-note"
    >
      This filter's badge is public. Only users allowed to publish filter badges
      can change its result filter, scope or scope following.
    </Message>

    <FilterBadgeSettings
      v-if="badge && savedBadge"
      v-model="badge"
      class="mb-4"
      :filter-id="props.dashboard?.id"
      :filter-name="name"
      :saved="savedBadge"
    />

    <div class="flex justify-end gap-2">
      <SecondaryButton v-if="showCancel" type="button" @click="emit('cancel')">
        Cancel
      </SecondaryButton>
      <PrimaryButton
        type="submit"
        :disabled="!canSubmit || scopeCheck !== 'done' || !badgeValid"
        v-tooltip.top="{
          value: permissionTooltip(RESOURCES.FILTER, permissionAction),
          disabled: canSubmit,
        }"
      >
        {{ submitLabel }}
      </PrimaryButton>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { FilterParser, serializeFilter } from '@/parsers/labelfilter.ts';
import type {
  Dashboard,
  DashboardCreate,
  FilterBadge,
} from '@/stores/filters.ts';
import FormInput from '@/components/forms/FormInput.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import MultiSelect from '@/volt/MultiSelect.vue';
import Select from '@/volt/Select.vue';
import Message from '@/volt/Message.vue';
import FilterBadgeSettings from '@/components/filters/FilterBadgeSettings.vue';
import type {
  Catalog,
  SystemSecurityPlan,
  Control,
  SystemComponent,
} from '@/oscal';
import { useAuthenticatedInstance, useDataApi } from '@/composables/axios';
import { sspHasScopeEntries } from '@/composables/useSspScope';
import { usePermissions } from '@/composables/usePermissions';
import { RESOURCES, ACTIONS } from '@/constants/permissions';
import { useConfigStore } from '@/stores/config';
import {
  DEFAULT_FILTER_BADGE,
  isFilterBadgeValid,
  normalizeFilterBadge,
  sameFilterBadge,
} from '@/utils/filter-badge';

const props = withDefaults(
  defineProps<{
    /** When provided, the form is prefilled for editing this dashboard. */
    dashboard?: Dashboard | null;
    /** Prefill the Result Filter input (create flow deep-links `?filter=`). */
    initialFilter?: string;
    /** Pre-select the SSP on create (This System > Evidence deep-links `?sspId=`). */
    initialSspId?: string | null;
    submitLabel?: string;
    showCancel?: boolean;
  }>(),
  {
    dashboard: null,
    initialFilter: '',
    initialSspId: null,
    submitLabel: 'Submit',
    showCancel: false,
  },
);

const emit = defineEmits<{
  submit: [payload: DashboardCreate];
  cancel: [];
}>();

const { can, permissionTooltip } = usePermissions();

const configStore = useConfigStore();
const filterComponentLinkingEnabled = computed(
  () => configStore.filterComponentLinkingEnabled,
);
onMounted(() => configStore.getConfig());

// Editing requires update, creating requires create.
const permissionAction = computed(() =>
  props.dashboard ? ACTIONS.UPDATE : ACTIONS.CREATE,
);
const canSubmit = computed(() => can(RESOURCES.FILTER, permissionAction.value));

// The badge settings to compare against: the defaults when creating, the stored ones
// when editing. An API without badges sends none, and then there are no settings.
const savedBadge: FilterBadge | null = props.dashboard
  ? (props.dashboard.badge ?? null)
  : DEFAULT_FILTER_BADGE;
const badge = ref<FilterBadge | null>(savedBadge ? { ...savedBadge } : null);
const badgeValid = computed(
  () => !badge.value || isFilterBadgeValid(badge.value),
);
// The API asks for filter:publish to change what a published badge selects.
const publishedSelectionLocked = computed(
  () =>
    !!props.dashboard?.badge?.enabled &&
    !can(RESOURCES.FILTER, ACTIONS.PUBLISH),
);

interface ControlOption {
  label: string;
  value: string;
}

interface ComponentOption {
  label: string;
  value: string;
}

interface SelectControl {
  label: string;
  code: string;
  items: ControlOption[];
}

interface SelectComponent {
  label: string;
  code: string;
  items: ComponentOption[];
}

// A filter that follows its SSP's scope is edited through its own expression
// (scopeBase); the stored filter is that AND the scope, shown read-only.
const followingBase = props.dashboard?.scopeBase ?? null;
const effectiveFilter = props.dashboard
  ? serializeFilter(props.dashboard.filter)
  : '';

const name = ref<string>(props.dashboard?.name ?? '');
const filter = ref<string>(
  props.dashboard
    ? serializeFilter(followingBase ?? props.dashboard.filter)
    : props.initialFilter,
);
const selectedSspId = ref<string | null>(
  props.dashboard ? (props.dashboard.sspId ?? null) : props.initialSspId,
);

// "Follow this SSP's scope": shown when the chosen SSP has scope entries (or the filter
// already follows that SSP's scope), on by default for new filters.
const followScope = ref<boolean>(props.dashboard ? !!followingBase : true);
const selectedSspHasScope = ref(false);
const followVisible = computed(
  () =>
    !!selectedSspId.value &&
    (selectedSspHasScope.value ||
      (!!followingBase && selectedSspId.value === props.dashboard?.sspId)),
);
// Until the SSP's scope is read, whether the filter may follow it is unknown, so the form
// cannot be submitted: saving then would silently drop following.
const scopeCheck = ref<'done' | 'loading' | 'failed'>('done');
const scopeApi = useAuthenticatedInstance();
async function checkScope(sspId: string | null) {
  selectedSspHasScope.value = false;
  scopeCheck.value = sspId ? 'loading' : 'done';
  if (!sspId) return;
  try {
    const hasScope = await sspHasScopeEntries(scopeApi, sspId);
    if (selectedSspId.value !== sspId) return;
    selectedSspHasScope.value = hasScope;
    scopeCheck.value = 'done';
  } catch (error) {
    if (selectedSspId.value !== sspId) return;
    console.error(`Error reading the scope of SSP ${sspId}:`, error);
    scopeCheck.value = 'failed';
  }
}
watch(selectedSspId, checkScope, { immediate: true });
// Whether the input holds the following filter's own expression. Once it stops following
// (unticked, or moved to another scope), the API keeps the effective filter, so show that.
const showingBase = computed(
  () => !!followingBase && followVisible.value && followScope.value,
);
watch(showingBase, (base) => {
  filter.value = serializeFilter(
    base ? followingBase! : props.dashboard!.filter,
  );
});
const selectedControls = ref<ControlOption[]>(
  (props.dashboard?.controls ?? []).map((control) => ({
    label: `${control.id} ${control.title}`,
    value: control.id,
  })),
);
const selectedComponents = ref<ComponentOption[]>(
  (props.dashboard?.components ?? []).map((component) => ({
    label: component.title,
    value: component.uuid,
  })),
);

const controls = ref<SelectControl[]>([]);
const components = ref<SelectComponent[]>([]);
const loadingControls = ref<boolean>(true);
const loadingComponents = ref<boolean>(true);
const disableControlSelection = computed(
  () => loadingControls.value || selectedComponents.value.length > 0,
);
const disableComponentSelection = computed(
  () => loadingComponents.value || selectedControls.value.length > 0,
);

const { data: catalogs } = useDataApi<Catalog[]>('/api/oscal/catalogs');
const { data: systemSecurityPlans } = useDataApi<SystemSecurityPlan[]>(
  '/api/oscal/system-security-plans',
);
const sspScopeOptions = computed(() => [
  { label: 'Global', value: null },
  ...(systemSecurityPlans.value ?? []).map((ssp) => ({
    label: ssp.metadata.title,
    value: ssp.uuid,
  })),
]);
const { execute: fetchFullCatalog } = useDataApi<Catalog>(null, null, {
  abortPrevious: false,
});
const { execute: fetchFullSystemSecurityPlan } = useDataApi<SystemSecurityPlan>(
  null,
  null,
  { abortPrevious: false },
);

watch(catalogs, buildControlList);
watch(systemSecurityPlans, buildComponentList);

async function buildControlList() {
  // Reset before rebuilding to avoid duplicates on re-runs
  controls.value = [];
  for (const catalog of catalogs.value || []) {
    try {
      const response = await fetchFullCatalog(
        `/api/oscal/catalogs/${catalog.uuid}/full`,
      );
      // useAxios execute() returns AxiosResponse; payload is in response.data.data
      const fullCatalog = response?.data.value?.data as Catalog | undefined;
      if (!fullCatalog) {
        continue;
      }
      const results = [] as SelectControl[];
      for (const group of fullCatalog.groups || []) {
        let controlList = [] as ControlOption[];
        if (group.controls) {
          group.controls.forEach((control) => {
            controlList = [...controlList, ...getControlSelectList(control)];
          });

          results.push({
            label: group.title,
            code: group.id,
            items: controlList,
          });
        }
      }
      controls.value = [...controls.value, ...results];
    } catch (error) {
      console.error(`Error fetching full catalog ${catalog.uuid}:`, error);
    }
  }
  loadingControls.value = false;
}

async function buildComponentList() {
  // Reset before rebuilding to avoid duplicates on re-runs
  components.value = [];
  for (const systemSecurityPlan of systemSecurityPlans.value || []) {
    try {
      const response = await fetchFullSystemSecurityPlan(
        `/api/oscal/system-security-plans/${systemSecurityPlan.uuid}/full`,
      );
      // useAxios execute() returns AxiosResponse; payload is in response.data.data
      const fullSystemSecurityPlan = response?.data.value?.data as
        SystemSecurityPlan | undefined;
      if (!fullSystemSecurityPlan) {
        continue;
      }
      const results = [] as SelectComponent[];
      let componentList = [] as ComponentOption[];
      if (fullSystemSecurityPlan.systemImplementation.components) {
        fullSystemSecurityPlan.systemImplementation.components.forEach(
          (component) => {
            componentList = [
              ...componentList,
              ...getComponentSelectList(component),
            ];
          },
        );

        results.push({
          label: systemSecurityPlan.metadata.title,
          code: systemSecurityPlan.uuid,
          items: componentList,
        });
      }

      components.value = [...components.value, ...results];
    } catch (error) {
      console.error(
        `Error fetching full systemSecurityPlan ${systemSecurityPlan.uuid}:`,
        error,
      );
    }
  }
  loadingComponents.value = false;
}

function getControlSelectList(control: Control): ControlOption[] {
  let results = [] as ControlOption[];

  if (control.controls) {
    control.controls.forEach((cont) => {
      let subResults = [] as ControlOption[];
      if (cont.controls && cont.controls.length > 0) {
        subResults = getControlSelectList(cont);
      }
      results.push({
        label: cont.id + ' ' + cont.title,
        value: cont.id,
      });
      results = [...results, ...subResults];
    });
  } else {
    results.push({
      label: control.id + ' ' + control.title,
      value: control.id,
    });
  }

  return results;
}

function getComponentSelectList(component: SystemComponent): ComponentOption[] {
  return [
    {
      label: component.title,
      value: component.uuid,
    },
  ];
}

// A supplied badge replaces the stored settings, so it is sent whole. Unchanged settings
// (the defaults, on create) are left out: they need no filter:publish, and leaving them
// out keeps them.
function badgePayload(): Pick<DashboardCreate, 'badge'> {
  if (!badge.value || !savedBadge || sameFilterBadge(badge.value, savedBadge)) {
    return { badge: undefined };
  }
  return { badge: normalizeFilterBadge(badge.value) };
}

function submit() {
  if (scopeCheck.value !== 'done' || !badgeValid.value) return;
  const controlIds = selectedControls.value.map((control) => control.value);
  const componentIds = selectedComponents.value.map(
    (component) => component.value,
  );
  try {
    const parsedFilter = new FilterParser(filter.value).parse();
    // followSspScope: true makes the filter follow; false is only sent to stop a filter
    // that follows today, since the API keeps the effective filter when it is false.
    const follow = followVisible.value && followScope.value;
    emit('submit', {
      ...(props.dashboard ?? {}),
      name: name.value,
      sspId: selectedSspId.value,
      filter: parsedFilter,
      controls: controlIds,
      components: componentIds,
      ...(follow || followingBase ? { followSspScope: follow } : {}),
      ...badgePayload(),
    });
  } catch (error) {
    console.error(error);
  }
}
</script>
