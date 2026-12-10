/**
 * Machine-checks the architecture that TypeScript cannot see. ESLint blocks the obvious
 * spelling of a cross-module import (fast feedback in the editor); this file is the authority,
 * because it resolves real paths and sees cycles.
 */

/**
 * The module graph, as tiers. A module may import only from a STRICTLY LOWER tier. Same-tier
 * imports are forbidden too: if two modules need each other, one of them is on the wrong tier.
 *
 * Adding a module means putting its folder name in the tier it belongs to, deliberately.
 */
const MODULE_TIERS = [
  ['health', 'organizations'], // Tier 0: no dependencies
  ['identity'], //                Tier 1: people, memberships, login, sessions
  ['team', 'settings', 'customers', 'catalogue'], // Tier 2: read identity and organizations through their contracts
  ['leads'], //                  Tier 3: a lead belongs to a customer and a team member
  ['itineraries'], //            Tier 4: built from catalogue, leads and the plan
  ['bookings'], //               Tier 5: made from an approved itinerary
  ['notifications', 'dashboard', 'platform'], // Tier 6: read from the modules below (platform: the product owner's view of agencies)
];

const tierRules = MODULE_TIERS.map((tier, index) => {
  const below = MODULE_TIERS.slice(0, index).flat();
  return {
    name: `tier-${index}-${tier.join('-')}`,
    comment:
      `${tier.join(' and ')} may import only: ${below.join(', ') || '(no other module)'}. ` +
      'A sideways or upward import means the dependency is backwards, or the module is on the wrong tier.',
    severity: 'error',
    from: { path: `^src/modules/(${tier.join('|')})/` },
    to: {
      path: '^src/modules/[^/]+/',
      pathNot: [`^src/modules/$1/`, ...(below.length ? [`^src/modules/(${below.join('|')})/`] : [])],
    },
  };
});

module.exports = {
  options: {
    doNotFollow: { path: 'node_modules' },
    // Resolves the "@/" alias. Without it every aliased import is unresolvable and every rule
    // below would pass vacuously; `not-to-unresolvable` turns that failure into a loud one.
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: ['.ts', '.js', '.json'],
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
  forbidden: [
    ...tierRules,
    {
      name: 'not-to-unresolvable',
      comment: 'An import that resolves to nothing: a typo, or the alias is broken and no rule is checking.',
      severity: 'error',
      from: { path: '^src' },
      to: { couldNotResolve: true },
    },
    {
      name: 'no-circular',
      comment: 'A cycle between files surfaces as an undefined dependency while a container is built.',
      severity: 'error',
      from: { path: '^src' },
      to: { circular: true },
    },
    {
      name: 'module-internals-are-private',
      comment:
        "A module's layers, container and root files are private. Across modules, import only '<name>.public.ts'.",
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/[^/]+/',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/[^/]+\\.public\\.ts$'],
      },
    },
    {
      name: 'domain-imports-nothing-above-it',
      comment: 'domain/ is the innermost layer: entities, rules and ports. It cannot know Mongoose or Express exist.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/domain/' },
      to: { path: '^src/modules/[^/]+/(application|infrastructure|interface)/' },
    },
    {
      name: 'application-depends-on-ports-not-adapters',
      comment: 'A use case depends on the port in domain/, never on the adapter. Only the container names an adapter.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/application/', pathNot: '/testing/' },
      to: { path: '^src/modules/[^/]+/(infrastructure|interface)/' },
    },
    {
      name: 'interface-depends-on-ports-not-adapters',
      comment: 'Controllers and routers are handed what they need by the container.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/interface/' },
      to: { path: '^src/modules/[^/]+/infrastructure/' },
    },
    {
      name: 'shared-is-below-modules',
      comment: 'shared/ sits below every module. It must not import from one.',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'only-infrastructure-touches-mongoose',
      comment:
        'Mongoose belongs in infrastructure/ (and the shared tenant plugin). Use cases and domain see ports only.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/(domain|application|interface)/', pathNot: '/testing/' },
      to: { path: 'node_modules/mongoose/' },
    },
  ],
};
