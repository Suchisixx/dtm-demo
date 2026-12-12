import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';

function downgradeErrorsToWarn(rulesObj = {}) {
  const out = {};
  for (const [k, v] of Object.entries(rulesObj)) {
    if (v === 'error' || v === 2) out[k] = 'warn';
    else if (Array.isArray(v) && (v[0] === 'error' || v[0] === 2)) out[k] = ['warn', ...v.slice(1)];
    else out[k] = v;
  }
  return out;
}

export default [
  {
    ignores: [
      '**/node_modules/**',
      'frontend/dist/**',
      'backend/public/**',
      'docs/**',
      '.agents/**',
      'shared/vietnam-divisions.json',
      'backend/fixtures/**',
      'backend/seeds/**',
    ],
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
    },
    rules: {
      ...downgradeErrorsToWarn(js.configs.recommended.rules),
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-empty': 'warn',
    },
  },
  {
    files: ['backend/**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Cấm backend import/require trực tiếp từ frontend/; chỉ cho phép import từ shared/.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.name='require'][arguments.0.value=/(^|[\\\\/])frontend([\\\\/]|$)/]",
          message:
            'Backend không được import/require trực tiếp từ frontend/. Hãy chuyển mã dùng chung sang shared/.',
        },
      ],
    },
  },
  ...pluginVue.configs['flat/recommended'].map((cfg) => ({
    ...cfg,
    ...(cfg.rules ? { rules: downgradeErrorsToWarn(cfg.rules) } : {}),
  })),
  {
    files: ['frontend/src/**/*.js', 'frontend/src/**/*.vue'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Cho phép frontend import từ shared/; cấm import từ backend/.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/backend/**', '../**/backend/**'],
              message:
                'Frontend không được import trực tiếp từ backend/. Hãy dùng API hoặc shared/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['shared/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  {
    files: [
      'e2e/**/*.js',
      'playwright.config.js',
      'playwright.visual.config.js',
      'eslint.config.mjs',
    ],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  prettierConfig,
];
