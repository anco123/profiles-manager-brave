/**
 * scriptsPath.js
 * -----------------------------------------------------------------------
 * Cho phép require kiểu TÊN GỌN ở MỌI file, MỌI thư mục bên trong scripts/:
 *   require('common/helpers')          // scripts/common/helpers.js
 *   require('xlv/xlv1_getXStatus')     // scripts/xlv/xlv1_getXStatus.js
 *   require('datapaths')               // scripts/datapaths.js (file nằm ngay gốc scripts/)
 * Viết ở main.js hay ở xlv/, dislv/, telv/ đều y hệt -- không phải nhớ './' hay '../'.
 *
 * Cách làm: thêm thư mục scripts/ vào NODE_PATH (danh sách chỗ Node tìm module
 * khi tên không bắt đầu bằng './' hay '../'), rồi bảo Node đọc lại danh sách đó.
 * server.js gọi file này ĐẦU TIÊN. Chạy 1 file bằng `node` trực tiếp ngoài server
 * (test, script lẻ) thì require('./scriptsPath') (hoặc '../scriptsPath') ở dòng đầu.
 * -----------------------------------------------------------------------
 */
const path = require('path');
const Module = require('module');

const SCRIPTS_DIR = path.join(__dirname, 'scripts');
const parts = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
if (!parts.includes(SCRIPTS_DIR)) {
  process.env.NODE_PATH = [SCRIPTS_DIR, ...parts].join(path.delimiter);
  Module._initPaths();
}

module.exports = { SCRIPTS_DIR };
