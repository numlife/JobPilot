import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.output/**',
      '**/.wxt/**',
      '**/dist/**',
      'release/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/packages/shared/schema/**',
      'apps/ai-service/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.webextensions,
      },
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      'no-console': 'error',
      'no-undef': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.config.ts', 'e2e/**/*.ts', '**/scripts/**/*.{mjs,ts}', '**/tests/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['apps/extension/src/infra/logging/logger.ts'],
    rules: {
      'no-console': 'off',
    },
  },
);
