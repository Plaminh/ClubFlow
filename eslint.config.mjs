import js from '@eslint/js';
import globals from 'globals';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import reactRefreshPlugin from 'eslint-plugin-react-refresh';

export default [
  // 1. Global Ignores
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '.vite/**',
      '.svelte-kit/**',
      'pgdata/**',
      'postgres-data/**',
      'client/dist/**',
      'server/uploads/**',
      'client/coverage/**',
      'server/coverage/**',
      // Static HTML UI reference package (browser demo scripts), not application code.
      'docs/reference/ui/assets/**',
    ],
  },

  // 2. Shared Baseline Rules
  {
    files: ['**/*.js', '**/*.jsx'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      'no-undef': 'error',
    },
  },

  // 3. Backend Configuration (database/ holds the migrations and seed modules the server runs)
  {
    files: ['server/**/*.js', 'database/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },

  // 3b. Repository Node tooling and the built-in PA#3 HTTP mock
  {
    files: ['tools/**/*.mjs', 'mock/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },

  // 4. Frontend Configuration
  {
    files: ['client/**/*.js', 'client/**/*.jsx'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
      'react-refresh': reactRefreshPlugin,
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactPlugin.configs['jsx-runtime'].rules,
      ...reactHooksPlugin.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'react/prop-types': 'off',
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
  },

  // 5. Backend Test Configuration
  {
    files: [
      'server/**/*.test.js',
      'server/**/*.test.jsx',
      'server/**/*.spec.js',
      'server/**/*.spec.jsx',
    ],
    languageOptions: {
      globals: {
        ...globals.node,
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        vi: 'readonly',
      },
    },
  },

  // 6. Frontend Test Configuration
  {
    files: [
      'client/**/*.test.js',
      'client/**/*.test.jsx',
      'client/**/*.spec.js',
      'client/**/*.spec.jsx',
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        vi: 'readonly',
      },
    },
  },
];
