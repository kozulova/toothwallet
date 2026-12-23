import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const ALL_PACKAGES = ['domain', 'shared', 'application', 'database', 'config'];

/**
 * Enforces the dependency table in docs/ARCHITECTURE.md for one workspace package.
 * pnpm already blocks undeclared imports; this also stops someone from declaring a wrong one.
 */
function boundary(directory, { workspace, forbidden = [] }) {
  return {
    files: [`${directory}/src/**/*.{ts,tsx}`],
    ignores: ['**/*.test.{ts,tsx}', '**/*.test-support.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...ALL_PACKAGES.filter((name) => !workspace.includes(name)).map((name) => ({
              regex: `^@toothwallet/${name}(/|$)`,
              message: `${directory} must not depend on @toothwallet/${name}. See docs/ARCHITECTURE.md.`,
            })),
            ...forbidden.map((regex) => ({
              regex,
              message: `Not allowed in ${directory}. See docs/ARCHITECTURE.md.`,
            })),
          ],
        },
      ],
    },
  };
}

const NEST = '^@nestjs/';
const MONGO = '^(mongoose|mongodb)(/|$)';
const MCP = '^@modelcontextprotocol/';
const NODE = '^node:';

export default tseslint.config(
  { ignores: ['**/dist/', '**/coverage/', 'data/'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': 'error',
    },
  },
  {
    // NestJS modules are often empty classes that only carry a decorator.
    files: ['apps/api/**/*.ts'],
    rules: {
      '@typescript-eslint/no-extraneous-class': 'off',
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    // Tests and tool configuration are outside the build projects.
    files: [
      'packages/**/*.test.ts',
      'packages/**/*.test-support.ts',
      'apps/{api,mcp}/**/*.test.ts',
      '**/*.config.ts',
    ],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { parserOptions: { projectService: false } },
  },
  { files: ['*.js'], languageOptions: { globals: globals.node } },

  boundary('packages/domain', { workspace: [], forbidden: [NEST, MONGO, MCP, NODE] }),
  boundary('packages/shared', { workspace: ['domain'], forbidden: [NEST, MONGO, MCP, NODE] }),
  boundary('packages/application', {
    workspace: ['domain', 'shared'],
    forbidden: [NEST, MONGO, MCP],
  }),
  boundary('packages/database', {
    workspace: ['domain', 'shared', 'application', 'config'],
    forbidden: [NEST, MCP],
  }),
  boundary('packages/config', { workspace: [], forbidden: [NEST, MONGO, MCP] }),
  boundary('apps/api', { workspace: ALL_PACKAGES, forbidden: [MONGO, MCP] }),
  boundary('apps/mcp', { workspace: ALL_PACKAGES, forbidden: [MONGO, NEST] }),
  boundary('apps/web', { workspace: ['domain', 'shared'], forbidden: [NEST, MONGO, MCP, NODE] }),
);
