// @ts-check
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['test-results/', 'playwright-report/', 'blob-report/', 'perf-results/']),
  {
    files: ['**/*.{js,mjs,ts}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  {
    // .mjs は Node で直接動かすスクリプト（TypeScript の型がないので no-undef が効く）
    files: ['**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
)
