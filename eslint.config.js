import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import unusedImports from 'eslint-plugin-unused-imports'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // Generated / vendored trees we never want to lint. `dist/` is the
  // Vite build output. `frontend/` is a copy of dist/ that `npm run
  // build` produces for Express to serve. `OyonR/` is the upstream
  // submodule-style copy; its lint posture is owned upstream. All
  // node_modules and coverage outputs are noise.
  globalIgnores([
    'dist/**',
    // Local scratch (gitignored): checked-out copies of the repo for Prova
    // verification runs live here, and linting them buried the real result
    // under ~1,100 errors that CI never sees.
    'tmp/**',
    'audit/**',
    'frontend/**',
    // The website's documentation is built by VitePress (website mode); its
    // output carries minified JavaScript bundles.
    'website/docs/**',
    'OyonR/**',
    // Byte-identical vendored copy of ~/Documents/Github/Pathoyon/rohy-pathology/src
    // (INTEGRATION.md "Copy the package"). Same posture as OyonR: lint is
    // owned upstream; rohy's gate on this folder is portability.test.js,
    // which IS rohy's and stays linted.
    'src/components/pathology/**/*.{js,jsx}',
    '!src/components/pathology/portability.test.js',
    // Byte-identical vendored copy of ~/Documents/Github/Radoyon/radoyon/src.
    // Same posture: lint is owned upstream, and rohy's gate on the folder is
    // its own portability.test.js, which stays linted.
    'src/components/pacs/**/*.{js,jsx}',
    '!src/components/pacs/portability.test.js',
    // Byte-identical vendored copy of ~/Documents/Github/ECG/src (cardoyon).
    // Same posture again: lint is owned upstream; the host-owned
    // portability.test.js is rohy's and stays linted.
    'src/components/ecg/**/*.{js,jsx}',
    '!src/components/ecg/portability.test.js',
    // Byte-identical vendored copy of ~/Github/Echoyon/src (echoyon), with
    // the same split: the package is linted upstream, rohy's gate here.
    'src/components/echo/**/*.{js,jsx}',
    '!src/components/echo/portability.test.js',
    // Vendored from Prova (prova.lacarm.com/widget/report.js and /widget/relay.mjs): the "Report a
    // problem" widget and its server relay. Lint is owned upstream; change them in the Prova repo.
    'src/vendor/prova-report.js',
    'server/lib/prova-relay.js',
    'coverage/**',
    'playwright-report/**',
    'playwright-report-*/**',
    'test-results-*/**',
    'test-results/**',
    'node_modules/**',
    '.vitest-cache/**',
    // VitePress build output + dep-optimizer cache. Gitignored, so a fresh
    // CI checkout never sees them, but a local `npm run docs:build` leaves
    // ~1,500 lines of bundled/minified JS behind that `eslint .` would
    // otherwise choke on — masking real lint errors under the noise.
    'docs/.vitepress/dist/**',
    'docs/.vitepress/cache/**',
  ]),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: {
      react,
      'unused-imports': unusedImports,
    },
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      // `react/jsx-uses-vars` + `react/jsx-uses-react` mark JSX-referenced
      // identifiers as used so the unused-imports auto-fix doesn't strip
      // `<Component />`-only imports or the React import on files using
      // the classic JSX transform. Without these rules every component
      // import looks dead to the analyzer.
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'error',
      // `unused-imports` splits the rule in two: `no-unused-imports`
      // gives us auto-fix removal of dead `import` declarations, while
      // `no-unused-vars` (the plugin's wrapper around eslint core) keeps
      // catching dead locals. We keep the same ignore-prefix convention
      // as before (^[A-Z_] for shouty consts that are intentional API).
      'no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': ['error', {
        vars: 'all',
        varsIgnorePattern: '^[A-Z_]',
        args: 'after-used',
        argsIgnorePattern: '^_',
      }],

      // The react-hooks v7 "react-compiler" subset describes patterns the
      // optimizing compiler can't auto-memoize. They're optimization
      // hints, not bugs — useful to surface in editor + CI summary, but
      // not gates on the build. Keep `rules-of-hooks` as an error since
      // that's a real React API contract violation.
      'react-hooks/set-state-in-effect':         'warn',
      'react-hooks/purity':                      'warn',
      'react-hooks/immutability':                'warn',
      'react-hooks/static-components':           'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/refs':                        'warn',
      // `react-refresh/only-export-components` flags non-component exports
      // from .jsx files. HMR optimization only — production builds don't
      // care. Worth warning on so we trend toward clean component files,
      // but not a CI gate.
      'react-refresh/only-export-components':    'warn',
      // Empty catch blocks are an idiomatic JS pattern for best-effort
      // operations that should silently fall back on failure
      // (JSON.parse from localStorage, optional analytics computation,
      // pause-may-already-be-paused video cleanup, etc.). If you want
      // real error handling, write it explicitly — the lint rule
      // doesn't relax for empty `catch (e)` either, only for `catch {}`.
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  // Server-side + build-config files run under Node, not the browser.
  // Without this block the default config (browser globals only) flags
  // every `process`, `__dirname`, `Buffer`, etc. as no-undef. These files
  // also never get hot-reloaded so the react-refresh rule has nothing to
  // say about them.
  {
    files: [
      'server/**/*.js',
      'scripts/**/*.js',
      'migrations/**/*.js',
      'bin/**/*.js',
      'kits/**/server/**/*.js',
      'deploy/**/*.{js,mjs}',
      'vite.config.js',
      'vitest.config.js',
      // Glob, not an exact name: playwright.smoke.config.js (the deployed
      // smoke) needs the same node globals, and so will the next one.
      'playwright*.config.js',
      'eslint.config.js',
      'postcss.config.js',
    ],
    languageOptions: {
      globals: { ...globals.node },
      sourceType: 'module',
    },
    rules: {
      'react-refresh/only-export-components': 'off',
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  // Test files run under vitest (jsdom for client, node for server).
  // They use node globals and don't need to follow the react-refresh
  // export rules because they're never live-reloaded.
  {
    files: [
      'tests/**/*.{js,jsx}',
      '**/*.test.{js,jsx}',
      'bench/**/*.{js,jsx}',
      'vitest.config.js',
      // Glob, not an exact name: playwright.smoke.config.js (the deployed
      // smoke) needs the same node globals, and so will the next one.
      'playwright*.config.js',
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.vitest,
      },
    },
    rules: {
      'react-refresh/only-export-components': 'off',
      'no-unused-vars': ['error', {
        varsIgnorePattern: '^_|^[A-Z_]',
        argsIgnorePattern: '^_',
      }],
    },
  },
  // Client addresses carry the base path an install is served under.
  // A root-relative '/api/…' or '/uploads/…' written out by hand works at '/'
  // and is a 404 on an install served at '/rohy/' — every slide was, until
  // rc.44. Build it with apiUrl()/baseUrl() (src/config/api.js), or call
  // apiFetch, which does. Relative './uploads/…' resolves under the base and
  // is fine.
  {
    files: ['src/**/*.{js,jsx}'],
    ignores: ['**/*.test.{js,jsx}', 'src/config/api.js'],
    rules: {
      'no-restricted-syntax': ['error',
        {
          selector: "Literal[value=/^\\/(api|uploads|oyon|standalone|avatars|docs)\\//]:not(CallExpression[callee.name=/^(apiUrl|baseUrl)$/] > Literal)",
          message: "A hand-written root address ('/api/…', '/uploads/…', '/oyon/…', …) ignores the base path. Use apiUrl()/baseUrl() from src/config/api.js, or apiFetch.",
        },
        {
          selector: "TemplateLiteral[quasis.0.value.raw=/^\\/(api|uploads|oyon|standalone|avatars|docs)\\//]:not(CallExpression[callee.name=/^(apiUrl|baseUrl)$/] > TemplateLiteral)",
          message: "A hand-written root address ('/api/…', '/uploads/…', '/oyon/…', …) ignores the base path. Use apiUrl()/baseUrl() from src/config/api.js, or apiFetch.",
        },
      ],
    },
  },
  // Playwright e2e fixtures use the `use` callback pattern from
  // @playwright/test (`async ({ ... }, use) => { ... await use(value) ... }`).
  // The react-hooks plugin misreads `use(...)` as a React Hook call; in
  // these files it never is. Scoping the rule off to `tests/e2e/**` only.
  {
    files: ['tests/e2e/**/*.{js,jsx}'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
    },
  },
])
