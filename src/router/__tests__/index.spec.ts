import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import router from '@/router';

describe('router', () => {
  it('redirects the root route to the canonical evidence route', () => {
    // So the initial landing page resolves as 'evidence:index' — the name LeftSideNav's
    // active-section tracking matches on — and "Evidence" is highlighted immediately,
    // rather than under a separate 'home' route name nothing in the nav matches.
    const home = router.getRoutes().find((route) => route.name === 'home');
    expect(home?.redirect).toEqual({ name: 'evidence:index' });
  });

  it('routes SSP creation to the create view', () => {
    const route = router
      .getRoutes()
      .find((route) => route.name === 'system-security-plans-create');
    const component = route?.components?.default;

    expect(route?.path).toBe('/system-security-plans/create');
    expect(typeof component).toBe('function');
  });

  it('keeps the import surface under the admin authenticated route pattern', () => {
    const route = router
      .getRoutes()
      .find((route) => route.name === 'admin-import');

    expect(route?.path).toBe('/admin/import');
    expect(route?.meta.requiresAuth).toBe(true);
    expect(route?.meta.requiresAdmin).toBeUndefined();
  });

  it('registers one dashboards drawer route for system components', () => {
    const routes = router
      .getRoutes()
      .filter((route) => route.name === 'system-component-dashboards');

    expect(routes).toHaveLength(1);
    expect(routes[0].path).toBe('/system/components/dashboards/:componentId');
    expect(
      router.resolve({
        name: 'system-component-dashboards',
        params: { componentId: 'component-1' },
      }).path,
    ).toBe('/system/components/dashboards/component-1');
  });

  it('gates admin routes on admin:manage so direct-URL access is blocked (BCH-1318)', () => {
    const groups = router.getRoutes().find((r) => r.name === 'admin-groups');
    expect(groups?.meta.permission).toEqual({
      resource: 'admin',
      action: 'manage',
    });

    // Non-admin OSCAL authoring routes are NOT route-gated (they rely on the
    // resource's own read/write hints, not admin:manage).
    const catalogCreate = router
      .getRoutes()
      .find((r) => r.name === 'catalog-create');
    expect(catalogCreate?.meta.permission).toBeUndefined();
  });

  it('gates the agents page on agent:read (agent remote config R40)', () => {
    const agents = router.getRoutes().find((r) => r.name === 'admin-agents');
    expect(agents?.meta.permission).toEqual({
      resource: 'agent',
      action: 'read',
    });
  });

  it('gates the effect pages on rule permissions (effectors)', () => {
    const permissionOf = (name: string) =>
      router.getRoutes().find((r) => r.name === name)?.meta.permission;
    expect(permissionOf('admin-effects')).toEqual({
      resource: 'rule',
      action: 'read',
    });
    expect(permissionOf('admin-effect-create')).toEqual({
      resource: 'rule',
      action: 'create',
    });
    expect(permissionOf('admin-effect-detail')).toEqual({
      resource: 'rule',
      action: 'read',
    });
    expect(permissionOf('admin-effect-edit')).toEqual({
      resource: 'rule',
      action: 'update',
    });
    expect(permissionOf('admin-effect-instance')).toEqual({
      resource: 'rule',
      action: 'read',
    });
    expect(
      router.resolve({
        name: 'admin-effect-instance',
        params: { id: 'r1', effectId: 'e1' },
      }).path,
    ).toBe('/admin/effects/r1/instances/e1');
  });

  it('redirects the old /admin/rules pages to the effect pages', async () => {
    // The app's routes without its auth guards (those are added to the app's instance).
    const plain = createRouter({
      history: createMemoryHistory(),
      routes: router.options.routes,
    });
    const cases: [string, string, Record<string, string>][] = [
      ['/admin/rules', 'admin-effects', {}],
      ['/admin/rules/new', 'admin-effect-create', {}],
      ['/admin/rules/r1', 'admin-effect-detail', { id: 'r1' }],
      ['/admin/rules/r1/edit', 'admin-effect-edit', { id: 'r1' }],
      [
        '/admin/rules/r1/effects/e1',
        'admin-effect-instance',
        { id: 'r1', effectId: 'e1' },
      ],
    ];
    for (const [from, name, params] of cases) {
      await plain.push(from);
      expect(plain.currentRoute.value.name).toBe(name);
      expect(plain.currentRoute.value.params).toEqual(params);
    }
  });

  it('registers the dashboard suggestions review route behind auth meta', () => {
    const route = router
      .getRoutes()
      .find((route) => route.name === 'dashboards.suggestions');

    expect(route?.path).toBe('/dashboards/suggestions/:sspId');
    expect(route?.meta.requiresAuth).toBe(true);
    expect(
      router.resolve({
        name: 'dashboards.suggestions',
        params: { sspId: 'ssp-1' },
      }).path,
    ).toBe('/dashboards/suggestions/ssp-1');
  });

  it('marks exactly the header destinations as off-nav, so LeftSideNav clears its highlight there', () => {
    // LeftSideNav reads meta.offNav to tell header destinations (system selector,
    // profile menu) apart from in-page links, which keep the sidebar highlight.
    const offNav = router
      .getRoutes()
      .filter((r) => r.meta.offNav)
      .map((r) => r.name)
      .sort();

    expect(offNav).toEqual([
      'my-tasks',
      'preferences',
      'system-security-plans',
    ]);
  });
});
