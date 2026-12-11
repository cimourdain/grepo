/**
 * ESLint configuration (flat format) — see docs/en/contributing/code-patterns.md for the
 * project's coding-style rules this enforces. It lints the `.js`, `.cjs`, `.mjs`, `.ts` and `.vue`
 * files with the Vue 3 recommended rules and the TypeScript preset, Prettier's rule switch-offs
 * last. `__APP_VERSION__` and `__LOCAL_BUILD__` are defined by the builds (`vite.config.mts`).
 */
import js from '@eslint/js'
import eslintConfigPrettier from 'eslint-config-prettier'
import eslintPluginVue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import vueParser from 'vue-eslint-parser'

const buildGlobals = { __APP_VERSION__: 'readonly', __LOCAL_BUILD__: 'readonly' }

export default tseslint.config(
  { ignores: ['**/node_modules', '**/out', '**/dist', '**/.vitepress/cache', 'src/backend/target'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  eslintPluginVue.configs['flat/recommended'],
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.es2021, ...globals.node }
    },
    rules: {
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': 'allow-with-description' }],
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        {
          allowExpressions: true,
          allowTypedFunctionExpressions: true,
          allowHigherOrderFunctions: true,
          allowIIFEs: true
        }
      ],
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-empty-function': ['error', { allow: ['arrowFunctions'] }],
      '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'always' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-require-imports': 'error',
      '@typescript-eslint/no-unused-expressions': [
        'error',
        { allowShortCircuit: true, allowTaggedTemplates: true, allowTernary: true }
      ]
    }
  },
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
        parser: tseslint.parser,
        extraFileExtensions: ['.vue']
      },
      globals: buildGlobals
    }
  },
  {
    files: ['**/*.{js,cjs,mjs,ts,vue}'],
    languageOptions: { globals: buildGlobals }
  },
  {
    files: ['**/*.{js,cjs,mjs}'],
    rules: { '@typescript-eslint/explicit-function-return-type': 'off' }
  },
  eslintConfigPrettier
)
