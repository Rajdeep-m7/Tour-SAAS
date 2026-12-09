module.exports = {
  extends: [require.resolve('@toursaas/config/eslint.base.cjs')],
  overrides: [
    {
      // The editor-speed echo of the module boundary. `.dependency-cruiser.cjs` is the authority.
      files: ['src/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '@/modules/*/domain/*',
                  '@/modules/*/application/*',
                  '@/modules/*/infrastructure/*',
                  '@/modules/*/interface/*',
                  '@/modules/*/*.container*',
                ],
                message: "A module's internals are private. Import its '<name>.public' contract.",
              },
            ],
          },
        ],
      },
    },
    {
      // Composition roots build every container, and tests may reach inside what they test.
      files: ['src/container.ts', 'src/app.ts', 'src/server.ts', 'src/**/*.test.ts', 'src/**/testing/**'],
      rules: { 'no-restricted-imports': 'off' },
    },
  ],
};
