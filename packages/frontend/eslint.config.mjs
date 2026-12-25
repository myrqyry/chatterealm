import parser from '@typescript-eslint/parser';
import ts from '@typescript-eslint/eslint-plugin';
import hooks from 'eslint-plugin-react-hooks';

// Initial correctness gate. Generated API and pinned upstream code are checked
// by TypeScript/build/tests instead of applying local style rules to them.
export default [
 {ignores:['src/api/generated/**','src/api/schemas/**','src/vendor/**','dist/**','node_modules/**']},
 {
  files:['src/**/*.{ts,tsx,js,jsx}'],
  languageOptions:{parser,parserOptions:{ecmaVersion:'latest',sourceType:'module',ecmaFeatures:{jsx:true}}},
  plugins:{'@typescript-eslint':ts,'react-hooks':hooks},
  rules:{
   'no-debugger':'error',
   'no-unreachable':'error',
   'no-dupe-keys':'error',
   'no-duplicate-case':'error',
   'no-unsafe-finally':'error',
   'no-cond-assign':'error',
   'no-fallthrough':'error',
   'no-sparse-arrays':'error',
   '@typescript-eslint/no-duplicate-enum-values':'error',
   '@typescript-eslint/no-misused-new':'error',
   '@typescript-eslint/no-non-null-asserted-optional-chain':'error',
   'react-hooks/rules-of-hooks':'error'
  }
 }
];
