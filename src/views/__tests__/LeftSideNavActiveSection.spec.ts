import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createRouter, createWebHistory } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import { useSidebarStore } from '@/stores/sidebar';
import LeftSideNav from '../LeftSideNav.vue';
import SideNavCategory from '@/components/navigation/SideNavCategory.vue';
import SideNavLink from '@/components/navigation/SideNavLink.vue';

// Every route name referenced by LeftSideNav.vue's nav config, plus two routes that are
// never registered as nav items anywhere but share a URL prefix with one that is
// ('catalog-create'/'catalog-view', siblings of 'catalog-list' under /catalogs) — the
// "New Catalog" button and a catalog detail deep link. A real router is used (rather than
// mocking vue-router) so route.matched/route.path changes on navigation are genuinely
// reactive, exercising LeftSideNav's active-section tracking end to end.
const routeNames = [
  'admin-agents',
  'admin-diagnostics',
  'admin-groups',
  'admin-import',
  'admin-parties',
  'admin-risk-templates',
  'admin-risks',
  'admin-roles',
  'admin-effects',
  'admin-ssp-templates',
  'admin-subject-templates',
  'assessment-plans',
  'assessment-results',
  'catalog-list',
  'compliance:index',
  'component-definitions',
  'control-links-list',
  'controls:index',
  'dashboards',
  'evidence:index',
  'inventory:index',
  'lineage',
  'logout',
  'my-tasks',
  'plan-of-action-and-milestones',
  'preferences',
  'profile-list',
  'risks:index',
  'system-security-plans',
  'system:evidence',
  'system:overview',
  'users-list',
  'workflow-instances:index',
  'workflow:index',
];

// Routes the real router marks `meta: { offNav: true }` (reached from the header).
const offNavRoutes = ['system-security-plans', 'preferences', 'my-tasks'];

// Nav routes whose real path matters to the tests below (path-prefix matching).
const realPaths: Record<string, string> = {
  'catalog-list': '/catalogs',
  'system:overview': '/system',
  'system:evidence': '/system/evidence',
  'admin-effects': '/admin/effects',
};

function createTestRouter() {
  return createRouter({
    history: createWebHistory(),
    routes: [
      ...routeNames.map((name) => ({
        // 'catalog-list' mirrors the real router's /catalogs path, since the whole point
        // of the tests below is exercising the path-prefix relationship with its siblings.
        path: realPaths[name] ?? `/${name.replace(':', '-')}`,
        name,
        component: { template: '<div />' },
        // Mirrors the real router: header destinations opt out of the sidebar highlight.
        meta: { offNav: offNavRoutes.includes(name) },
      })),
      // A Configure System tab other than Overview, never itself a nav item.
      {
        path: '/system/components',
        name: 'system:components',
        component: { template: '<div />' },
      },
      // An SSP editor page, reached from the SSP list rather than the sidebar.
      {
        path: '/system-security-plans/:id',
        name: 'system-security-plan-overview',
        component: { template: '<div />' },
      },
      // Flat siblings of 'catalog-list', not themselves nav items — matches the real
      // router's shape (/catalogs, /catalogs/:id, /catalogs/new).
      {
        path: '/catalogs/new',
        name: 'catalog-create',
        component: { template: '<div />' },
      },
      {
        path: '/catalogs/:id',
        name: 'catalog-view',
        component: { template: '<div />' },
      },
      // An effect instance page, under the "Effects" nav item's path.
      {
        path: '/admin/effects/:id/instances/:effectId',
        name: 'admin-effect-instance',
        component: { template: '<div />' },
      },
    ],
  });
}

function mountNav(router: ReturnType<typeof createTestRouter>) {
  const sidebarStore = useSidebarStore();
  sidebarStore.open = true;

  return mount(LeftSideNav, {
    global: {
      plugins: [router],
      directives: {
        tooltip: {
          mounted: () => undefined,
        },
      },
      stubs: {
        SideNav: {
          template: '<div><slot name="logo" /><slot /></div>',
        },
        SideNavLogo: {
          template: '<img alt="logo" />',
        },
      },
    },
  });
}

describe('LeftSideNav active-section persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    // Category open/closed state now persists to real localStorage (leftNavCategories
    // store), which outlives a fresh Pinia instance — clear it so tests stay isolated.
    localStorage.clear();
  });

  it('resolves the active section from the URL alone on a fresh load (hard refresh / deep link)', async () => {
    // 'catalog-list' (the nav item) has path /catalogs; 'catalog-view' (a detail page,
    // never itself a nav item) has path /catalogs/:id — simulating loading
    // http://localhost/catalogs/<uuid> directly, with no prior in-app navigation to
    // inherit state from.
    const router = createTestRouter();
    await router.push({ name: 'catalog-view', params: { id: 'some-uuid' } });
    await router.isReady();

    const wrapper = mountNav(router);

    const controlDefinitionsCategory = wrapper
      .findAllComponents(SideNavCategory)
      .find((category) => category.props('title') === 'Control Definitions');
    const catalogsLink = wrapper
      .findAllComponents(SideNavLink)
      .find(
        (link) =>
          (link.props('to') as { name?: string } | undefined)?.name ===
          'catalog-list',
      );

    expect(controlDefinitionsCategory?.props('active')).toBe(true);
    expect(controlDefinitionsCategory?.props('open')).toBe(true);
    expect(catalogsLink?.props('active')).toBe(true);
  });

  it('keeps the previous section highlighted through an unlisted route, and only switches once a genuinely different section is reached', async () => {
    const router = createTestRouter();
    await router.push({ name: 'catalog-list' }); // a child of Control Definitions
    await router.isReady();

    const wrapper = mountNav(router);

    const findCategory = (title: string) =>
      wrapper
        .findAllComponents(SideNavCategory)
        .find((category) => category.props('title') === title);
    const findChildLink = (routeName: string) =>
      wrapper
        .findAllComponents(SideNavLink)
        .find(
          (link) =>
            (link.props('to') as { name?: string } | undefined)?.name ===
            routeName,
        );

    expect(findCategory('Control Definitions')?.props('active')).toBe(true);
    expect(findChildLink('catalog-list')?.props('active')).toBe(true);

    // An in-page button (e.g. "New Catalog") pushes to a route that was never
    // registered as a nav child anywhere, one level down from the list page.
    await router.push({ name: 'catalog-create' });
    await wrapper.vm.$nextTick();

    expect(findCategory('Control Definitions')?.props('active')).toBe(true);
    expect(findCategory('Control Definitions')?.props('open')).toBe(true);
    expect(findChildLink('catalog-list')?.props('active')).toBe(true);

    // Only a route that genuinely belongs to a different nav entry moves the highlight —
    // at either level.
    await router.push({ name: 'workflow:index' });
    await wrapper.vm.$nextTick();

    expect(findCategory('Control Definitions')?.props('active')).toBe(false);
    expect(findChildLink('catalog-list')?.props('active')).toBe(false);
    expect(findCategory('Integrations')?.props('active')).toBe(true);
  });

  it('highlights Effects on an effect instance page', async () => {
    const router = createTestRouter();
    await router.push({
      name: 'admin-effect-instance',
      params: { id: 'r1', effectId: 'e1' },
    });
    await router.isReady();

    const wrapper = mountNav(router);
    const effects = wrapper
      .findAllComponents(SideNavLink)
      .find(
        (link) =>
          (link.props('to') as { name?: string } | undefined)?.name ===
          'admin-effects',
      );
    expect(effects?.props('active')).toBe(true);
    expect(
      wrapper
        .findAllComponents(SideNavCategory)
        .find((category) => category.props('title') === 'Integrations')
        ?.props('active'),
    ).toBe(true);
  });

  it('keeps Configure System highlighted on any of its tabs', async () => {
    const router = createTestRouter();
    await router.push({ name: 'system:components' });
    await router.isReady();

    const wrapper = mountNav(router);
    const findLink = (routeName: string) =>
      wrapper
        .findAllComponents(SideNavLink)
        .find(
          (link) =>
            (link.props('to') as { name?: string } | undefined)?.name ===
            routeName,
        );

    expect(findLink('system:overview')?.props('active')).toBe(true);
    expect(findLink('compliance:index')?.props('active')).toBe(false);
  });

  it("highlights This System's Evidence, not Configure System, on the scoped evidence page", async () => {
    const router = createTestRouter();
    await router.push({ name: 'system:evidence' });
    await router.isReady();

    const wrapper = mountNav(router);
    const findLink = (routeName: string) =>
      wrapper
        .findAllComponents(SideNavLink)
        .find(
          (link) =>
            (link.props('to') as { name?: string } | undefined)?.name ===
            routeName,
        );

    expect(findLink('system:evidence')?.props('active')).toBe(true);
    expect(findLink('system:overview')?.props('active')).toBe(false);
    expect(findLink('evidence:index')?.props('active')).toBe(false);
  });

  it.each([
    ['preferences', {}],
    ['my-tasks', {}],
    ['system-security-plans', {}],
    ['system-security-plan-overview', { id: 'some-uuid' }],
  ])(
    'clears the highlight on %s, which is reached from the header, not the sidebar',
    async (name, params) => {
      const router = createTestRouter();
      await router.push({ name: 'risks:index' });
      await router.isReady();

      const wrapper = mountNav(router);
      const findLink = (routeName: string) =>
        wrapper
          .findAllComponents(SideNavLink)
          .find(
            (link) =>
              (link.props('to') as { name?: string } | undefined)?.name ===
              routeName,
          );

      expect(findLink('risks:index')?.props('active')).toBe(true);

      await router.push({ name, params });
      await wrapper.vm.$nextTick();

      expect(findLink('risks:index')?.props('active')).toBe(false);
      expect(
        wrapper
          .findAllComponents(SideNavLink)
          .some((link) => link.props('active')),
      ).toBe(false);
    },
  );
});
