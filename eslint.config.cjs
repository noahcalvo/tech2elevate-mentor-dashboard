const nextVitals = require('eslint-config-next/core-web-vitals')
const nextTypescript = require('eslint-config-next/typescript')
const prettier = require('eslint-config-prettier')
const testingLibrary = require('eslint-plugin-testing-library')

module.exports = [
  ...nextVitals,
  ...nextTypescript,
  prettier,
  { ignores: ['.agent-tmp/**', '.next/**', 'playwright-report/**'] },
  {
    plugins: { 'testing-library': testingLibrary },
    linterOptions: { reportUnusedDisableDirectives: 'warn' },
    rules: {
      'no-console': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react/no-unescaped-entities': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { varsIgnorePattern: '^_', args: 'none', ignoreRestSiblings: true },
      ],
    },
  },
]
