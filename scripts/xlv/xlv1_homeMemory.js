/**
 * scripts/xlv/xlv1_homeMemory.js
 * -----------------------------------------------------------------------
 * Trí nhớ lướt Home GIỮA CÁC LẦN CHẠY của từng profile (14/12/2026) -- người thật không mở lại thông báo vừa xem 10 phút trước, không gõ
 * tìm lại đúng từ hôm qua, và mỗi người có vài chủ đề ruột.
 * Mỗi profile 1 file: <DATA_DIR>/home-memory/<id profile>.json
 *   { visits: { notifications: 1797..., ... },   // lần cuối ghé từng chỗ
 *     keywords: [{ k: "Adapt", t: 1797... }],    // từ khoá đã tìm
 *     read: ["/user/status/123", ...],           // bài đã đọc kỹ (gặp lại chỉ liếc)
 *     chatLocked: true,                          // lần trước vào Chat bị đòi passcode
 *     interests: ["crypto", "gaming"] }          // chủ đề quan tâm, chọn 1 lần đầu theo feed của tài khoản rồi giữ nguyên -- muốn đổi thì sửa thẳng trong file
 * Không chứa mật khẩu / dữ liệu đăng nhập. Xoá file = profile quên hết, lần sau chọn lại chủ đề.
 * -----------------------------------------------------------------------
 */
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('datapaths');

const HOUR = 3600 * 1000;
const KEYWORD_COOLDOWN_MS = 14 * 24 * HOUR; // không tìm lại 1 từ trong 14 ngày
const MAX_READ = 300, MAX_KEYWORDS = 60;

// weight = độ phổ biến khi rút chủ đề; words = dấu hiệu nhận ra trong bài; search = từ hay tìm của người thích chủ đề đó
const TOPICS = {
  crypto: { weight: 4, words: /\b(crypto|bitcoin|btc|eth|ethereum|solana|sol|defi|nft|airdrop|token|testnet|mainnet|web3|blockchain|onchain|on-chain|staking|memecoin|altcoin|binance|wallet|stablecoin|l2)\b|\$[A-Z]{2,10}\b|tiền số|tiền ảo/i, search: ['bitcoin', 'ethereum', 'solana', 'airdrop', 'testnet', 'defi', 'web3'] },
  gaming: { weight: 3, words: /\b(game|games|gaming|gamer|gameplay|steam|playstation|ps5|xbox|nintendo|esports?|rpg|fps|valorant|minecraft|genshin|dota|pubg|fortnite)\b|trò chơi/i, search: ['new games', 'steam sale', 'esports', 'indie games', 'nintendo', 'game trailer'] },
  tech: { weight: 3, words: /\b(ai|llm|gpt|chatgpt|openai|claude|gemini|robots?|software|developer|coding|programming|python|javascript|startup|apple|iphone|android|google|nvidia|tesla|spacex|starlink|gpu)\b|công nghệ/i, search: ['ai tools', 'openai', 'nvidia', 'iphone', 'coding tips', 'robots'] },
  finance: { weight: 2, words: /\b(stocks?|nasdaq|s&p|fed|inflation|interest rates?|earnings|investors?|investing|trading|trader|gold|forex|ipo|economy)\b|chứng khoán|lãi suất|giá vàng/i, search: ['stock market', 'nasdaq', 'gold price', 'fed rate', 'earnings'] },
  sports: { weight: 2, words: /\b(football|soccer|nfl|nba|mlb|ufc|f1|tennis|goal|premier league|champions league|world cup|messi|ronaldo|match|playoffs?)\b|bóng đá/i, search: ['premier league', 'nba', 'champions league', 'f1', 'ufc', 'messi'] },
  entertainment: { weight: 2, words: /\b(movie|movies|film|trailer|netflix|anime|manga|kpop|k-pop|album|song|music|concert|actor|actress|marvel|disney|series)\b|phim|âm nhạc|ca sĩ/i, search: ['new movies', 'anime', 'netflix', 'kpop', 'movie trailer', 'new music'] },
  lifestyle: { weight: 1.5, words: /\b(travel|trip|food|recipe|coffee|beach|hotel|cooking|restaurant|fitness|gym|workout|cats?|dogs?)\b|du lịch|món ăn|cà phê/i, search: ['travel', 'coffee', 'street food', 'cute cats', 'workout'] },
  science: { weight: 1, words: /\b(science|space|nasa|physics|biology|research|planet|astronomy|climate|history|museum)\b|khoa học|vũ trụ|lịch sử/i, search: ['nasa', 'space photos', 'history', 'science news'] },
};

const fileOf = (dir, id) => path.join(dir || path.join(DATA_DIR, 'home-memory'), `${String(id).replace(/[^\w.-]/g, '_')}.json`);

// Chọn 2-4 chủ đề: chủ đề nào xuất hiện nhiều trên feed thì dễ được chọn hơn hẳn, vẫn chừa phần ngẫu nhiên cho mỗi profile 1 nét riêng.
function learnInterests(mem, texts = []) {
  const pool = Object.entries(TOPICS).map(([name, t]) => ({ name, w: t.weight * (1 + 3 * texts.filter((x) => t.words.test(x)).length) }));
  const out = [];
  for (let n = 2 + Math.floor(Math.random() * 3); n > 0; n--) {
    let r = Math.random() * pool.reduce((s, p) => s + p.w, 0), i = 0;
    while (i < pool.length - 1 && r >= pool[i].w) { r -= pool[i].w; i++; }
    out.push(pool.splice(i, 1)[0].name);
  }
  mem.interests = out;
}

// File chưa có / hỏng -> trí nhớ trống + chưa có chủ đề (nơi gọi dùng learnInterests). Không có id (chạy lẻ ngoài server) -> chỉ nhớ trong phiên, không ghi file.
function loadMemory(id, dir = '') {
  let s = {};
  if (id) { try { s = JSON.parse(fs.readFileSync(fileOf(dir, id), 'utf-8')) || {}; } catch (_) {} }
  return {
    visits: s.visits && typeof s.visits === 'object' ? s.visits : {},
    keywords: (Array.isArray(s.keywords) ? s.keywords : []).filter((x) => x && x.k),
    read: Array.isArray(s.read) ? s.read : [],
    chatLocked: !!s.chatLocked,
    interests: (Array.isArray(s.interests) ? s.interests : []).filter((t) => TOPICS[t]),
  };
}

// Ghi ra file tạm rồi rename -- tool bị tắt ngang lúc đang ghi cũng không để lại file hỏng.
function saveMemory(id, mem, dir = '') {
  if (!id) return;
  const file = fileOf(dir, id), tmp = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify({ ...mem, keywords: mem.keywords.slice(-MAX_KEYWORDS), read: mem.read.slice(-MAX_READ) }));
  fs.renameSync(tmp, file);
}

// Vừa ghé chỗ này gần đây thì ít muốn vào lại; lâu rồi chưa ghé thì hơi muốn hơn.
function visitFactor(mem, name) {
  if (name === 'messages' && mem.chatLocked) return 0.2; // Chat đòi passcode, vào cũng không xem được gì
  const age = Date.now() - (Number(mem.visits[name]) || 0);
  if (age < 1 * HOUR) return 0.3;
  if (age < 6 * HOUR) return 0.6;
  if (age < 24 * HOUR) return 0.9;
  return 1.15;
}

const searchedRecently = (mem, keyword) => mem.keywords.some((x) => x.k.toLowerCase() === String(keyword).toLowerCase() && Date.now() - x.t < KEYWORD_COOLDOWN_MS);

// Chủ đề quan tâm đầu tiên khớp với bài, không khớp -> null
const matchInterest = (mem, text) => (text && mem.interests.find((t) => TOPICS[t].words.test(text))) || null;

const interestKeywords = (mem) => mem.interests.flatMap((t) => TOPICS[t].search);

module.exports = { learnInterests, loadMemory, saveMemory, visitFactor, searchedRecently, matchInterest, interestKeywords, TOPICS };
