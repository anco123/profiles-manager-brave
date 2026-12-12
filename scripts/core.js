// ============================================================
// CORE.JS
// File trung gian tập trung các hàm dùng chung trong /scripts
//
// LƯU Ý:
// - Không chứa lại code của các hàm.
// - Không sửa logic các hàm gốc.
// - Chỉ require và export lại.
// - Các file cũ vẫn có thể require trực tiếp như trước.
// ============================================================


// ============================================================
// HELPERS
// ============================================================

const {
  waitAndScreenshot,
  getPageInfo,
  totp,
  showVisibleCursor,
  moveMouseVisibly,
  clickVisibly,
  typeVisibly,
  focusFieldVaried,
  confirmStepVaried,
  typeWithJitter,
  humanPause,
} = require('common/helpers');


// ============================================================
// DOM / CLICK
// ============================================================

const {clickElementOnScreen,} = require('common/xlv1_clickElementOnScreen');

const {pickSafeClickPoint,} = require('xlv/xlv1_safeClickPoint');

let loginTextBtn 
await loginTextBtn.first().waitFor({state: 'visible',timeout: 20000});

// ============================================================
// EXCEL
// ============================================================

const {readExcelCell,} = require('common/xlv1_readExcelCell');

const {writeExcelCell,} = require('./writeExcelCell');

const {exportSnapshotToExcel,} = require('common/xlv1_exportSnapshotToExcel');


// ============================================================
// TWEET
// ============================================================

const {findTweetInTimeline,} = require('xlv/xlv1_findTweetInTimeline');

const {openTweetDetail,} = require('xlv/xlv2_openTweetDetail');

const {xlv2_seeTweetInTimeline,} = require('xlv/xlv2_seeTweetInTimeline');


// ============================================================
// PROFILE / NAVIGATION
// ============================================================

const {gotoProfile,} = require('xlv/xlv2_gotoProfile');

const {getXStatus,} = require('xlv/xlv1_getXStatus');

const {getDeviceInfo,} = require('common/xlv1_getDeviceInfo');

const {changeProxy,getProxyResetUrl,} = require('common/xlv1_changeProxy');

const {
  markProfileForRecreate,
} = require('common/xlv1_markProfileForRecreate');


// ============================================================
// X INTERACTION
// ============================================================

const {xlv3_like_tweet,} = require('xlv/xlv3_like_tweet');

const {xlv3_retweet_targettw,} = require('xlv/xlv3_retweet_targettw');

const {xlv3_follow_friends,} = require('xlv/xlv3_follow_friends');

const {interactX,} = require('xlv/xlv3_Interactx');

const {browseHomeVaried,ambientMouseMove,momentumScroll,} = require('xlv/xlv3_interactXHome');


// ============================================================
// LOGIN
// ============================================================

const {loginToX,} = require('xlv/xlv3_loginX');

const {loginByCookie,parseCookies,} = require('xlv/xlv3_loginByCookie');


// ============================================================
// MAIL
// ============================================================

const {getMailTmToken,waitForVerificationCode,} = require('./mailtm');


// ============================================================
// OTHER
// ============================================================

const {cleanupOldDebugFiles,DEBUG_FILE_PATTERN,} = require('./cleanupDebugFiles');


// ============================================================
// DATA PATHS
// Không phải hàm, nhưng export luôn để những file khác
// có thể lấy path thông qua core.js.
// ============================================================

const {DATA_DIR,EXCEL_SNAPSHOT_FILE,EXCEL_RESULTS_FILE,} = require('./datapaths');


// ============================================================
// EXPORT
// ============================================================

module.exports = {

  // ---------- Helpers ----------
  waitAndScreenshot,
  getPageInfo,
  totp,
  showVisibleCursor,
  moveMouseVisibly,
  clickVisibly,
  typeVisibly,
  focusFieldVaried,
  confirmStepVaried,
  typeWithJitter,
  humanPause,

  // ---------- DOM / Click ----------
  clickElementOnScreen,
  pickSafeClickPoint,

  // ---------- Excel ----------
  readExcelCell,
  writeExcelCell,
  exportSnapshotToExcel,

  // ---------- Tweet ----------
  findTweetInTimeline,
  openTweetDetail,
  xlv2_seeTweetInTimeline,

  // ---------- Profile / Navigation ----------
  gotoProfile,
  getXStatus,
  getDeviceInfo,
  changeProxy,
  getProxyResetUrl,
  markProfileForRecreate,

  // ---------- X Interaction ----------
  xlv3_like_tweet,
  xlv3_retweet_targettw,
  xlv3_follow_friends,
  interactX,
  browseHomeVaried,
  ambientMouseMove,
  momentumScroll,

  // ---------- Login ----------
  loginToX,
  loginByCookie,
  parseCookies,

  // ---------- Mail ----------
  getMailTmToken,
  waitForVerificationCode,

  // ---------- Other ----------
  cleanupOldDebugFiles,
  DEBUG_FILE_PATTERN,

  // ---------- Data paths ----------
  DATA_DIR,
  EXCEL_SNAPSHOT_FILE,
  EXCEL_RESULTS_FILE,
};