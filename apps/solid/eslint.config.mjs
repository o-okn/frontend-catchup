// @ts-check
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['.output/', '.vinxi/', 'dist/']),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  {
    // ref={form} は Solid のコンパイラが代入に書き換えるので、ESLint からは代入のない変数に見える
    files: ['**/*.tsx'],
    rules: { 'no-unassigned-vars': 'off' },
  },
)
