/**
 * eslint.config.js -- quét code tìm dòng đáng ngờ, KHÔNG cần chạy.
 *   npx eslint scripts            -> quét cả thư mục scripts/
 *   npx eslint scripts/xlv        -> chỉ quét file X
 * Chỉ báo, không tự sửa (trừ khi tự thêm --fix).
 */
const js = require('@eslint/js');
const globals = require('globals');

// Hàm async hay dùng trong dự án -- gọi mà KHÔNG await thì code chạy tiếp khi việc chưa xong (khựng / lỗi lúc có lúc không)
const ASYNC_FNS = 'clickVisibly|moveMouseVisibly|typeVisibly|typeWithJitter|humanPause|focusFieldVaried|confirmStepVaried|humanWheel|humanMove|humanType|humanPressMouse|momentumScroll|scrollBurst|ambientMouseMove|showVisibleCursor|ensureSingleTab|changeProxy|clickEl|typeEl|hoverEl|scrollEl|waitEl|dismissRandomNotice|backToHome|ensureBackOnHome';
const ASYNC_METHODS = 'waitForTimeout|goto|click|dblclick|fill|press|type|pressSequentially|waitFor|waitForURL|waitForSelector|waitForLoadState|hover|screenshot|focus|check|uncheck|selectOption|scrollIntoViewIfNeeded|reload|goBack|close|evaluate|wheel|move|down|up';

// File "thân script" (chạy bằng Run / Queue, không phải module): có await / return ở ngoài cùng
const SCRIPT_BODIES = ['scripts/main.js', 'scripts/core.js', 'scripts/test.js', 'scripts/test2.js', 'scripts/TestAir.js', 'scripts/testAir2.js', 'scripts/VS5IA8O_Script.js', 'scripts/Logintaskon.js', 'scripts/loginTask.js', 'scripts/binhdanhocvu.js', 'scripts/sp_loginKleverWallet.js'];

const missingAwait = [
  { selector: `ExpressionStatement > CallExpression[callee.name=/^(${ASYNC_FNS})$/]`, message: 'Gọi hàm async mà thiếu await -- code chạy tiếp trước khi việc này xong.' },
  { selector: `ExpressionStatement > CallExpression[callee.type="MemberExpression"][callee.property.name=/^(${ASYNC_METHODS})$/]`, message: 'Gọi lệnh Playwright mà thiếu await -- code chạy tiếp trước khi việc này xong.' },
];

const rules = {
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
  'no-empty': ['warn', { allowEmptyCatch: true }],
  'no-implicit-globals': 'error',
  'no-unreachable': 'error',
  'no-constant-condition': ['warn', { checkLoops: false }],
  'no-async-promise-executor': 'error',
  'no-await-in-loop': 'off',
  'no-restricted-syntax': ['error', ...missingAwait],
  'no-useless-escape': 'off',
  'no-control-regex': 'off',
  'no-misleading-character-class': 'off',
};

module.exports = [
  { ignores: ['node_modules/**', 'scripts/needToSet/**', 'scripts - Copy/**', 'data/**'] },
  js.configs.recommended,
  {
    // module thường (require / module.exports): common/, xlv/, dislv/, telv/ và các file thư viện ở gốc scripts/
    files: ['scripts/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      // browser: code bên trong page.evaluate(() => { document... }) chạy trên trang web
      globals: { ...globals.node, ...globals.browser },
    },
    rules,
  },
  {
    // "thân script" chạy qua Run / Queue: server bọc code trong `async function (page, context, log, require, input, proxyInfo, yellow)`
    // -> có await / return ở ngoài cùng. Bọc y như vậy trước khi quét, rồi trả số dòng về đúng dòng trong file.
    files: SCRIPT_BODIES,
    processor: {
      preprocess: (text) => [{ text: `(async function (page, context, log, require, input, proxyInfo, yellow) {\n${text}\n})();`, filename: 'body.js' }],
      postprocess: (lists) => lists.flat().map((m) => ({ ...m, line: Math.max(1, m.line - 1), endLine: m.endLine && Math.max(1, m.endLine - 1) })),
      supportsAutofix: false,
    },
  },
  { files: ['**/body.js'], languageOptions: { sourceType: 'script' }, rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }] } },
];
