/**
 * scripts/xlv3_interactXHome_Update.js  (bản nâng cấp v4 của xlv3_interactXHome.js -- file gốc giữ nguyên)
 * -----------------------------------------------------------------------
 * X.com-SPECIFIC behavior for browsing Home.
 *
 * ---------------------------- NÂNG CẤP v4 -------------------------------
 * Mọi chỗ sửa/thêm trong file đều đánh dấu "[UPDATE Ux]" -- tìm chữ đó là thấy.
 *   U1. Ô "Show N posts" (bài mới) trên Home: thấy thì (thường) bấm, lướt lên vài
 *       cú xem bài mới, đứng đọc 1 lúc, rồi lướt xuống đọc tiếp. Có lúc "kệ" nó
 *       (người thật không phải lần nào cũng bấm) -- kệ thì một lúc sau mới xét lại.
 *   U2. Explore: xem 1-3 tab con (For you/Trending/News/Sports/Entertainment...). Ở
 *       MỖI tab: lướt danh sách trend 0-2 cú, rồi ~65% số lần bấm 1 "trend" (data-
 *       testid="trend") vào xem kết quả + cuộn đọc, còn lại chỉ lướt thêm rồi thôi.
 *       Đã vào trang kết quả thì bấm lại Explore ở thanh trái để sang tab kế (không
 *       goBack). Trước đây chỉ cuộn trang Explore rồi về.
 *   U3. Chuyến đi Settings (SIÊU ÍT, roll riêng 1 lần/phiên, không nằm trong bể
 *       chọn có trọng số): More -> Settings -> xem 1-3 mục (Your account / Privacy
 *       and safety / Accessibility / Security and account access), rê chuột đọc mô
 *       tả, thỉnh thoảng mở 1 mục con nằm trong DANH SÁCH TRẮNG để xem. Chỉ xem +
 *       cuộn, KHÔNG bấm công tắc nào, KHÔNG vào mục đòi mật khẩu / đổi mật khẩu /
 *       tải dữ liệu / vô hiệu hoá / link ngoài. Gặp ô mật khẩu là rút ra ngay.
 *   U4. Sửa lỗi cũ: rất nhiều chỗ gọi hàm mà QUÊN truyền `deps` (5 chuyến đi,
 *       readAndScrollBeat, Following, backToHome, đóng popup, hồi phục login...).
 *       Bên trong các hàm đó dismissRandomNotice() dùng deps.clickVisibly/
 *       deps.ambientMouseMove -> nếu đúng lúc đó X hiện popup ("Got it", "Keep
 *       less relevant ads"...) thì văng TypeError, popup KHÔNG được đóng, bị tính
 *       là 1 lỗi liên tiếp. Giờ truyền deps ở mọi nơi + browseHomeVaried tự bổ
 *       sung ambientMouseMove vào deps nếu nơi gọi chỉ truyền helpers.
 *   U5. Sửa lỗi cũ: dismissRandomNotice() gán `hasB = ...` khi hasB chỉ được khai
 *       báo bên trong 1 khối if -> tạo biến toàn cục ngầm. Giờ khai báo đàng hoàng.
 *   U6. Cuộn trong Settings: rê chuột VÀO cột nội dung trước khi lăn chuột -- lăn
 *       khi con trỏ đang nằm trên cột menu bên trái thì cuộn nhầm cột menu.
 *   U7. Mở xem 1 bài / 1 thông báo: chỉ chọn trong các mục đang nằm TRỌN trên màn hình
 *       (inViewportIndexes). Trước đây chọn ngẫu nhiên cả mục ngoài khung nhìn -> scrollIntoViewIfNeeded
 *       làm trang giật nhảy tới đó (khựng).
 *
 *   - Tổng thời lượng phiên: random 20s-60s MỖI LẦN CHẠY, không cố định.
 *   - Hành vi NỀN: đọc + cuộn -- chủ yếu cuộn xuống, thỉnh thoảng cuộn
 *     lên, thỉnh thoảng dừng hẳn 5-10s để "đọc", thỉnh thoảng mở 1 bài
 *     ra đọc kỹ rồi quay lại, thỉnh thoảng like ĐÚNG bài đang đọc,
 *     thỉnh thoảng xem ảnh/video hoặc 1 bài báo được đăng lại nếu bài
 *     đang đọc có kèm theo.
 *   - "Chuyến đi" (rời Home qua tab khác rồi quay lại): Notifications,
 *     Explore, Messages, Profile, Bookmarks. MỖI PHIÊN chọn ngẫu nhiên 1
 *     TẬP CON các chuyến đi này VÀ xáo thứ tự ngẫu nhiên.
 *   - MỌI chỉ số (thời lượng, số lần, có làm hay không...) đều random
 *     mỗi lần gọi, kể cả trong CÙNG 1 loại hành vi.
 *
 * ---------------------------- NÂNG CẤP v3 -------------------------------
 * (tiếp theo v2 -- tâm trạng phiên, phân phối lệch số chuyến đi, các
 * nhịp lơ đãng/skim burst/reread/hover). Bản này thêm:
 *
 *   GIỐNG NGƯỜI THẬT HƠN:
 *   1. Momentum scroll: mọi lượt cuộn "chính" (nền + trong chuyến đi)
 *      giờ chia thành 3-5 tick nhỏ giảm dần thay vì 1 cú wheel() delta
 *      lớn duy nhất -- giống cảm giác cuộn chuột/trackpad có quán tính.
 *   2. Chọn loại chuyến đi có TRỌNG SỐ khác nhau (xem
 *      CONFIG.excursionTypeWeights) thay vì mọi loại xác suất bằng
 *      nhau -- Notifications/Explore đời thực được ghé nhiều hơn hẳn
 *      Messages/Bookmarks.
 *   3. Chuyến đi có thể bị "bỏ dở giữa chừng" (mood.abandonChance) --
 *      đang xem mà chán, cắt ngắn số vòng cuộn/số lần bấm đã định.
 *   4. Thỉnh thoảng ghé tab "Following" trên chính Home rồi quay lại
 *      "For you" -- thêm 1 trục biến thể mới (visitFollowingTab).
 *   5. "Khựng lại" định thần vài giây ngay khi vừa vào Home, trước khi
 *      bắt đầu nhịp nền đầu tiên.
 *   6. Like nhắm vào item ĐANG THỰC SỰ nằm trong viewport
 *      (firstVisibleLocator) thay vì luôn lấy .first() mù trên toàn
 *      trang (có thể trúng item đã cuộn qua khỏi màn hình nhưng DOM ảo
 *      hoá của X còn giữ lại).
 *
 *   ỔN ĐỊNH / CHỐNG LỖI:
 *   7. Chuỗi selector dự phòng cho danh sách thông báo
 *      (locateNotificationItems) -- nếu selector chính không khớp DOM
 *      thật, tự thử các selector khác thay vì bỏ cuộc luôn.
 *   8. Kiểm tra tab thực sự VISIBLE (không chỉ count() > 0) trước khi
 *      bấm, ở mọi chuyến đi.
 *   9. backToHome tự thử lại 1 lần nếu goto lỗi (mất mạng chập chờn).
 *   10. Watchdog lỗi liên tiếp: quá CONFIG.maxConsecutiveErrors lỗi
 *       liền nhau thì tự tải lại Home để hồi phục, tránh lặp lỗi vô hạn.
 *   11. Mỗi "chuyến đi" giờ bọc try/finally quanh toàn bộ thân hàm --
 *       trước đây nếu 1 bước bên trong (ví dụ bấm nút back) throw lỗi
 *       giữa chừng thì backToHome() ở cuối bị bỏ qua luôn, kẹt lại ở
 *       trang không phải Home mà không hay biết.
 *   12. ensureBackOnHome: sau khi mở 1 bài/bài báo rồi page.goBack(),
 *       xác nhận nhẹ đã thực sự về đúng Home chưa, không thì tự gọi
 *       backToHome() -- cùng tinh thần với #11 nhưng cho các bước
 *       "dạo ra rồi quay lại" NGAY TRONG readAndScrollBeat (không đi
 *       qua excursion).
 *
 *   HỢP LÝ HOÁ HÀNH VI (không phải lỗi crash, mà là logic chưa khớp
 *   với ý đồ/thực tế):
 *   13. Like/xem ảnh/xem bài báo trong readAndScrollBeat giờ đều gắn
 *       với ĐÚNG 1 "bài đang đọc" (currentTweet) duy nhất -- trước đây
 *       mỗi hành động tự tìm phần tử khớp đầu tiên trong viewport một
 *       cách ĐỘC LẬP, nên về lý thuyết có thể "like bài A nhưng xem
 *       ảnh của bài C" nếu 2 loại phần tử đó thuộc 2 tweet khác nhau
 *       đang cùng hiện trên màn hình.
 *   14. Số lượng "chuyến đi" giờ bị CHẶN theo thời lượng phiên thực tế
 *       (planExcursions / CONFIG.excursionCostMs) -- trước đây random hoàn toàn
 *       độc lập với thời lượng phiên, nên 1 phiên chỉ 20-25s vẫn có
 *       thể roll ra 3-4 chuyến đi, không hợp lý (không người thật nào
 *       tạt qua vài chục giây mà nhảy tab 3-4 lần).
 *
 *   HÀNH VI CHUỘT:
 *   15. ambientPoint/ambientMouseMove: điểm "di chuột ngẫu nhiên" giờ
 *       lấy theo viewport HIỆN TẠI (có margin an toàn) thay vì 1 khung
 *       toạ độ TUYỆT ĐỐI cố định (300-900, 200-500) dùng chung ở 9 chỗ
 *       khác nhau, không đổi bất kể viewport/phiên/lần chạy nào -- gộp
 *       nhiều phiên lại sẽ lộ ra 1 "cụm" vị trí chuột giống hệt nhau,
 *       kiểu dấu vân tay thống kê dễ bị phát hiện dù từng hành động cụ
 *       thể trong 1 phiên đã random.
 *   16. Không phải nhịp cuộn nào cũng di chuột trước -- người thật lăn
 *       chuột/trackpad rất nhiều lần mà không di chuyển con trỏ trước
 *       đó. Thêm xác suất bỏ qua bước di chuột ở readAndScrollBeat và
 *       các vòng lặp cuộn trong chuyến đi/Following, chỉ giữ nguyên
 *       không điều kiện ở 2 chỗ hợp lý: ngay sau khi vừa điều hướng
 *       tới trang mới (settle-in đầu phiên, sau backToHome).
 *   17. BỎ hành vi bấm nút back trên toolbar (data-testid="app-bar-back")
 *       trong checkNotifications theo yêu cầu -- giờ chỉ xem ĐÚNG 1
 *       thông báo (không lặp xem 2 cái nữa vì không còn cách quay lại
 *       danh sách), backToHome() ở khối finally lo phần quay về.
 *   18. backToHome() giờ ƯU TIÊN bấm tab Home (data-testid=
 *       "AppTabBar_Home_Link") -- điều hướng nội bộ SPA giống người
 *       thật, không tải lại trang -- chỉ rớt xuống goto() cứng làm dự
 *       phòng cuối khi tab Home không có/bấm không ăn thua. TRƯỚC ĐÂY
 *       luôn goto() cứng mỗi lần về Home (kể cả watchdog), tải lại
 *       toàn bộ trang mỗi lần, dễ tạo trạng thái DOM tạm thời lúc đang
 *       tải rồi lỡ tay bấm trúng thứ không mong muốn, và nhìn giống hệt
 *       bấm F5 liên tục -- xác nhận từ quan sát thực tế lúc chạy.
 *   19. dismissCloseButtonIfPresent giờ dùng đúng selector
 *       data-testid="app-bar-close" thay vì [role="button"]
 *       [aria-label="Close"] quá rộng -- selector cũ dễ trúng nhầm 1
 *       trong nhiều nút "X" khác nhau trên X.com không phải nút đóng
 *       popup thật -- xác nhận từ quan sát thực tế lúc chạy.
 *   20. BỎ HOÀN TOÀN page.goto('https://x.com/home', ...) khỏi file --
 *       không còn dòng nào tải lại trang để về Home nữa, kể cả làm dự
 *       phòng. backToHome() giờ CHỈ bấm tab Home (data-testid=
 *       "AppTabBar_Home_Link"), không có gì hiện thì bỏ qua và log lại
 *       chứ không tải lại trang. recoverIfOnLoginPage() (trường hợp
 *       trôi hẳn về màn login, tab Home không tồn tại ở đó) dùng
 *       page.goBack() để thoát login trước rồi mới bấm tab Home nếu đã
 *       thấy lại -- theo đúng yêu cầu.
 *
 *   "HỒ SƠ HÀNH VI" (khác biệt GIỮA CÁC LẦN require(), không chỉ giữa
 *   các phiên trong CÙNG 1 lần require()):
 *   20. createProfile()/PROFILE: trước đây, MỌI lần require() module
 *       này (mọi tài khoản/batch chạy) đều rút xác suất từ ĐÚNG 1 bộ
 *       tham số cố định trong CONFIG/MOOD_PRESETS -- gộp nhiều phiên
 *       nhiều tài khoản lại so sánh sẽ lộ ra 1 phân phối giống hệt
 *       nhau tuyệt đối, không giống 1 quần thể người dùng thật (mỗi
 *       người có xu hướng hơi khác nhau). Giờ mỗi lần require() tự
 *       jitter nhẹ (15-50% tuỳ tham số) 1 "hồ sơ" riêng, ÁP DỤNG CHO:
 *       trọng số chọn mood, CƯỜNG ĐỘ hành vi bên trong mỗi mood
 *       (readChance/likeChance/burstChance/abandonChance), trọng số
 *       loại + SỐ LƯỢNG chuyến đi, tần suất ghé Following, margin di
 *       chuột. Đã kiểm chứng bằng mô phỏng ~335,000 lần rút mẫu (xem
 *       verify-profile-diversity.js) -- độ lệch giữa các hồ sơ là THẬT
 *       (không phải nhiễu ngẫu nhiên), và thuật toán sampling vẫn đúng
 *       trọng số đã định (chi-square goodness-of-fit qua ngưỡng).
 *
 *   CẤU TRÚC LẠI:
 *   21. Các con số hay cần tinh chỉnh (thời lượng phiên, trọng số
 *       chuyến đi, tham số tâm trạng...) gom vào CONFIG / MOOD_PRESETS
 *       ở đầu file thay vì rải rác trong thân hàm.
 *
 * Usage:
 *   const helpers = require('common/helpers');
 *   const { browseHomeVaried } = require('xlv/xlv3_interactXHome_Update');
 *   await browseHomeVaried(page, log, helpers);
 *
 * Tham số thứ 3 là module helpers.js ĐÃ require() sẵn (không phải
 * require() lại từ trong file này) -- lý do y hệt các file khác trong
 * dự án: server.js chỉ xoá cache của module mà SCRIPT tự require() trực
 * tiếp, require() lồng bên trong 1 file khác có nguy cơ dính bản cache
 * cũ tuỳ thứ tự gọi.
 * -----------------------------------------------------------------------
 */

// -------------------------------------------------------------------
// CONFIG -- mọi con số hay cần tinh chỉnh gom về đây, thay vì rải rác
// trong thân các hàm bên dưới.
// -------------------------------------------------------------------
const CONFIG = {
  sessionDurationMsRange: [20000, 60000],
  settleInPauseMsRange: [800, 2600],
  // Phân phối số lượng "chuyến đi" (0..5) -- LỆCH về 1-2 việc, hiếm khi
  // đủ cả 5. Index i = xác suất có đúng i chuyến đi. Đây là "mong
  // muốn" thô ban đầu -- số THỰC TẾ còn bị giới hạn thêm theo thời
  // lượng phiên qua excursionCostMs bên dưới (xem planExcursions).
  excursionCountWeights: [0.12, 0.3, 0.28, 0.16, 0.09, 0.05],
  // Ước lượng chi phí thời gian trung bình cho 1 chuyến đi (chuyển tab
  // + dwell + cuộn + quay lại Home) -- dùng để CHẶN số chuyến đi tối đa
  // theo thời lượng phiên đã roll được. Không có giới hạn này thì 1
  // phiên chỉ 20-25s (kiểu "tạt qua xem nhanh") vẫn có thể roll ra 3-4
  // chuyến đi -- không hợp lý, không người thật nào tạt qua 22 giây mà
  // nhảy tab 4 lần.
  // (14/12/2026) Thay bằng thời gian THẬT đo được của từng loại chuyến, tính cả lúc quay về Home -- trước đây tính chung 8s nên định 3 chuyến
  // mà hết giờ khi mới đi được 1 (xem planExcursions).
  excursionCostMs: { notifications: 13000, explore: 20000, messages: 10000, profile: 12000, bookmarks: 12000, sidebar: 17000, search: 19000, settings: 22000 },
  excursionPlanGapMs: 8000, // khoảng đọc feed giữa 2 chuyến khi lên lịch
  // Trọng số CHỌN loại chuyến đi nào (không phải xác suất tuyệt đối,
  // chỉ là trọng số tương đối khi rút không hoàn lại) -- Notifications
  // và Explore đời thực được ghé nhiều hơn hẳn Messages/Bookmarks.
  excursionTypeWeights: {
    notifications: 3,
    explore: 3,
    profile: 2,
    bookmarks: 1,
    messages: 1,
    sidebar: 1.5, // trend / tin ở cột phải
    search: 1, // gõ tìm 1 từ khoá vừa thấy trên feed
  },
  // Các thao tác chỉ xem (14/12/2026). Xác suất tính cho 1 bài ĐANG ĐỌC KỸ, còn nhân theo tâm trạng (OPEN_EXTRA_FACTOR).
  showMoreChance: 0.5, // bài dài bị cắt: bấm "Show more" đọc nốt
  quotedPostChance: 0.2, // bài có trích dẫn bài khác: mở bài gốc
  authorCardChance: 0.09, // rê chuột vào tên / avatar xem thẻ thông tin (~1/5 số lần đó bấm vào trang luôn)
  authorVisitChance: 0.03, // bấm thẳng vào trang người đăng
  otherTabChance: 0.3, // lúc định ghé Following: đổi sang tab riêng khác của tài khoản (VD "NFL") nếu có
  searchKeywords: [], // điền từ khoá riêng nếu muốn; để trống thì lấy từ thứ đang thấy trên feed
  searchInterestChance: 0.3, // bao nhiêu phần tìm theo chủ đề quan tâm của profile (xem xlv1_homeMemory.js), còn lại theo thứ đang thấy trên feed
  searchOwnListChance: 0.6, // có điền danh sách trên thì bao nhiêu phần lấy từ đó
  followingTabVisitChance: 0.1, // mỗi nhịp nền, xác suất ghé "Following" thay vì đọc/cuộn bình thường
  maxConsecutiveErrors: 5, // lỗi liên tiếp quá số này -- tự tải lại Home để hồi phục
  // Số lần TỐI ĐA thử goBack() để thoát khỏi trạng thái "trôi về login"
  // trong CẢ 1 phiên -- luồng login trên X có thể nhiều bước con, vượt
  // quá số này mà vẫn chưa thoát thì DỪNG hẳn phiên thay vì cứ goBack()
  // thêm (dễ lùi ra khỏi x.com luôn).
  maxLoginRecoveryAttempts: 3,
  // Sau mỗi chuyến đi/task (follow, post...) phải lướt Home thật ít nhất khoảng này rồi mới làm việc đặc biệt tiếp -- không làm dồn liền nhau.
  specialGapMsRange: [6000, 15000],
  // Script có "script timeout" (server truyền mốc hết giờ qua options.deadlineAt): còn ít giờ hơn (số task chưa chạy × số này + 30s)
  // thì không chờ mốc ngẫu nhiên của task + không mở chuyến đi mới nữa -- task còn lại làm ngay khi tới lượt, VẪN giữ nguyên
  // khoảng đọc/lướt specialGapMsRange giữa các việc (không rút ngắn thời gian đọc), task xong thì kết thúc phiên.
  taskTimeEstimateMs: 60000,
  minTimeLeftToStartTaskMs: 20000, // còn ít hơn số này thì không bắt đầu task mới nữa -- dừng phiên, task còn lại để lần chạy sau

  // [UPDATE U1] Ô "Show N posts" trên Home
  showNewPostsClickChance: 0.7, // thấy ô thì bấm với xác suất này (jitter theo hồ sơ), không bấm = "kệ nó"
  showNewPostsIgnoreMsRange: [15000, 40000], // đã "kệ" thì bao lâu sau mới xét lại -- không roll lại mỗi nhịp (roll mãi kiểu gì cũng trúng)
  showNewPostsScrollUpTicksRange: [2, 4], // số cú lướt lên sau khi bấm
  showNewPostsReadPauseMsRange: [2500, 7000], // "đợi 1 lúc" đọc bài mới trước khi lướt xuống lại

  // Nút xanh "... posted" / "See new posts" nổi trên đầu feed khi có bài mới (14/12/2026)
  newPostsPillClickChance: 0.35, // thấy nút thì bấm với xác suất này (jitter theo hồ sơ)
  newPostsPillIgnoreMsRange: [20000, 50000], // xét rồi thì bao lâu sau mới xét lại
  loadImageFactor: 1, // nhân chung cho tỉ lệ bấm "Load image" ở các trang ngoài Home (0 = không bấm)
  memoryDir: '', // nơi lưu trí nhớ giữa các lần chạy; trống = <DATA_DIR>/home-memory

  // [UPDATE U2] Explore
  exploreTabsRange: [1, 3], // số tab con của Explore xem trong 1 chuyến (skimmer tối đa 2)
  exploreOpenTrendChance: 0.65, // ở MỖI tab: xác suất bấm 1 trend vào xem (jitter nhẹ theo hồ sơ), không bấm thì chỉ lướt
  exploreStayFirstTabChance: 0.35, // tab đầu tiên: xác suất ở lại luôn tab đang mở sẵn (For you) thay vì bấm sang tab khác

  // [UPDATE U3] Settings -- tần suất SIÊU ÍT
  settingsVisitChance: 0.04, // xác suất CẢ PHIÊN có 1 chuyến vào Settings (jitter theo hồ sơ, kẹp 1%-8%)
  settingsMinSessionMs: 35000, // phiên ngắn hơn thì không vào Settings (1 chuyến Settings tốn ~15-30s)
  settingsSectionsRange: [1, 3], // số mục Settings xem trong 1 chuyến
  settingsOpenPivotChance: 0.35, // xác suất mở 1 mục con (trong danh sách trắng) của mỗi mục đang xem
};

// Tâm trạng phiên -- roll 1 LẦN DUY NHẤT mỗi khi gọi browseHomeVaried,
// ảnh hưởng xuyên suốt cả phiên. abandonChance = xác suất 1 chuyến đi
// bị "bỏ dở giữa chừng" thay vì đi hết số vòng đã định.
const MOOD_PRESETS = [
  { name: 'skimmer', weight: 0.3, readChance: [0.12, 0.28], likeChance: 0.14, burstChance: 0.32, abandonChance: 0.3 },
  { name: 'browser', weight: 0.42, readChance: [0.3, 0.5], likeChance: 0.22, burstChance: 0.14, abandonChance: 0.14 },
  { name: 'reader', weight: 0.28, readChance: [0.48, 0.68], likeChance: 0.3, burstChance: 0.05, abandonChance: 0.05 },
];

// Hệ số tăng/giảm xác suất "mở xem thêm" theo tâm trạng.
const OPEN_EXTRA_FACTOR = { skimmer: 0.6, browser: 1.0, reader: 1.5 };

// Click an toàn vào tweetText (né link/hashtag lồng bên trong) --
// KHÔNG còn phụ thuộc gì vào openTweetDetail.js nữa (file đó giờ
// chuyên biệt cho newFile_02.js, cần biết trước href bài đích cụ thể
// mà interactXHome.js không có, vì mở bài ngẫu nhiên).
const { pickSafeClickPoint } = require('xlv/xlv1_safeClickPoint');
const { humanPause } = require('common/helpers');
const homeMemory = require('xlv/xlv1_homeMemory'); // trí nhớ giữa các lần chạy + chủ đề quan tâm

async function dismissRandomNotice(page, log, deps) {
  if (!deps || !deps.clickVisibly) return; // [UPDATE U4] không có deps thì thôi, không văng TypeError giữa chừng
  let  elementA = page.locator('xpath=//*[text()="Happy X anniversary"]');
  let  elementB = page.locator('xpath=//*[text()="Celebrate with a post"]/ancestor::button[1]');

  let  hasA = await elementA.isVisible({ timeout: 500 }).catch(() => false);
  let  hasB = false; // [UPDATE U5] khai báo 1 lần ở đây -- trước đây chỉ khai báo trong khối if nên các lần gán sau tạo biến toàn cục ngầm
  if (hasA) {
    hasB = await elementB.isVisible({ timeout: 1000 }).catch(() => false);
    if (hasB) {
        await elementB.scrollIntoViewIfNeeded().catch(() => {});
        await deps.ambientMouseMove(page, deps.moveMouseVisibly);
       
        await deps.clickVisibly(page, elementB);
        log('[Home] Đã đóng thông báo.');
        await humanPause(page, 1000, 2000);
    }
  }

  elementA = page.locator('xpath=//*[text()="Updates to our Terms of Service"]');
  elementB = page.locator('xpath=//*[text()="Got it"]/ancestor::button[1]');

  hasA = await elementA.isVisible({ timeout: 500 }).catch(() => false);
  if (hasA) {
    hasB = await elementB.isVisible({ timeout: 1000 }).catch(() => false);
    if (hasB) {
        await elementB.scrollIntoViewIfNeeded().catch(() => {});
        await deps.ambientMouseMove(page, deps.moveMouseVisibly);
    
        await deps.clickVisibly(page, elementB);
        log('[Home] Đã đóng thông báo.');
        await humanPause(page, 1000, 2000);
    }
  }

  elementB = page.locator('xpath=//*[text()="Got it"]/ancestor::button[1]');

  hasB = await elementB.isVisible({ timeout: 1000 }).catch(() => false);
  if (hasB) {
      await elementB.scrollIntoViewIfNeeded().catch(() => {});
      await deps.ambientMouseMove(page, deps.moveMouseVisibly);

      await deps.clickVisibly(page, elementB);
      log('[Keep less relevant ads] Đã đóng thông báo.');
      await humanPause(page, 1000, 2000);
  }

  elementB = page.locator('xpath=//*[text()="Keep less relevant ads"]/ancestor::button[1]');

  hasB = await elementB.isVisible({ timeout: 1000 }).catch(() => false);
  if (hasB) {
      await elementB.scrollIntoViewIfNeeded().catch(() => {});
      await deps.ambientMouseMove(page, deps.moveMouseVisibly);

      await deps.clickVisibly(page, elementB);
      log('[Keep less relevant ads] Đã đóng thông báo.');
      await humanPause(page, 1000, 2000);
  }


  elementA = page.locator('xpath=//*[text()="An update to your data-sharing settings"]');
  elementB = page.locator('xpath=//*[normalize-space(text())="OK"]/ancestor::button[1]');

  hasA = await elementA.isVisible({ timeout: 500 }).catch(() => false);
  if (hasA) {
    hasB = await elementB.isVisible({ timeout: 1000 }).catch(() => false);
    if (hasB) {
        await elementB.scrollIntoViewIfNeeded().catch(() => {});
        await deps.ambientMouseMove(page, deps.moveMouseVisibly);

        await deps.clickVisibly(page, elementB);
        log('[Home] Đã đóng thông báo.');
        await humanPause(page, 1000, 2000);
    }
  }

  elementB = page.locator('xpath=//*[text()="Yes, that is my number"]/ancestor::button[1]');

  hasB = await elementB.isVisible({ timeout: 1000 }).catch(() => false);
  if (hasB) {
      await elementB.scrollIntoViewIfNeeded().catch(() => {});
      await deps.ambientMouseMove(page, deps.moveMouseVisibly);
      await deps.clickVisibly(page, elementB);
      log('[Keep less relevant ads] Đã đóng thông báo.');
      await humanPause(page, 1000, 2000);
  }

}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function randomInt(min, max) {
  return Math.floor(randomBetween(min, max + 1));
}

// Jitter 1 số theo tỉ lệ % (giữ dấu, có thể kẹp min/max an toàn) --
// dùng để tạo "hồ sơ hành vi" hơi lệch nhau giữa các lần require() thay
// vì mọi nơi đều rút đúng 1 con số cố định trong CONFIG.
function jitterValue(base, jitterRatio, min, max) {
  const factor = 1 + (Math.random() * 2 - 1) * jitterRatio;
  let v = base * factor;
  if (min !== undefined) v = Math.max(min, v);
  if (max !== undefined) v = Math.min(max, v);
  return v;
}

function normalizeWeights(weights) {
  const total = weights.reduce((s, w) => s + w, 0);
  return weights.map((w) => w / total);
}

// -------------------------------------------------------------------
// "HỒ SƠ HÀNH VI" -- vấn đề cần giải quyết: MỌI lần require() module
// này (mọi tài khoản, mọi lần chạy) đều rút xác suất/khoảng random từ
// ĐÚNG 1 bộ tham số cố định trong CONFIG/MOOD_PRESETS. Trong 1 phiên
// đơn lẻ, việc này không thấy được (đã có random rất nhiều tầng). Nhưng
// gộp NHIỀU phiên/NHIỀU tài khoản lại so sánh thống kê thì sẽ lộ ra: bất
// kỳ 2 tài khoản nào cũng có "P(mood=skimmer) = đúng 30.0%", "trọng số
// ghé Explore = đúng 3/10" -- giống hệt nhau tuyệt đối, điều không xảy
// ra ở 1 quần thể người dùng thật (mỗi người có xu hướng hơi khác nhau).
//
// createProfile() tạo 1 bộ tham số ĐÃ JITTER nhẹ (~15-50% tuỳ tham số,
// xem từng dòng) quanh các con số nền -- mô phỏng "tài khoản/thiết bị
// này có xu hướng hơi khác tài khoản kia" 1 cách hợp lý (không lệch quá
// đà tới mức phá vỡ chủ đích thiết kế ban đầu, ví dụ Explore vẫn luôn
// được ưu tiên hơn Bookmarks, chỉ là mức độ chênh lệch cụ thể thay đổi
// theo từng hồ sơ).
//
// PROFILE (hằng số module-level bên dưới) được tính CHÍNH XÁC 1 LẦN khi
// module này được require() -- theo đúng ghi chú ở đầu file, server.js
// xoá cache module này mỗi lần gọi lại, nghĩa là MỖI LẦN require() lại
// (mỗi tài khoản/batch chạy) sẽ tự nhận 1 hồ sơ mới, trong khi bên
// trong CÙNG 1 lần require() đó (cùng 1 tài khoản, xuyên suốt các phiên
// browseHomeVaried() gọi liên tiếp cho tới lần xoá cache kế tiếp), hồ
// sơ giữ NGUYÊN -- tạo ra "tính cách" nhất quán hợp lý trong ngắn hạn,
// đúng như hành vi 1 người dùng thật (không đổi tính cách liên tục).
//
// Các hàm rollSessionMood/pickWeightedExcursions/ambientPoint bên dưới
// đều nhận profile qua tham số, mặc định dùng PROFILE của module --
// cho phép script kiểm chứng (verify-profile-diversity.js) truyền vào
// nhiều profile khác nhau để đo độ đa dạng giữa các "tài khoản" mô
// phỏng, mà không đụng gì tới luồng chạy thật.
function createProfile() {
  // Bản mood ĐÃ jitter riêng cho hồ sơ này -- không chỉ TRỌNG SỐ chọn
  // mood nào (moodWeights bên dưới), mà cả CƯỜNG ĐỘ hành vi bên trong
  // mỗi mood cũng jitter theo hồ sơ: 2 hồ sơ cùng là "reader" vẫn có
  // thể đọc kỹ nhiều/ít khác nhau 1 chút, like nhiều/ít khác nhau 1
  // chút -- không phải MỌI "reader" trên đời đều đọc kỹ ở đúng 1 mức
  // độ giống hệt nhau.
  const moods = MOOD_PRESETS.map((m) => {
    const r0 = jitterValue(m.readChance[0], 0.15, 0.02, 0.95);
    const r1 = jitterValue(m.readChance[1], 0.15, 0.02, 0.95);
    return {
      ...m,
      readChance: [Math.min(r0, r1), Math.max(r0, r1)], // đảm bảo vẫn đúng thứ tự [min,max] sau khi jitter độc lập
      likeChance: jitterValue(m.likeChance, 0.2, 0.02, 0.6),
      burstChance: jitterValue(m.burstChance, 0.2, 0.01, 0.6),
      abandonChance: jitterValue(m.abandonChance, 0.2, 0.01, 0.6),
    };
  });

  return {
    // Trọng số tâm trạng phiên -- jitter ±25%, kẹp sàn 0.03 để không
    // loại hẳn mood nào khỏi 1 hồ sơ cụ thể, rồi chuẩn hoá lại tổng = 1.
    moodWeights: normalizeWeights(moods.map((m) => jitterValue(m.weight, 0.25, 0.03))),
    moods, // rollSessionMood() trả về từ đây, KHÔNG phải MOOD_PRESETS gốc nữa
    // Trọng số loại chuyến đi -- jitter ±30%, sàn 0.2 để loại nào cũng
    // còn cơ hội được chọn (không tới mức 1 hồ sơ không bao giờ ghé
    // Bookmarks chẳng hạn).
    excursionTypeWeights: Object.fromEntries(
      Object.entries(CONFIG.excursionTypeWeights).map(([name, w]) => [name, jitterValue(w, 0.3, 0.2)])
    ),
    // Trọng số SỐ LƯỢNG chuyến đi (0..5) -- jitter ±25%, sàn 0.01 --
    // có hồ sơ có xu hướng hay "dạo" nhiều tab hơn hồ sơ khác 1 chút.
    excursionCountWeights: normalizeWeights(CONFIG.excursionCountWeights.map((w) => jitterValue(w, 0.25, 0.01))),
    // Xác suất ghé Following mỗi nhịp nền -- jitter ±50% quanh 0.1,
    // kẹp trong [0.02, 0.22] -- có hồ sơ gần như không bao giờ đụng tới
    // Following, có hồ sơ ghé khá thường xuyên.
    followingTabVisitChance: jitterValue(CONFIG.followingTabVisitChance, 0.5, 0.02, 0.22),
    // Margin an toàn cho "điểm di chuột ngẫu nhiên" trong viewport --
    // jitter ±35% quanh 0.12, kẹp [0.05, 0.22].
    ambientMarginRatio: jitterValue(0.12, 0.35, 0.05, 0.22),
    // [UPDATE U1/U3] mỗi hồ sơ có xu hướng riêng: có người hay bấm "Show posts" hơn, có người hầu như không vào Settings
    showNewPostsClickChance: jitterValue(CONFIG.showNewPostsClickChance, 0.2, 0.4, 0.9),
    newPostsPillClickChance: jitterValue(CONFIG.newPostsPillClickChance, 0.35, 0.15, 0.6),
    settingsVisitChance: jitterValue(CONFIG.settingsVisitChance, 0.4, 0.01, 0.08),
    exploreOpenTrendChance: jitterValue(CONFIG.exploreOpenTrendChance, 0.1, 0.5, 0.8), // [UPDATE U2] ~58-72% tuỳ hồ sơ
  };
}

// Hồ sơ hành vi CỦA LẦN require() NÀY -- xem giải thích chi tiết ở
// createProfile() ngay phía trên.
const PROFILE = createProfile();

// Random "giống người" hơn random đều -- cộng 3 số random đều rồi lấy
// trung bình, xấp xỉ phân phối chuông (Irwin-Hall). Ưu tiên giá trị
// GIỮA khoảng, giảm cảm giác "phẳng" của random đều tuyệt đối.
function humanBetween(min, max) {
  const r = (Math.random() + Math.random() + Math.random()) / 3;
  return min + r * (max - min);
}

// Xáo mảng kiểu Fisher-Yates -- .sort(() => Math.random()-0.5) bị lệch
// phân phối (không đều thật sự), dùng cách đúng chuẩn hơn.
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Điểm ngẫu nhiên bên trong viewport HIỆN TẠI (có margin an toàn khỏi
// mép) -- dùng cho mọi lần "di chuột ngẫu nhiên" (ambient move) giữa
// các hành động. TRƯỚC ĐÂY mọi nơi gọi đều dùng 1 khung toạ độ TUYỆT
// ĐỐI cố định (300-900, 200-500) bất kể kích thước viewport thực tế,
// bất kể phiên/lần chạy nào -- gộp nhiều phiên lại sẽ lộ ra 1 "cụm" vị
// trí chuột giống hệt nhau mọi lúc, kiểu dấu vân tay thống kê dễ bị
// phát hiện dù từng hành động cụ thể đã random.
function ambientPoint(page, marginRatio = PROFILE.ambientMarginRatio) {
  const size = page.viewportSize() || { width: 1280, height: 800 };
  const marginX = size.width * marginRatio;
  const marginY = size.height * marginRatio;
  return {
    x: marginX + Math.random() * Math.max(1, size.width - marginX * 2),
    y: marginY + Math.random() * Math.max(1, size.height - marginY * 2),
  };
}

// "Tay rảnh" giữa các lượt cuộn (sửa 27/11/2026). Người thật lướt X: phần lớn
// thời gian tay để YÊN trên chuột chỉ lăn; thỉnh thoảng xê dịch nhẹ; thỉnh
// thoảng dời con trỏ ra khe trống cạnh cột bài cho khỏi che chữ rồi để yên ở
// đó vài nhịp; vừa bấm menu / nút ở xa thì đưa tay về giữa nội dung. Trước
// đây mỗi lần gọi là bay tới 1 điểm ngẫu nhiên bất kỳ trên màn hình (3-5s,
// có khi sang tận cột trend), rồi chỉ lăn ~80ms.
// Ngẫu nhiên nhiều lớp: tỉ lệ để yên / dời ra mép + phía hay dời theo thói
// quen của profile, lệch theo từng lần chạy (persona() trong xlv1_humanInput);
// từng lần xê dịch rút thăm riêng; dời ra mép rồi thì để yên 2-6 nhịp (theo đà,
// không rút thăm lại mỗi nhịp).
// Trang nhiều cột cuộn riêng (Settings, Messages) giữ cách cũ -- lăn khi con
// trỏ nằm sai cột là cuộn nhầm cột (xem moveMouseInto).
async function ambientMouseMove(page, moveMouseVisibly) {
  if (/\/(settings|messages|i\/chat)(\/|$|\?)/.test(page.url())) {
    const p = ambientPoint(page);
    return moveMouseVisibly(page, p.x, p.y);
  }
  const habit = require('common/xlv1_humanInput').persona(page);
  const hand = page.__idleHand || (page.__idleHand = { parkedBeats: 0 });
  const vp = page.viewportSize() || { width: 1280, height: 800 };
  const col = await page.locator('[data-testid="primaryColumn"]').first().boundingBox({ timeout: 500 }).catch(() => null); // trang không phải X (Telegram...) -> không có cột này, đừng chờ mặc định 30s
  const area = col && col.width > 200 ? { x: col.x, w: col.width } : { x: vp.width * 0.3, w: vp.width * 0.4 };
  const yMin = vp.height * 0.15, yMax = vp.height * 0.85;
  const clampY = (y) => Math.min(yMax, Math.max(yMin, y));
  const cur = page.__cursorPos;
  const gutter = 30; // khe trống 2 bên cột bài (giữa menu trái / cột trend phải) cũng tính là "đang ở chỗ đọc"
  const inArea = cur && cur.x >= area.x - gutter && cur.x <= area.x + area.w + gutter && cur.y >= yMin && cur.y <= yMax;

  // Chuột đang ở ngoài chỗ đọc (vừa bấm menu trái, nút ở góc...) -> đưa tay về giữa nội dung
  if (!inArea) {
    hand.parkedBeats = 0;
    return moveMouseVisibly(page, area.x + area.w * randomBetween(0.3, 0.75), randomBetween(yMin + 60, yMax - 60));
  }
  // Đang để con trỏ ở khe trống cho khỏi che chữ -- để yên đó thêm vài nhịp
  if (hand.parkedBeats > 0) { hand.parkedBeats--; return; }

  const r = Math.random();
  if (r < habit.handStill) return; // tay để yên trên chuột, chỉ lăn
  if (r < habit.handStill + habit.handPark) {
    // Dời ra khe trống phía quen tay (thỉnh thoảng phía kia), không đè lên avatar / tên người đăng (tránh bật hover card)
    const side = Math.random() < 0.85 ? Math.sign(habit.parkSide) : -Math.sign(habit.parkSide);
    const x = side < 0 ? area.x - randomBetween(6, gutter - 6) : area.x + area.w + randomBetween(6, gutter - 6);
    hand.parkedBeats = randomInt(2, 6);
    return moveMouseVisibly(page, Math.min(vp.width - 5, Math.max(5, x)), clampY(cur.y + randomBetween(-120, 120)));
  }
  // Xê dịch nhẹ 20-120px quanh chỗ đang đứng (hơi thiên về chiều dọc -- tay trượt theo hướng cuộn)
  const d = randomBetween(20, 120), a = Math.random() * Math.PI * 2;
  const x = Math.min(area.x + area.w + gutter - 4, Math.max(area.x - gutter + 4, cur.x + Math.cos(a) * d * 0.7));
  return moveMouseVisibly(page, x, clampY(cur.y + Math.sin(a) * d));
}

function rollSessionMood(profile = PROFILE) {
  const r = Math.random();
  let acc = 0;
  for (let i = 0; i < profile.moods.length; i++) {
    acc += profile.moodWeights[i];
    if (r < acc) return profile.moods[i];
  }
  return profile.moods[profile.moods.length - 1];
}

// Hệ số "ở lại lâu hơn hay ít hơn" theo tâm trạng, dùng để nhân vào các
// khoảng dwell time trong chuyến đi.
function moodDwellScale(mood) {
  if (mood.name === 'skimmer') return randomBetween(0.55, 0.85);
  if (mood.name === 'reader') return randomBetween(1.15, 1.6);
  return randomBetween(0.85, 1.2);
}

// Phân phối số lượng "chuyến đi" trong 1 phiên, mặc định dùng
// CONFIG.excursionCountWeights nhưng cho phép truyền trọng số riêng
// theo hồ sơ (PROFILE.excursionCountWeights) để mỗi hồ sơ có xu hướng
// "dạo" nhiều/ít tab hơi khác nhau.
function rollExcursionCount(max, weights = CONFIG.excursionCountWeights) {
  const r = Math.random();
  let acc = 0;
  for (let i = 0; i <= max; i++) {
    acc += weights[i] ?? 0;
    if (r < acc) return i;
  }
  return max;
}

// Chọn ngẫu nhiên "count" loại chuyến đi KHÔNG lặp, có TRỌNG SỐ khác
// nhau theo CONFIG.excursionTypeWeights (rút không hoàn lại) -- trước
// đây mọi loại có xác suất bằng nhau, không khớp thực tế dùng X hàng
// ngày (Notifications/Explore được ghé nhiều hơn Messages/Bookmarks).
// Thứ tự trả về CHƯA phải thứ tự sẽ diễn ra trong phiên -- gọi
// shuffle() lên kết quả này ở nơi gọi để random hoá thứ tự riêng.
function pickWeightedExcursions(count, profile = PROFILE) {
  const pool = Object.keys(profile.excursionTypeWeights).map((name) => ({
    name,
    weight: profile.excursionTypeWeights[name],
  }));
  const picked = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const total = pool.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) {
      if (r < pool[idx].weight) break;
      r -= pool[idx].weight;
    }
    picked.push(pool[idx].name);
    pool.splice(idx, 1);
  }
  return picked;
}

// Cuộn có "quán tính" -- chia 1 lượt cuộn thành 3-5 tick nhỏ giảm dần
// (tick đầu mạnh nhất, nhẹ dần) thay vì 1 cú wheel(    ) delta lớn duy
// nhất, giống cảm giác cuộn chuột/trackpad thật có đà, chậm dần chứ
// không dừng đột ngột.
async function momentumScroll(page, totalDelta) {
  // Nấc lăn thật (deltaY 100/nấc, nhịp theo số đo /input-test) -- xem xlv1_humanInput.js. Bản cũ chia delta thành vài tick SỐ LẺ.
  await require('common/xlv1_humanInput').humanWheel(page, totalDelta);
}

// Vài cú cuộn liên tiếp gần nhau, không dừng đọc -- mô phỏng lúc đang
// "lướt nhanh" tìm cái gì đó hoặc chán, khác hẳn nhịp cuộn-đơn bình
// thường bên dưới. (Khác momentumScroll: đây là NHIỀU lượt cuộn ý định
// riêng biệt liên tiếp, không phải 1 lượt chia nhỏ.)
async function scrollBurst(page, ticks, minDelta, maxDelta, minPause, maxPause) {
  for (let i = 0; i < ticks; i++) {
    await require('common/xlv1_humanInput').humanWheel(page, randomBetween(minDelta, maxDelta)); // nấc 100 thật, không gửi số lẻ
    if (i < ticks - 1) await page.waitForTimeout(randomBetween(minPause, maxPause));
  }
}

// Đôi khi "chán" bỏ dở giữa chừng 1 chuyến đi, không làm hết số vòng
// (cuộn/bấm) đã định -- tần suất phụ thuộc tâm trạng phiên.
function maybeAbandonEarly(mood, plannedCount) {
  if (plannedCount <= 1) return plannedCount;
  if (Math.random() < mood.abandonChance) {
    return randomInt(1, plannedCount - 1);
  }
  return plannedCount;
}

// Lấy phần tử ĐẦU TIÊN trong danh sách khớp mà thực sự đang nằm trong
// viewport hiện tại -- tránh trúng item đã cuộn qua khỏi màn hình
// nhưng DOM ảo hoá của X còn giữ lại (dễ xảy ra sau khi vừa cuộn).
// Trả về null nếu không có item nào trong viewport.
async function firstVisibleLocator(page, locator) {
  const rects = await locator
    .evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height };
    }))
    .catch(() => []);
  const vh = await page.evaluate(() => window.innerHeight).catch(() => 900);
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (r.height > 0 && r.bottom > 0 && r.top < vh) {
      return locator.nth(i);
    }
  }
  return null;
}

// Thời gian dừng đọc KỸ 1 bài (thêm 27/11/2026), theo cách người thật đọc feed:
//   liếc tên người đăng 1-2.5s + đọc chữ theo độ dài (tốc độ đọc riêng của profile, lệch theo lần chạy và theo từng bài)
//   + nhìn ảnh 1-3s (nhiều ảnh lâu hơn) + video: hay dừng xem 3-7s hoặc chỉ liếc rồi đi tiếp (tuỳ tính tò mò của profile)
//   + bài dài bị cắt "Show more": phần lớn chỉ đọc lướt đoạn đầu.
// Nhân theo tâm trạng phiên (moodDwellScale, giống Explore / Profile), kẹp 2-18s. Theo đà: vừa đọc rất lâu 1 bài thì vài bài
// sau đọc nhanh hơn chút rồi dần về nhịp cũ (page.__readMomentum). Không lấy được bài thì dừng 2-5s như đang nhìn chung chung.
async function tweetReadMs(page, tweet, mood) {
  const habit = require('common/xlv1_humanInput').persona(page);
  const info = tweet ? await tweet.evaluate((el) => {
    const text = el.querySelector('[data-testid="tweetText"]');
    return {
      chars: text ? text.innerText.length : 0,
      photos: el.querySelectorAll('[data-testid="tweetPhoto"]').length,
      video: !!el.querySelector('[data-testid="videoPlayer"]'),
      more: !!el.querySelector('[data-testid="tweet-text-show-more-link"]'),
    };
  }).catch(() => null) : null;

  let ms;
  if (!info) {
    ms = humanBetween(2000, 5000);
  } else {
    const cps = habit.readCps * randomBetween(0.85, 1.15); // bài dễ đọc nhanh, bài khó đọc chậm
    ms = humanBetween(1000, 2500);
    ms += (info.chars / cps) * 1000 * (info.more ? randomBetween(0.55, 0.9) : 1);
    if (info.photos) ms += humanBetween(1000, 3000) * habit.mediaCuriosity * (info.photos > 1 ? randomBetween(1.2, 1.6) : 1);
    if (info.video) ms += Math.random() < Math.min(0.9, 0.45 * habit.mediaCuriosity) ? humanBetween(3000, 7000) : humanBetween(500, 1500);
  }
  const momentum = page.__readMomentum || 1;
  ms = Math.min(18000, Math.max(2000, ms * moodDwellScale(mood) * momentum));
  page.__readMomentum = ms > 9000 ? randomBetween(0.65, 0.85) : Math.min(1, momentum + randomBetween(0.08, 0.2));
  return ms;
}

// Tab "For you" / "Following" trên đầu Home -- role tab chuẩn ARIA + tên khớp chính xác (thay cho xpath theo chữ, 27/11/2026).
function homeTab(page, name) {
  return page.getByRole('tab', { name: new RegExp(`^${name}$`, 'i') }).first();
}

// Đang ở ĐÚNG trang Home: URL /home + thấy tab "For you". Phải xét cả URL vì trang Explore cũng có 1 tab tên "For you".
function isHomeUrl(page) {
  try { return /^\/home\/?$/.test(new URL(page.url()).pathname); } catch (_) { return false; }
}
async function isOnHome(page) {
  return isHomeUrl(page) && await homeTab(page, 'For you').isVisible().catch(() => false);
}

// Bấm, trả về true nếu bấm được, false nếu hụt (bị che / biến mất) -- nơi gọi PHẢI xét kết quả: hụt thì lướt tiếp như người
// thật, không đứng chờ / bấm Esc / lùi trang như thể đã mở (14/12/2026). Trang đã đóng thì vẫn báo lỗi để dừng phiên.
async function tryClick(page, target, clickVisibly, log, what) {
  try {
    return (await clickVisibly(page, target, 4000)) !== false; // bài vừa trôi mất thì bỏ qua sớm, không đứng chờ 15s mặc định
  } catch (err) {
    if (page.isClosed()) throw err;
    log(`[browse] Bấm hụt ${what} (${String(err.message).split('\n')[0].slice(0, 80)}) -- bỏ qua, lướt tiếp.`);
    return false;
  }
}

// Đường dẫn của bài (link ở chỗ ghi giờ đăng) -- dùng làm "tên" bài để nhớ đã đọc / like / mở trong phiên này. Quảng cáo không có giờ -> null.
async function tweetKey(tweet) {
  return tweet.locator('a[href*="/status/"]:has(time)').first().getAttribute('href', { timeout: 500 }).catch(() => null);
}
// Sổ nhớ của phiên: bài nào đã đọc kỹ / đã like / đã mở (ảnh, bài báo, chi tiết)
function postMemory(page) {
  const b = page.__browse || (page.__browse = { start: Date.now(), end: () => Infinity, fatigue: 0, endQuietMs: 0 });
  return b.memory || (b.memory = { read: new Set(), liked: new Set(), opened: new Set() });
}

// Chờ trang vừa mở hiện nội dung THẬT rồi mới đọc / lăn (14/12/2026, trước đây chờ cứng 1-3s nên hay rời Chat / thông báo khi còn vòng xoay).
// Kiên nhẫn có hạn, rút mỗi lần theo tâm trạng: quá lâu thì chán, trả về false để nơi gọi đi ra.
// Trả về 'loaded' / 'empty' (tải xong nhưng trang trống, VD chưa có bookmark nào -- liếc rồi ra, đừng lăn trang trống) / false (chán, bỏ).
// opts.ready: hàm tự kiểm tra đã tải xong, thay cho cách nhìn mặc định (Chat nằm trong khung riêng).
// opts.from: địa chỉ trang cũ -- còn ở địa chỉ đó thì nội dung đang thấy là của trang cũ, chưa tính. opts.home: cho phép đang ở Home (đổi tab trên Home).
// Chỉ xét cột giữa -- cột phải cũng có trend / gợi ý follow, hiện sẵn từ trang trước.
const inColumn = (...sels) => sels.map((x) => `[data-testid="primaryColumn"] ${x}`).join(', ');
const PAGE_CONTENT = inColumn('[data-testid="tweet"]', '[data-testid="notification"]', '[data-testid="UserCell"]', '[data-testid="trend"]');
async function waitLoaded(page, log, mood, what, opts = {}) {
  const t0 = Date.now();
  const patience = humanBetween(6000, 13000) * (mood.name === 'skimmer' ? 0.7 : mood.name === 'reader' ? 1.15 : 1);
  const content = page.locator(opts.sel || PAGE_CONTENT);
  let result = 'loaded';
  for (let quiet = 0; ;) {
    if (page.isClosed()) throw new Error('waitLoaded(): trang đã bị đóng.');
    if (opts.ready) {
      if (!isHomeUrl(page) && await opts.ready().catch(() => false)) break;
    } else if ((opts.home || !isHomeUrl(page)) && page.url() !== opts.from) {
      const seen = await content.evaluateAll((els) => els.some((el) => { const r = el.getBoundingClientRect(); return r.height > 10 && r.width > 10 && r.bottom > 60 && r.top < window.innerHeight - 20; })).catch(() => false);
      if (seen) break;
      // Trang trống thật (chưa có bookmark nào, tài khoản khoá...): không còn vòng xoay + có chữ, 3 lần nhìn liền đều vậy
      const settled = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="primaryColumn"]') || document.querySelector('main');
        if (!root) return false;
        const spinning = [...root.querySelectorAll('[role="progressbar"]')].some((el) => { const r = el.getBoundingClientRect(); return r.height > 10 && r.bottom > 0 && r.top < window.innerHeight; });
        return !spinning && root.innerText.trim().length > 60;
      }).catch(() => false);
      quiet = settled ? quiet + 1 : 0;
      if (quiet >= 3) { result = 'empty'; break; }
    }
    if (Date.now() - t0 > patience) { log(`[browse] ${what} tải lâu quá (${Math.round((Date.now() - t0) / 1000)}s) -- chán, không xem nữa.`); return false; }
    await page.waitForTimeout(randomBetween(250, 450));
  }
  if (Date.now() - t0 > 3000) log(`[browse] Đợi ${what} tải xong (${((Date.now() - t0) / 1000).toFixed(1)}s).`);
  return result;
}

// Vào 1 trang để lướt: chờ tải. Trang trống thì liếc 1-3s rồi thôi. Trả về true nếu có gì để xem.
async function somethingToRead(page, log, mood, what, opts = {}) {
  const state = await waitLoaded(page, log, mood, what, opts);
  if (state !== 'empty') return !!state;
  log(`[browse] ${what}: chưa có gì -- liếc rồi ra.`);
  await page.waitForTimeout(humanBetween(1000, 3000));
  return false;
}

// Đang lướt trang KHÁC Home (tìm kiếm, trang cá nhân, chi tiết bài, History...): thỉnh thoảng bấm "Load image" cho ảnh mờ đang nhìn hiện rõ.
// Không đụng ảnh của quảng cáo (bài không có giờ đăng). chance còn nhân theo độ tò mò ảnh của profile.
async function loadVisibleImage(page, mood, chance) {
  const b = page.__browse;
  if (!b || !b.click || !hasTime(page, 5000)) return false;
  if (Math.random() >= Math.min(0.85, chance * CONFIG.loadImageFactor * require('common/xlv1_humanInput').persona(page).mediaCuriosity)) return false;
  const buttons = page.locator('[data-testid="primaryColumn"]').getByRole('button', { name: /^Load image\b/i });
  const list = await buttons.evaluateAll((els) => els.map((el, i) => {
    const r = el.getBoundingClientRect(), cy = r.top + r.height / 2, t = el.closest('[data-testid="tweet"]');
    const top = document.elementFromPoint(r.left + r.width / 2, cy);
    return { i, off: Math.abs(cy - window.innerHeight * 0.45), ok: r.height > 0 && cy > 90 && cy < window.innerHeight - 40 && !!top && el.contains(top) && !(t && !t.querySelector('a[href*="/status/"] time')) };
  })).catch(() => []);
  const pick = list.filter((x) => x.ok).sort((x, y) => x.off - y.off)[0]; // ảnh gần giữa màn hình nhất
  if (!pick) return false;
  if (!(await tryClick(page, buttons.nth(pick.i), b.click, b.log, 'nút Load image'))) return false;
  for (const t0 = Date.now(); Date.now() - t0 < 8000;) {
    if ((await buttons.count().catch(() => list.length)) < list.length) {
      b.log('[browse] Bấm Load image cho ảnh hiện rõ (ngoài Home).');
      await page.waitForTimeout(humanBetween(1200, 3800) * moodDwellScale(mood));
      return true;
    }
    await page.waitForTimeout(250);
  }
  return false;
}

// Bấm vào phần chữ của bài để mở. Rê chuột tới nơi rồi MỚI chốt điểm (cách link ít nhất vài px): feed vừa xê dịch (bài mới chèn vào, ảnh vừa tải) thì ngắm lại, tối đa 3 lần
// (14/12/2026, trước đây chốt điểm trước khi rê chuột / đóng popup nên có lúc bấm trúng avatar). Né link / hashtag / @tên nằm trong chữ.
async function clickTweetText(page, text, moveMouseVisibly, clickVisibly, log, deps, what) {
  await dismissRandomNotice(page, log, deps);
  for (let i = 0; i < 3; i++) {
    if (!(await centerInView(page, text))) return false;
    const point = await pickSafeClickPoint(text).catch(() => null);
    const before = await text.boundingBox({ timeout: 1000 }).catch(() => null);
    if (!point || !before) return false;
    await moveMouseVisibly(page, point.x, point.y);
    await page.waitForTimeout(randomBetween(80, 260));
    const now = await text.boundingBox({ timeout: 1000 }).catch(() => null);
    const steady = now && Math.abs(now.x - before.x) < 3 && Math.abs(now.y - before.y) < 3;
    const onText = steady && await text.evaluate((el, p) => { return [[0, 0], [-5, 0], [5, 0], [0, -4], [0, 4]].every(([dx, dy], i) => { const t = document.elementFromPoint(p.x + dx, p.y + dy); return i ? !t || !t.closest('a') || !el.contains(t) : !!t && el.contains(t) && !t.closest('a'); }); }, { x: point.x, y: point.y }, { timeout: 1000 }).catch(() => false);
    if (onText) return tryClick(page, point, clickVisibly, log, what);
  }
  log(`[browse] Chưa ngắm trúng ${what} (feed xê dịch / bị che) -- thôi.`);
  return false;
}

// Đang ở trang chi tiết bài / bài báo: đọc 1 lúc rồi lăn xuống xem bình luận / đọc tiếp. Số cú lăn rút mỗi lần theo tâm trạng,
// có lúc chỉ đọc rồi ra luôn, có lúc kéo ngược lên 1 chút trước khi ra. Trả về số cú đã lăn.
async function readDetail(page, moveMouseVisibly, mood, maxScrolls) {
  const scale = moodDwellScale(mood);
  if (!(await waitLoaded(page, page.__browse?.log || (() => {}), mood, 'bài'))) return 0;
  await page.waitForTimeout(humanBetween(1500, 4000) * scale);
  await loadVisibleImage(page, mood, 0.5);
  const n = maybeAbandonEarly(mood, randomInt(0, mood.name === 'skimmer' ? Math.max(1, maxScrolls - 1) : maxScrolls));
  for (let i = 0; i < n; i++) {
    if (Math.random() < 0.4) await ambientMouseMove(page, moveMouseVisibly);
    await momentumScroll(page, randomBetween(220, 600));
    await page.waitForTimeout(humanBetween(1000, 3600) * scale);
    await loadVisibleImage(page, mood, 0.15);
  }
  if (n > 1 && Math.random() < 0.2) {
    await momentumScroll(page, -randomBetween(150, 500));
    await page.waitForTimeout(randomBetween(500, 1500));
  }
  return n;
}

// X bật "Data saver": ảnh hiện mờ, giữa ảnh có nút "Load image" đè lên -- phải bấm nút đó cho ảnh hiện ra rồi mới mở xem được (14/12/2026,
// trước đây bấm thẳng vào ảnh nên báo "bị che"). Chỉ bấm nút nằm ĐÚNG trên `media` (bài nhiều ảnh thì mỗi ảnh 1 nút).
// Trả về 'none' (ảnh không có nút) / 'loaded' (đã bấm, ảnh hiện ra) / 'failed'.
async function loadBlurredImage(page, tweet, media, clickVisibly, log) {
  const box = await media.boundingBox({ timeout: 1000 }).catch(() => null);
  if (!box) return 'failed';
  const buttons = tweet.getByRole('button', { name: /^Load image\b/i });
  const n = await buttons.count().catch(() => 0);
  for (let i = 0; i < n; i++) {
    const b = await buttons.nth(i).boundingBox({ timeout: 500 }).catch(() => null);
    if (!b) continue;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    if (cx < box.x || cx > box.x + box.width || cy < box.y || cy > box.y + box.height) continue;
    if (!(await tryClick(page, buttons.nth(i), clickVisibly, log, 'nút Load image'))) return 'failed';
    // Bấm xong nút biến mất = ảnh đã tải. Chờ theo số nút (nút thứ i sau khi mất sẽ là nút của ảnh khác).
    for (const t0 = Date.now(); Date.now() - t0 < 8000;) {
      if ((await buttons.count().catch(() => n)) < n) { log('[browse] Bấm Load image cho ảnh hiện rõ.'); return 'loaded'; }
      await page.waitForTimeout(250);
    }
    return 'failed';
  }
  return 'none';
}

// Tâm phần tử có nằm trong phần nhìn thấy không (dưới thanh tab dính trên đầu Home) -- người chỉ bấm thứ mình đang nhìn thấy.
async function centerInView(page, locator) {
  const b = await locator.boundingBox({ timeout: 1000 }).catch(() => null);
  if (!b) return false;
  const vh = await page.evaluate(() => window.innerHeight).catch(() => 0);
  const cy = b.y + b.height / 2;
  return cy > 70 && cy < vh - 20;
}

// Khung toạ độ các bài đang có trên DOM (đã sắp theo vị trí trên màn hình) + chiều cao viewport.
async function tweetRects(page) {
  const tweets = page.locator('[data-testid="tweet"]');
  const rects = await tweets.evaluateAll((els) => els.map((el, i) => {
    const r = el.getBoundingClientRect();
    return { i, top: r.top, bottom: r.bottom, height: r.height };
  })).catch(() => []);
  const vh = await page.evaluate(() => window.innerHeight).catch(() => 900);
  return { tweets, rects: rects.filter((r) => r.height > 0).sort((a, b) => a.top - b.top), vh };
}

// Bài "đang nằm trong tầm mắt" = bài chiếm nhiều diện tích nhìn thấy nhất (người đọc nhìn vào bài rõ nhất,
// không phải bài trên cùng đang bị cắt mất nửa). Trả về { tweet, rect, vh } hoặc null.
async function mostVisibleTweet(page) {
  const { tweets, rects, vh } = await tweetRects(page);
  let best = null, bestVis = 0;
  for (const r of rects) {
    const vis = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    if (vis > bestVis) { bestVis = vis; best = r; }
  }
  return best && bestVis > 40 ? { tweet: tweets.nth(best.i), rect: best, vh } : null;
}

// Cuộn xuống theo CHIỀU CAO BÀI: đưa bài kế tiếp (đôi khi bỏ qua 1-2 bài) lên vùng mắt hay đọc (~15-32% màn hình,
// dưới thanh tab dính trên đầu). Lệch ±15% vì tay lăn không bao giờ chính xác. Không đo được thì cuộn khoảng ngẫu nhiên như cũ.
async function scrollByPost(page) {
  const { rects, vh } = await tweetRects(page);
  const eye = Math.max(120, vh * randomBetween(0.15, 0.32));
  const below = rects.filter((r) => r.top > eye + 40);
  const skip = Math.random() < 0.65 ? 0 : (Math.random() < 0.75 ? 1 : 2);
  const target = below[Math.min(skip, below.length - 1)];
  const delta = target ? (target.top - eye) * randomBetween(0.85, 1.15) : randomBetween(220, 650);
  await momentumScroll(page, Math.min(950, Math.max(150, delta)));
}

// Trạng thái của phiên lướt hiện tại (browseHomeVaried đặt vào page.__browse): tiến độ 0..1 và còn bao lâu nữa hết phiên.
function browseState(page) {
  const b = page.__browse;
  if (!b) return { progress: 0, msLeft: Infinity, fatigue: 0, nearEnd: false };
  const end = b.end();
  const msLeft = end - Date.now();
  return { progress: Math.min(1, Math.max(0, (Date.now() - b.start) / Math.max(1, end - b.start))), msLeft, fatigue: b.fatigue, nearEnd: msLeft < b.endQuietMs };
}

// ===================================================================
// CÁC THAO TÁC "CHỈ XEM" THÊM NGÀY 14/12/2026: Show more, thẻ hover, trang người đăng, bài trích dẫn, cột phải, tìm kiếm, tab riêng.
// Mỗi cái là 1 CHUỖI rẽ nhánh ngẫu nhiên (xem -> có thể đi sâu thêm 1-2 bước -> quay ra), không phải bấm 1 cái rồi thoát.
// Không cái nào bấm nút gây thay đổi trên tài khoản (follow / like / repost / bookmark...). Trước mỗi bước đi sâu đều hỏi hasTime().
// ===================================================================

// Thời gian phải chừa cho các chuyến đi đã định mà chưa tới lượt -- đang đọc mà sa đà thì các chuyến đó không bao giờ tới lượt (14/12/2026).
function reservedMs(page) {
  return page.__browse?.reserved ? page.__browse.reserved() : 0;
}

// Phiên còn đủ giờ để làm thêm 1 bước không -- sắp hết phiên thì thôi, không đi sâu thêm.
function hasTime(page, ms) {
  return browseState(page).msLeft - reservedMs(page) > ms;
}

// Quay ra Home sau khi đi sâu vào trang khác: hay bấm mũi tên lùi trên đầu trang (giữ nguyên chỗ đang đọc trên feed), có lúc bấm thẳng tab Home.
async function leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps) {
  if (page.isClosed()) throw new Error('leaveToHome(): trang đã bị đóng.');
  if (Math.random() < 0.65) {
    for (let i = 0; i < 4 && !isHomeUrl(page); i++) {
      const back = page.locator('[data-testid="app-bar-back"]').first();
      if (!(await back.isVisible().catch(() => false))) break;
      const before = page.url();
      if (!(await tryClick(page, back, clickVisibly, log, 'nút lùi'))) break;
      if (!(await page.waitForURL((u) => u.href !== before, { timeout: 6000 }).then(() => true).catch(() => false))) break;
      await page.waitForTimeout(randomBetween(500, 1400));
    }
    if (isHomeUrl(page)) await homeTab(page, 'For you').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await isOnHome(page)) { log('[browse] Bấm nút lùi về lại Home.'); return; }
  }
  await backToHome(page, log, moveMouseVisibly, clickVisibly, deps);
}

// Lướt 1 danh sách (trang cá nhân, kết quả tìm kiếm...): cuộn vài cú, dừng đọc theo tâm trạng.
async function skimList(page, moveMouseVisibly, mood, min, max) {
  const scale = moodDwellScale(mood);
  const n = maybeAbandonEarly(mood, randomInt(min, mood.name === 'skimmer' ? Math.max(min, max - 1) : max));
  for (let i = 0; i < n && hasTime(page, 4000); i++) {
    if (Math.random() < 0.4) await ambientMouseMove(page, moveMouseVisibly);
    await momentumScroll(page, randomBetween(250, 650));
    await page.waitForTimeout(humanBetween(1000, 3600) * scale);
    await loadVisibleImage(page, mood, 0.22);
  }
}

// Đang ở 1 danh sách: mở 1 bài đang hiện trọn phần chữ, đọc, rồi ~70% bấm nút lùi về danh sách xem thêm chút. Trả về true nếu đã mở được.
async function openListedPost(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  const tweets = page.locator('[data-testid="tweet"]');
  const idxs = shuffle(await inViewportIndexes(page, tweets.locator('[data-testid="tweetText"]')));
  const texts = tweets.locator('[data-testid="tweetText"]');
  for (const i of idxs.slice(0, 3)) {
    // Không có giờ đăng = quảng cáo; đã mở rồi thì thôi. Có link thì bám theo link -- số thứ tự trỏ sang bài khác khi X thêm / bớt bài
    const key = await tweetKey(texts.nth(i).locator('xpath=ancestor::*[@data-testid="tweet"][1]'));
    if (!key || postMemory(page).opened.has(key)) continue;
    const text = tweets.filter({ has: page.locator(`a[href="${key}"]:has(time)`) }).first().locator('[data-testid="tweetText"]').first();
    if (!(await centerInView(page, text))) continue;
    const before = page.url();
    if (!(await clickTweetText(page, text, moveMouseVisibly, clickVisibly, log, deps, 'bài trong danh sách'))) return false;
    const ok = await page.waitForURL((u) => u.href !== before && /\/status\/\d+/.test(u.pathname), { timeout: 8000 }).then(() => true).catch(() => false);
    if (!ok) { log('[browse] Bấm bài trong danh sách nhưng không mở ra -- lướt tiếp.'); return false; }
    postMemory(page).opened.add(key);
    log('[browse] Mở 1 bài trong danh sách ra đọc...');
    await readDetail(page, moveMouseVisibly, mood, 2);
    const back = page.locator('[data-testid="app-bar-back"]').first();
    if (hasTime(page, 6000) && Math.random() < 0.7 && await back.isVisible().catch(() => false)) {
      if (await tryClick(page, back, clickVisibly, log, 'nút lùi')) {
        await page.waitForURL((u) => u.href === before, { timeout: 6000 }).catch(() => {});
        await page.waitForTimeout(randomBetween(600, 1600));
        await skimList(page, moveMouseVisibly, mood, 0, 1);
      }
    }
    return true;
  }
  return false;
}

// Bấm sang 1 tab con của trang đang xem (tên khớp `names`), trả về tên tab hoặc null.
async function switchSubTab(page, log, clickVisibly, names) {
  const tabs = page.locator('[data-testid="primaryColumn"]').getByRole('tab', { name: names });
  const idxs = await inViewportIndexes(page, tabs);
  if (!idxs.length) return null;
  const tab = tabs.nth(idxs[randomInt(0, idxs.length - 1)]);
  const name = ((await tab.innerText({ timeout: 1000 }).catch(() => '')) || '?').trim();
  if (!(await tryClick(page, tab, clickVisibly, log, `tab ${name}`))) return null;
  await page.waitForTimeout(humanBetween(1200, 3000));
  await waitLoaded(page, log, { name: 'browser' }, `tab ${name}`);
  return name;
}

// Đang đọc bài dài bị cắt: bấm "Show more" rồi đọc nốt phần vừa bung ra (dài quá màn hình thì lăn theo). Trả về 'none' | 'expanded' | 'navigated'.
async function expandShowMore(page, log, moveMouseVisibly, clickVisibly, tweet, mood, deps) {
  const more = tweet.locator('[data-testid="tweet-text-show-more-link"]').first();
  if (!(await more.isVisible().catch(() => false))) return 'none';
  const vh = await page.evaluate(() => window.innerHeight).catch(() => 800);
  if (!(await centerInView(page, more))) { // nút còn ở dưới mép màn hình -> lăn xuống tới nó như đang đọc tiếp
    const b = await more.boundingBox({ timeout: 1000 }).catch(() => null);
    if (!b || b.y < 0 || b.y > vh * 2) return 'none';
    await momentumScroll(page, b.y - vh * randomBetween(0.45, 0.7));
    await page.waitForTimeout(randomBetween(500, 1500));
    if (!(await centerInView(page, more))) return 'none';
  }
  const text = tweet.locator('[data-testid="tweetText"]').first();
  const before = ((await text.innerText({ timeout: 1000 }).catch(() => '')) || '').length;
  const url = page.url();
  await dismissRandomNotice(page, log, deps);
  if (!(await tryClick(page, more, clickVisibly, log, 'Show more'))) return 'none';
  await page.waitForTimeout(randomBetween(500, 1100));
  // Mạng chậm thì chữ bung ra / trang bài mở muộn -- chờ 1 trong 2 rồi mới kết luận
  for (const t0 = Date.now(); Date.now() - t0 < 5000 && page.url() === url && await more.isVisible().catch(() => false);) await page.waitForTimeout(250);
  if (page.url() !== url) { // bài rất dài: X mở hẳn trang bài thay vì bung tại chỗ
    log('[browse] Bấm Show more, X mở trang bài -- đọc ở đó.');
    await readDetail(page, moveMouseVisibly, mood, 3);
    await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
    return 'navigated';
  }
  const after = ((await text.innerText({ timeout: 1000 }).catch(() => '')) || '').length;
  const cps = require('common/xlv1_humanInput').persona(page).readCps;
  let left = Math.min(22000, Math.max(1200, (Math.max(0, after - before) / cps) * 1000 * randomBetween(0.6, 1) * moodDwellScale(mood)));
  left = Math.min(left, Math.max(4000, browseState(page).msLeft - reservedMs(page))); // còn việc đã định thì không sa đà hết giờ vào 1 bài
  log(`[browse] Bấm Show more, đọc nốt phần còn lại (${Math.max(0, after - before)} ký tự)...`);
  for (let i = 0; i < 6 && left > 0; i++) {
    const b = await text.boundingBox({ timeout: 1000 }).catch(() => null);
    const below = b ? b.y + b.height - vh * 0.85 : 0; // còn bao nhiêu chữ nằm dưới mép màn hình
    const part = below > 60 ? Math.min(left, humanBetween(2000, 5500)) : left;
    await page.waitForTimeout(part);
    left -= part;
    if (below <= 60) break;
    if (Math.random() < mood.abandonChance * 0.6) { log('[browse] Bài dài quá, bỏ dở giữa chừng.'); break; }
    await momentumScroll(page, Math.min(below + 40, randomBetween(220, 480)));
  }
  return 'expanded';
}

// Đang ở trang cá nhân của 1 người: đọc bio -> lướt bài -> có lúc xem tab khác / mở 1 bài / kéo lên xem lại đầu trang.
async function readAuthorPage(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  const scale = moodDwellScale(mood);
  const bio = ((await page.locator('[data-testid="UserDescription"]').first().innerText({ timeout: 1500 }).catch(() => '')) || '').length;
  const cps = require('common/xlv1_humanInput').persona(page).readCps;
  await page.waitForTimeout(Math.min(9000, humanBetween(1200, 3000) + (bio / cps) * 1000 * randomBetween(0.5, 1)) * scale);
  if (Math.random() < 0.15) { log('[author] Liếc bio rồi ra luôn.'); return; }
  if (!(await somethingToRead(page, log, mood, 'bài của người này'))) return;
  if (hasTime(page, 14000) && Math.random() < 0.3) {
    const name = await switchSubTab(page, log, clickVisibly, /^(Replies|Media|Highlights|Articles)$/i);
    if (name) log(`[author] Xem tab ${name} của người này.`);
  }
  await skimList(page, moveMouseVisibly, mood, 1, 3);
  if (hasTime(page, 12000) && Math.random() < 0.3) await openListedPost(page, log, moveMouseVisibly, clickVisibly, mood, deps);
  else if (Math.random() < 0.2) {
    await momentumScroll(page, -randomBetween(500, 1200)); // kéo lên xem lại đầu trang
    await page.waitForTimeout(humanBetween(800, 2200));
  }
}

// Bấm tên / avatar người đăng của bài đang đọc -> xem trang của họ -> quay ra Home.
async function visitAuthor(page, log, moveMouseVisibly, clickVisibly, tweet, mood, deps, target = null) {
  const link = target || tweet.locator(Math.random() < 0.6 ? '[data-testid="User-Name"] a[href]' : '[data-testid="Tweet-User-Avatar"] a[href]').first();
  if (!(await centerInView(page, link))) return false;
  const before = page.url();
  await dismissRandomNotice(page, log, deps);
  if (!(await tryClick(page, link, clickVisibly, log, 'tên / avatar người đăng'))) return false;
  if (!(await page.waitForURL((u) => u.href !== before, { timeout: 8000 }).then(() => true).catch(() => false))) return false;
  const shown = await page.locator('[data-testid="UserName"]').first().waitFor({ state: 'visible', timeout: 10000 }).then(() => true).catch(() => false);
  if (shown) {
    log('[author] Vào xem trang người đăng...');
    await readAuthorPage(page, log, moveMouseVisibly, clickVisibly, mood, deps);
  } else log('[author] Trang người đăng không hiện ra -- quay lại.');
  await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
  return true;
}

// Rê chuột vào tên / avatar -> thẻ thông tin hiện ra -> đọc -> có lúc bấm vào xem trang luôn, còn lại đưa chuột đi chỗ khác. Trả về true nếu đã rời Home.
async function peekAuthorCard(page, log, moveMouseVisibly, clickVisibly, tweet, mood, deps) {
  const link = tweet.locator(Math.random() < 0.5 ? '[data-testid="User-Name"] a[href]' : '[data-testid="Tweet-User-Avatar"] a[href]').first();
  if (!(await centerInView(page, link))) return false;
  const b = await link.boundingBox({ timeout: 1000 }).catch(() => null);
  if (!b) return false;
  await moveMouseVisibly(page, b.x + b.width * randomBetween(0.3, 0.7), b.y + b.height * randomBetween(0.35, 0.65), undefined, Math.min(b.width, b.height));
  const card = page.locator('[data-testid="HoverCard"]').first();
  if (!(await card.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false))) { log('[browse] Rê vào tên người đăng, thẻ thông tin không hiện.'); return false; }
  log('[browse] Rê vào tên người đăng, đọc thẻ thông tin...');
  await page.waitForTimeout(humanBetween(1200, 4200) * moodDwellScale(mood));
  if (hasTime(page, 15000) && Math.random() < 0.22) return visitAuthor(page, log, moveMouseVisibly, clickVisibly, tweet, mood, deps, link); // thấy hay -> vào xem luôn
  const vp = page.viewportSize() || { width: 1280, height: 800 };
  await moveMouseVisibly(page, Math.min(vp.width - 30, b.x + randomBetween(330, 480)), Math.min(vp.height - 40, b.y + randomBetween(180, 360))); // đưa chuột ra khỏi tên cho thẻ tắt
  await card.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  return false;
}

// Bài đang đọc có trích dẫn 1 bài khác: bấm vào bài gốc đọc -> có lúc xem luôn người viết bài gốc -> quay ra.
async function openQuotedPost(page, log, moveMouseVisibly, clickVisibly, tweet, mood, deps) {
  const quote = tweet.locator('div[role="link"]').filter({ has: page.locator('[data-testid="User-Name"]') }).first();
  if (!(await quote.isVisible().catch(() => false))) return false;
  // Bấm vào phần chữ (né ảnh / video của bài gốc -- bấm trúng là mở viewer); không có chữ thì bấm dòng tên
  const text = quote.locator('[data-testid="tweetText"]').first();
  const target = await text.isVisible().catch(() => false) ? text : quote.locator('[data-testid="User-Name"]').first();
  if (!(await centerInView(page, target))) return false;
  const before = page.url();
  await dismissRandomNotice(page, log, deps);
  if (!(await tryClick(page, target, clickVisibly, log, 'bài được trích dẫn'))) return false;
  if (!(await page.waitForURL((u) => u.href !== before && /\/status\/\d+/.test(u.pathname), { timeout: 8000 }).then(() => true).catch(() => false))) {
    log('[browse] Bấm bài trích dẫn nhưng trang không chuyển -- lướt tiếp.');
    return false;
  }
  log('[browse] Mở bài gốc được trích dẫn...');
  await readDetail(page, moveMouseVisibly, mood, 3);
  const author = page.locator('[data-testid="tweet"]').first();
  if (hasTime(page, 15000) && Math.random() < 0.15 && await visitAuthor(page, log, moveMouseVisibly, clickVisibly, author, mood, deps)) return true;
  await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
  return true;
}

// Trang kết quả tìm kiếm / trend: nhìn kết quả -> lướt -> có lúc đổi sang Latest / Media -> có lúc mở 1 bài.
async function readSearchResults(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  if (!(await somethingToRead(page, log, mood, 'kết quả', { sel: inColumn('[data-testid="tweet"]', '[data-testid="UserCell"]') }))) return;
  await page.waitForTimeout(humanBetween(1500, 3800) * moodDwellScale(mood));
  await skimList(page, moveMouseVisibly, mood, 1, 2);
  if (hasTime(page, 12000) && Math.random() < 0.35) {
    const name = await switchSubTab(page, log, clickVisibly, /^(Latest|Media)$/i);
    if (name) { log(`[search] Đổi sang tab ${name}.`); await skimList(page, moveMouseVisibly, mood, 1, 2); }
  }
  if (hasTime(page, 12000) && Math.random() < 0.4) await openListedPost(page, log, moveMouseVisibly, clickVisibly, mood, deps);
}

// Chuyến đi: cột phải của Home -- liếc danh sách, bấm 1 trend hoặc 1 tin đang hiện, đọc tiếp, quay ra.
async function checkSidebar(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  const items = page.locator('[data-testid="sidebarColumn"]').locator('[data-testid="trend"], [data-testid^="news_sidebar_article_"]');
  await items.first().waitFor({ state: 'attached', timeout: 4000 }).catch(() => {}); // vừa đổi tab / lùi trang thì cột phải tải lại, hiện ra chậm hơn feed
  // Ô tìm kiếm dính trên đầu cột phải hay che mất nửa mục trên cùng -> chỉ lấy mục mà chỗ sắp bấm không bị gì đè lên
  const clickable = async () => {
    const open = await items.evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      return [0.12, 0.5, 0.85].every((k) => { const t = document.elementFromPoint(r.left + r.width * 0.28, r.top + r.height * k); return !!t && el.contains(t); });
    })).catch(() => []);
    return (await inViewportIndexes(page, items)).filter((i) => open[i]);
  };
  let idxs = await clickable();
  for (let i = 0; i < 2 && !idxs.length && await items.count().catch(() => 0) > 0; i++) { // có mà đang khuất -> lăn thêm 1-2 cú cho cột phải trôi tới
    await momentumScroll(page, randomBetween(250, 600));
    await page.waitForTimeout(randomBetween(600, 1500));
    idxs = await clickable();
  }
  if (!idxs.length) { log('[sidebar] Cột phải không có trend / tin nào đang hiện -- thôi.'); return; }
  const item = items.nth(idxs[randomInt(0, idxs.length - 1)]);
  const box = await item.boundingBox({ timeout: 1000 }).catch(() => null);
  if (!box) return;
  const label = ((await item.innerText({ timeout: 1000 }).catch(() => '')) || '').split('\n').map((t) => t.trim()).filter(Boolean).join(' | ').slice(0, 80);
  await moveMouseVisibly(page, box.x + box.width * randomBetween(0.15, 0.6), box.y + box.height * randomBetween(0.3, 0.7)); // đưa mắt + chuột sang đọc trước
  await page.waitForTimeout(humanBetween(900, 2800));
  if (Math.random() < 0.15) { log('[sidebar] Đọc lướt cột phải, không bấm gì.'); return; }
  const before = page.url();
  await dismissRandomNotice(page, log, deps);
  // Đo lại ngay trước khi bấm -- cột phải có thể vừa trôi trong lúc đọc. Bấm nửa trái: góc phải có nút "..." mở menu
  const at = await item.boundingBox({ timeout: 1000 }).catch(() => null);
  if (!at || !(await centerInView(page, item))) { log('[sidebar] Mục vừa nhìn trôi mất -- thôi.'); return; }
  if (!(await tryClick(page, { x: at.x + at.width * 0.08, y: at.y + at.height * 0.3, width: at.width * 0.4, height: at.height * 0.4 }, clickVisibly, log, 'mục ở cột phải'))) return;
  if (!(await page.waitForURL((u) => u.href !== before, { timeout: 10000 }).then(() => true).catch(() => false))) {
    log(`[sidebar] Bấm "${label}" nhưng trang không chuyển -- bỏ qua.`);
    await page.keyboard.press('Escape').catch(() => {});
    return;
  }
  log(`[sidebar] Mở mục ở cột phải: ${label}`);
  try {
    await readSearchResults(page, log, moveMouseVisibly, clickVisibly, mood, deps);
  } finally {
    await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
  }
}

// Từ khoá để tìm: lấy từ thứ ĐANG THẤY trên màn hình (hashtag / $mã trong bài, trend cột phải, tên người đăng) -- người thật hay tìm cái vừa
// đọc thấy, và mỗi tài khoản tự ra từ khoá khác nhau. Có điền CONFIG.searchKeywords thì một phần lấy từ đó. Chỉ lấy chữ gõ được bằng bàn phím US.
async function pickSearchKeyword(page) {
  const mem = page.__browse?.saved;
  const fresh = (s) => !(mem && homeMemory.searchedRecently(mem, s)); // không tìm lại từ vừa tìm mấy hôm trước
  const ok = (s) => /^[\x20-\x7e]{3,28}$/.test(s) && /[a-z]{2}/i.test(s) && !/https?:|\.com\b/i.test(s) && fresh(s);
  if (CONFIG.searchKeywords.length && Math.random() < CONFIG.searchOwnListChance) {
    const own = shuffle(CONFIG.searchKeywords).find(fresh);
    if (own) return own;
  }
  if (mem && Math.random() < CONFIG.searchInterestChance) {
    const own = shuffle(homeMemory.interestKeywords(mem)).find(ok);
    if (own) return own;
  }
  const seen = await page.evaluate(() => {
    const on = (el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight; };
    const lines = (sel) => [...document.querySelectorAll(sel)].filter(on).map((e) => e.innerText.trim());
    return {
      tags: lines('[data-testid="tweetText"] a[href^="/hashtag/"], [data-testid="tweetText"] a[href*="cashtag"]'),
      trends: [...document.querySelectorAll('[data-testid="sidebarColumn"] [data-testid="trend"]')].filter(on).flatMap((e) => e.innerText.split('\n').map((t) => t.trim()).filter((t) => t && !/trending|\bposts?\b|·/i.test(t)).slice(0, 1)),
      names: lines('[data-testid="tweet"] [data-testid="User-Name"] a[href]').map((t) => t.split('\n')[0]).filter((t) => !t.startsWith('@')),
    };
  }).catch(() => ({ tags: [], trends: [], names: [] }));
  for (const pool of shuffle([seen.tags, seen.tags, seen.trends, seen.names])) {
    const list = [...new Set(pool)].filter(ok);
    if (list.length) return list[randomInt(0, list.length - 1)];
  }
  return null;
}

// Chuyến đi: tìm kiếm -- chọn từ khoá, gõ, nhìn gợi ý, Enter (hoặc bấm 1 gợi ý) -> xem kết quả / trang người -> quay ra.
async function checkSearch(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  if (!deps.typeVisibly) return;
  const keyword = await pickSearchKeyword(page);
  if (!keyword) { log('[search] Chưa thấy gì đáng tìm trên màn hình -- thôi.'); return; }
  const box = page.locator('[data-testid="SearchBox_Search_Input"]').first();
  if (!(await box.isVisible().catch(() => false))) { // cửa sổ hẹp không có cột phải -> ô tìm nằm ở trang Explore
    const explore = page.locator('[data-testid="AppTabBar_Explore_Link"]').first();
    if (!(await explore.isVisible().catch(() => false)) || !(await tryClick(page, explore, clickVisibly, log, 'Explore'))) return;
    await box.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  }
  try {
    await dismissRandomNotice(page, log, deps);
    const before = page.url();
    await deps.typeVisibly(page, box, keyword);
    log(`[search] Gõ tìm "${keyword}"...`);
    page.__browse?.saved?.keywords.push({ k: keyword, t: Date.now() });
    await page.waitForTimeout(humanBetween(700, 2200)); // nhìn lại chữ vừa gõ + danh sách gợi ý
    const tips = page.locator('[data-testid="typeaheadResult"]');
    const idxs = (await inViewportIndexes(page, tips)).slice(0, 4);
    if (idxs.length && Math.random() < 0.25) {
      await tryClick(page, tips.nth(idxs[randomInt(0, idxs.length - 1)]), clickVisibly, log, 'gợi ý tìm kiếm');
    } else {
      await page.keyboard.press('Enter');
    }
    if (!(await page.waitForURL((u) => u.href !== before, { timeout: 8000 }).then(() => true).catch(() => false))) {
      log('[search] Không ra trang kết quả -- bỏ qua.');
      await page.keyboard.press('Escape').catch(() => {});
    } else if (new URL(page.url()).pathname.startsWith('/search')) {
      log('[search] Xem kết quả...');
      await readSearchResults(page, log, moveMouseVisibly, clickVisibly, mood, deps);
    } else {
      log('[search] Gợi ý dẫn tới trang 1 người -- xem trang đó.');
      await page.locator('[data-testid="UserName"]').first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
      await readAuthorPage(page, log, moveMouseVisibly, clickVisibly, mood, deps);
    }
  } finally {
    if (!isHomeUrl(page)) await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
  }
}

// -------------------------------------------------------------------
// Hành vi NỀN: 1 "nhịp" đọc + cuộn. Gọi lặp lại liên tục xuyên suốt
// phiên (trừ lúc đang trong 1 "chuyến đi"). Trả về true nếu vừa dùng 1
// lượt like (để vòng ngoài trừ vào quỹ like còn lại).
// -------------------------------------------------------------------
async function readAndScrollBeat(page, log, moveMouseVisibly, clickVisibly, canLike, mood,deps) {
  // Đà "vừa đọc bài dài xong thì lướt nhanh vài bài" HỒI DẦN theo từng nhịp (sửa 27/11/2026) -- trước đây chỉ hồi khi đọc
  // bài tiếp theo, không đọc nữa thì kẹt mãi -> chuỗi lướt nhanh 4 lần liền. Giờ sau 2-4 nhịp là về nhịp bình thường.
  if ((page.__readMomentum || 1) < 1) page.__readMomentum = Math.min(1, page.__readMomentum + randomBetween(0.08, 0.2));
  // Mỏi dần trong phiên: đầu phiên đọc kỹ hơn, về cuối lướt nhanh hơn (mức mỏi rút thăm theo từng phiên, xem browseHomeVaried).
  const session = browseState(page);
  const tired = session.fatigue * session.progress; // 0 đầu phiên -> 0.2-0.4 cuối phiên

  // Thỉnh thoảng KHÔNG cuộn tiếp ngay -- chỉ dừng lại, nhích chuột nhẹ
  // như đang lơ đãng hoặc đọc lại dòng cũ.
  if (Math.random() < 0.08) {
    await ambientMouseMove(page, moveMouseVisibly);
    await page.waitForTimeout(randomBetween(800, 2200));
    if (Math.random() < 0.4) {
      await ambientMouseMove(page, moveMouseVisibly);
    }
    log('[browse] Dừng lơ đãng một chút, chưa cuộn tiếp...');
    return false;
  }

  // Di chuột trước khi cuộn -- nhưng KHÔNG PHẢI LÚC NÀO CŨNG CẦN, người
  // thật lăn chuột/trackpad rất nhiều lần mà không di chuyển con trỏ
  // trước đó (tay đặt sẵn trên chuột, chỉ lăn). Nếu nhịp nào cũng di
  // chuột trước khi cuộn thì đó lại là 1 pattern lặp lại đều đặn khác.
  if (Math.random() < 0.55) {
    await ambientMouseMove(page, moveMouseVisibly);
  }
  // Lướt nhanh theo đà: vừa liếc qua mấy bài chán liền thì dễ "skim" hơn; vừa đọc kỹ bài dài thì cũng hay lướt nhanh vài bài sau.
  // Đà chuỗi liếc cộng tối đa ~1.5 lần (0.125 x 4).
  // Ngay sau 1 lần lướt nhanh thì ÍT khi lướt nhanh tiếp (x0.3-0.6, rút thăm mỗi lần) -- vẫn có thể 2 lần liền nhưng hiếm.
  const postBurstDamp = page.__postBurst ? humanBetween(0.3, 0.6) : 1;
  const burstChance = Math.min(0.6, mood.burstChance * (1 + 0.125 * Math.min(page.__glanceStreak || 0, 4)) * (1 + tired * 0.5) * postBurstDamp / (page.__readMomentum || 1));
  let lookedBack = false;
  if (Math.random() < burstChance) {
    const ticks = randomInt(2, 4);
    await scrollBurst(page, ticks, 260, 700, 120, 380);
    log(`[browse] Lướt nhanh liên tiếp ${ticks} cú (skim burst)...`);
    // Lướt nhanh xong: đặt lại chuỗi liếc (tránh vòng lặp lướt nhanh tự đẩy nhau) và đánh dấu để nhịp
    // sau dễ dừng đọc hơn -- người lướt nhanh 1 đoạn thường đang tìm gì đó, hay dừng ở bài vừa bắt mắt.
    page.__glanceStreak = 0;
    page.__postBurst = true;
    await page.waitForTimeout(randomBetween(300, 900));
    // "Ơ, bài vừa rồi là gì nhỉ": thỉnh thoảng lướt qua rồi mới nhận ra -> kéo ngược lên đọc luôn bài đó (tỉ lệ rút theo phiên).
    if (Math.random() < (page.__browse?.lookBackChance ?? 0.15)) {
      await momentumScroll(page, -randomBetween(150, 400));
      await page.waitForTimeout(randomBetween(250, 700));
      log('[browse] Lướt qua rồi kéo ngược lên đọc lại bài vừa bắt mắt...');
      lookedBack = true;
    } else {
      return false;
    }
  }

  // Chủ yếu cuộn xuống (đọc tiếp) theo chiều cao bài, thỉnh thoảng cuộn lên. Vừa kéo ngược lên thì không cuộn nữa, đọc luôn.
  if (!lookedBack) {
    const scrollDownChance = randomBetween(0.72, 0.9);
    if (Math.random() < scrollDownChance) {
      await scrollByPost(page);
    } else {
      await momentumScroll(page, -randomBetween(120, 400));
    }
  }

  let likedThisBeat = false;
  let openedThisBeat = false; // mỗi nhịp chỉ mở 1 thứ (ảnh HOẶC bài báo HOẶC chi tiết bài) -- người thật không mở liền mấy thứ của cùng 1 bài
  const memory = postMemory(page);
  // Sắp hết phiên thì không mở thêm ảnh / bài báo / chi tiết bài -- người sắp tắt app chỉ đọc nốt rồi thôi.
  // Sắp tới lượt 1 chuyến đi đã định mà giờ còn ít thì cũng bớt mở thêm, để chuyến đó còn kịp.
  let openFactor = session.nearEnd ? 0 : (OPEN_EXTRA_FACTOR[mood.name] ?? 1) * (hasTime(page, 8000) ? 1 : 0.3);

  // Ngay sau 1 lần lướt nhanh: khả năng dừng đọc tăng 1.3-1.8 lần (rút thăm mỗi lần), kẹp tối đa 0.85. Mỏi dần thì giảm.
  const postBurstBoost = page.__postBurst ? humanBetween(1.3, 1.8) : 1;
  page.__postBurst = false;
  const saved = page.__browse?.saved; // trí nhớ giữa các lần chạy (chủ đề quan tâm...)
  const topicOf = async (tweet) => (saved && tweet ? homeMemory.matchInterest(saved, await tweet.locator('[data-testid="tweetText"]').first().innerText({ timeout: 500 }).catch(() => '')) : null);
  let stopsToRead = lookedBack || Math.random() < Math.min(0.85, humanBetween(mood.readChance[0], mood.readChance[1]) * postBurstBoost * (1 - tired));
  // Định lướt qua nhưng thấy bài đúng chủ đề mình thích -> có lúc dừng lại đọc luôn
  if (!stopsToRead && Math.random() < 0.3 * (1 - tired)) {
    const topic = await topicOf((await mostVisibleTweet(page))?.tweet);
    if (topic) { stopsToRead = true; log(`[browse] Thấy bài đúng chủ đề quan tâm (${topic}) -- dừng lại đọc.`); }
  }
  if (stopsToRead) {
    page.__glanceStreak = 0;
    // Xác định ĐÚNG 1 "bài đang đọc" (tweet rõ nhất trong viewport) MỘT
    // LẦN DUY NHẤT, rồi dùng CHUNG cho like/ảnh/bài báo bên dưới --
    // trước đây mỗi hành động tự tìm phần tử khớp đầu tiên trong
    // viewport MỘT CÁCH ĐỘC LẬP, nên về lý thuyết có thể "like bài A
    // nhưng lại xem ảnh của bài C" nếu 2 loại phần tử đó tình cờ thuộc
    // 2 tweet khác nhau đang cùng hiện trên màn hình -- không giống
    // người thật (người thật like/xem ảnh/xem bài báo đều gắn với
    // ĐÚNG 1 bài cụ thể, không phải mỗi việc nhắm 1 bài ngẫu nhiên).
    // Bài đang đọc = bài rõ nhất trong tầm mắt (trước đây lấy bài TRÊN CÙNG, hay là bài đang bị cắt mất nửa phía trên).
    let focus = await mostVisibleTweet(page);
    let currentTweet = focus ? focus.tweet : null;
    // Chỉnh bài vào tầm mắt trước khi đọc kỹ: bài nằm sát mép trên/dưới thì lăn bù 1 cú nhỏ cho bài lên khoảng 1/3 màn hình
    // (không phải lần nào cũng chỉnh -- tỉ lệ rút theo phiên). Bài quá dài không vừa màn hình thì thôi.
    if (focus && focus.rect.height < focus.vh * 0.8 && Math.random() < (page.__browse?.alignChance ?? 0.7)) {
      const { top } = focus.rect;
      if (top < 110 || top > focus.vh * 0.55) {
        const delta = top - Math.max(120, focus.vh * randomBetween(0.2, 0.36));
        if (Math.abs(delta) > 80) {
          await momentumScroll(page, delta);
          await page.waitForTimeout(randomBetween(200, 500));
          focus = await mostVisibleTweet(page); // vị trí mới sau khi lăn bù
        }
      }
    }
    // Đọc lâu bao nhiêu là theo CHÍNH bài đó (sửa 27/11/2026) -- trước đây đứng 5-10s cố định, rút thăm TRƯỚC khi biết đang đọc bài nào.
    const key = currentTweet ? await tweetKey(currentTweet) : null;
    // Bám theo LINK của bài thay cho số thứ tự: trong lúc đọc, X thêm / bớt bài trên DOM làm số thứ tự trỏ sang bài khác (đã gặp: đứng chờ 15s, 14/12/2026)
    if (key) currentTweet = page.locator('[data-testid="tweet"]').filter({ has: page.locator(`a[href="${key}"]:has(time)`) }).first();
    let readMs = await tweetReadMs(page, currentTweet, mood);
    if (key && memory.read.has(key)) readMs = Math.max(700, readMs * randomBetween(0.2, 0.45)); // bài đã đọc kỹ rồi, gặp lại chỉ liếc
    const firstRead = key && !memory.read.has(key);
    if (key) memory.read.add(key);
    // Đúng chủ đề quan tâm: đọc lâu hơn, dễ mở xem / like hơn. Không đúng: lướt nhanh hơn chút. Hệ số rút mỗi bài.
    const interested = !!(await topicOf(currentTweet));
    readMs = Math.min(20000, readMs * (interested ? randomBetween(1.05, 1.4) : randomBetween(0.8, 1)));
    // Sắp tới giờ ghé trang khác: đọc lướt nốt rồi đi, đừng sa đà vào 1 bài tới hết phiên. Thỉnh thoảng vẫn mải đọc mà lỡ chuyến (14/12/2026)
    const tripIn = (page.__browse?.nextTripAt?.() ?? Infinity) - Date.now();
    if (Math.random() < 0.85) readMs = Math.min(readMs, Math.max(randomBetween(2500, 5500), tripIn + randomBetween(500, 4000)));
    openFactor *= interested ? randomBetween(1.1, 1.4) : randomBetween(0.75, 1);
    // Bài có video đang tự chạy: thỉnh thoảng đưa chuột lên video xem (tuỳ độ tò mò của profile), đôi khi bật tiếng nghe thử rồi tắt lại.
    const video = currentTweet ? currentTweet.locator('[data-testid="videoPlayer"]').first() : null;
    // Hỏi isVisible() TRƯỚC (trả lời ngay): bài không có video mà gọi thẳng boundingBox() thì Playwright chờ đủ 30s -> đứng im bất thường (sửa 14/12/2026).
    const hasVideo = video ? await video.isVisible().catch(() => false) : false;
    const vbox = hasVideo ? await video.boundingBox({ timeout: 1000 }).catch(() => null) : null;
    const habit = require('common/xlv1_humanInput').persona(page);
    if (vbox && vbox.height > 80 && Math.random() < Math.min(0.85, 0.4 * habit.mediaCuriosity)) {
      await moveMouseVisibly(page, vbox.x + vbox.width * randomBetween(0.3, 0.7), vbox.y + vbox.height * randomBetween(0.3, 0.7));
      log('[browse] Dừng xem video trong bài đang đọc...');
      const muteBtn = video.getByRole('button', { name: /^(Mute|Unmute)$/i }).first();
      if (Math.random() < 0.15 * habit.mediaCuriosity && await muteBtn.isVisible().catch(() => false)) {
        const t0 = Date.now();
        await page.waitForTimeout(randomBetween(800, 2000));
        const unmuted = await tryClick(page, muteBtn, clickVisibly, log, 'nút tiếng của video');
        if (unmuted) log('[browse] Bật tiếng video nghe thử...');
        await page.waitForTimeout(Math.max(1500, readMs - (Date.now() - t0)));
        if (unmuted && Math.random() < 0.75 && await muteBtn.isVisible().catch(() => false)) await clickVisibly(page, muteBtn).catch(() => {});
      } else {
        await page.waitForTimeout(readMs);
      }
    } else {
      await page.waitForTimeout(readMs);
    }

    // Bài dài bị cắt -> đọc nốt. Làm TRƯỚC khi like: đọc hết rồi mới quyết.
    if (firstRead && Math.random() < Math.min(0.85, CONFIG.showMoreChance * openFactor)) {
      if (await expandShowMore(page, log, moveMouseVisibly, clickVisibly, currentTweet, mood, deps) === 'navigated') { memory.opened.add(key); return false; }
    }

    // Đang dừng đọc -- thỉnh thoảng like ĐÚNG bài đang xem.
    if (key && canLike && !memory.liked.has(key) && // không có key = quảng cáo -> không like / không mở
         Math.random() < Math.min(0.6, mood.likeChance * (interested ? 1.3 : 0.85))) {
      const likeBtn = currentTweet.locator('[data-testid="like"]').first();
      // Nút like đang khuất dưới mép màn hình (bài dài, vừa bấm Show more...) -> lăn tới nó trước; đã trôi quá xa thì thôi
      if (!(await centerInView(page, likeBtn))) {
        const lb = await likeBtn.boundingBox({ timeout: 1000 }).catch(() => null);
        const vh = await page.evaluate(() => window.innerHeight).catch(() => 800);
        if (lb && lb.y > 0 && lb.y < vh * 1.8) {
          await momentumScroll(page, lb.y - vh * randomBetween(0.5, 0.75));
          await page.waitForTimeout(randomBetween(400, 1100));
        }
      }
      if (await centerInView(page, likeBtn)) {
        await dismissRandomNotice(page, log, deps);
        if (await tryClick(page, likeBtn, clickVisibly, log, 'nút like')) {
          log('[browse] Đã like bài đang đọc.');
          if (key) memory.liked.add(key);
          likedThisBeat = true; // chỉ trừ quỹ like khi bấm được thật
        }
      }
    }

    const canOpen = key && !memory.opened.has(key);
    if (canOpen && Math.random() < 0.18 * openFactor) {
      const photo = currentTweet.locator('[data-testid="tweetPhoto"]').first();
      if (await photo.count().catch(() => 0) > 0 && await centerInView(page, photo)) {
        const photoCount = Math.min(4, await currentTweet.locator('[data-testid="tweetPhoto"]').count().catch(() => 1)); // đếm TRƯỚC khi mở viewer
        await dismissRandomNotice(page, log, deps);
        const blurred = await loadBlurredImage(page, currentTweet, photo, clickVisibly, log);
        let openIt = blurred !== 'failed';
        if (blurred === 'loaded') {
          openedThisBeat = true;
          await page.waitForTimeout(humanBetween(1200, 4000) * moodDwellScale(mood)); // ảnh vừa hiện ra -> nhìn ngay trong bài
          openIt = Math.random() < 0.6; // nhiều khi nhìn trong bài là đủ, không phóng to
        }
        if (openIt && await tryClick(page, photo, clickVisibly, log, 'ảnh/video')) {
          // Ảnh mở viewer (URL đổi thành .../photo/1 hoặc .../video/1); video có khi chỉ phát / dừng ngay trong bài -> không có gì để đóng
          const viewerOpened = await page.waitForURL((u) => /\/status\/\d+\/(photo|video)\//.test(u.pathname), { timeout: await photo.locator('[data-testid="videoPlayer"]').count().catch(() => 0) ? 3000 : 7000 }).then(() => true).catch(() => false); // ảnh luôn mở viewer, mạng chậm thì mở muộn
          log(viewerOpened ? '[browse] Xem ảnh/video trong bài đang đọc...' : '[browse] Bấm vào ảnh/video, xem ngay trong bài...');
          openedThisBeat = true;
          if (key) memory.opened.add(key);
          await page.waitForTimeout(randomBetween(2000, 5500));
          // Bài nhiều ảnh: thường bấm mũi tên xem thêm vài ảnh, không phải lúc nào cũng xem hết
          if (viewerOpened && photoCount > 1 && Math.random() < 0.75) {
            const more = randomInt(1, photoCount - 1);
            for (let i = 0; i < more; i++) {
              await page.keyboard.press('ArrowRight').catch(() => {});
              await page.waitForTimeout(humanBetween(900, 3500));
            }
            log(`[browse] Xem thêm ${more} ảnh của bài.`);
          }
          if (viewerOpened) await page.keyboard.press('Escape').catch(() => {}); // viewer ảnh/video trên X đóng bằng Esc
          await page.waitForTimeout(randomBetween(500, 1200));
          if (!isHomeUrl(page)) await ensureBackOnHome(page, log, moveMouseVisibly, clickVisibly, deps); // Esc không đóng được / lỡ mở sang trang bài
        }
      }
    }

    if (canOpen && !openedThisBeat && Math.random() < 0.13 * openFactor) {
      const article = currentTweet.locator('[alt="Article cover image"]').first();
      const homeUrl = page.url();
      let articleOpened = false;
      if (await article.count().catch(() => 0) > 0 && await centerInView(page, article)) {
        await dismissRandomNotice(page, log, deps);
        const cover = await loadBlurredImage(page, currentTweet, article, clickVisibly, log);
        if (cover === 'loaded') await page.waitForTimeout(humanBetween(800, 2200));
        if (cover !== 'failed' && await tryClick(page, article, clickVisibly, log, 'bài báo')) {
          articleOpened = await page.waitForURL((u) => u.href !== homeUrl, { timeout: 8000 }).then(() => true).catch(() => false);
          if (!articleOpened) log('[browse] Bấm bài báo nhưng trang không chuyển -- lướt tiếp.');
        }
      }
      if (articleOpened) { // chỉ lùi trang khi trang đã chuyển thật -- lùi lúc còn ở Home là văng khỏi Home
        openedThisBeat = true;
        if (key) memory.opened.add(key);
        log('[browse] Mở xem 1 bài báo được đăng lại...');
        await readDetail(page, moveMouseVisibly, mood, 4);
        await page.goBack({ timeout: 15000 }).catch(() => {});
        // Đã có lần quan sát thực tế: goBack() ở đây khiến CẢ TAB bị
        // đóng luôn (không rõ nguyên nhân từ phía Chrome/profile, không
        // phải lỗi logic ở đây) -- không phải chỉ điều hướng nhầm URL.
        // Không check sớm thì mọi lệnh Playwright sau đó (kể cả các
        // isVisible() bên trong ensureBackOnHome/backToHome) đều crash
        // ngay lập tức nhưng bị .catch() nuốt mất, khiến log tưởng nhầm
        // là "chưa thấy, thử lại" trong khi thực ra trang đã chết hẳn --
        // dừng NGAY và rõ ràng ở đây thay vì dò dẫm vô ích rồi crash mù
        // mờ ở 1 chỗ khác xa hơn.
        if (page.isClosed()) {
          throw new Error('Trang đã bị đóng ngay sau goBack() (mở bài báo) -- dừng phiên lướt Home tại đây.');
        }
        await page.waitForTimeout(randomBetween(1000, 2200));
        await ensureBackOnHome(page, log, moveMouseVisibly, clickVisibly, deps); // [UPDATE U4] truyền deps
      }
    }

    if (canOpen && !openedThisBeat && Math.random() < CONFIG.quotedPostChance * openFactor) {
      if (await openQuotedPost(page, log, moveMouseVisibly, clickVisibly, currentTweet, mood, deps)) { openedThisBeat = true; memory.opened.add(key); }
    }
    if (key && !openedThisBeat && hasTime(page, 15000) && Math.random() < CONFIG.authorVisitChance * openFactor) {
      openedThisBeat = await visitAuthor(page, log, moveMouseVisibly, clickVisibly, currentTweet, mood, deps);
    }
    if (key && !openedThisBeat && Math.random() < CONFIG.authorCardChance * openFactor) {
      openedThisBeat = await peekAuthorCard(page, log, moveMouseVisibly, clickVisibly, currentTweet, mood, deps);
    }

    if (Math.random() < 0.15) {
      await momentumScroll(page, -randomBetween(80, 220));
      await page.waitForTimeout(randomBetween(600, 1500));
      log('[browse] Cuộn lại chút để đọc lại...');
    }
  } else {
    // Chỉ liếc qua (tên người đăng + dòng đầu) -- nhịp liếc theo thói quen profile, lệch theo lần chạy (persona().glanceMs)
    const glance = require('common/xlv1_humanInput').persona(page).glanceMs;
    await page.waitForTimeout(humanBetween(glance * 0.5, glance * 1.6));
    page.__glanceStreak = (page.__glanceStreak || 0) + 1; // liếc qua nhiều bài liền (bài chán) -> dễ lướt nhanh hơn ở nhịp sau

    if (Math.random() < 0.12) {
      const linkCandidates = page.locator('[data-testid="tweet"] a');
      const link = await firstVisibleLocator(page, linkCandidates);
      if (link) {
        await link.hover({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(randomBetween(400, 1200));
        log('[browse] Rê chuột qua 1 link, không bấm...');
      }
    }
  }

  if (!openedThisBeat && Math.random() < 0.1 * openFactor) {
  const tweets = page.locator('[data-testid="tweet"]');
  // Mở ĐÚNG bài đang nhìn (bài rõ nhất trên màn hình), miễn phần CHỮ của nó đang hiện trọn -- trước đây bốc ngẫu nhiên 1 bài nằm TRỌN
  // trên màn hình nên vừa đọc bài A lại mở bài B, và bài dài thì không bao giờ mở được (14/12/2026). Bài đang nhìn không hợp (chữ bị
  // khuất / đã mở rồi) thì lấy bài khác đang hiện đủ chữ. Không cuộn tới bài ngoài màn hình -> trang không giật nhảy.
  const looking = await mostVisibleTweet(page);
  const texts = await tweets.evaluateAll((els) => els.map((el) => {
    const t = el.querySelector('[data-testid="tweetText"]');
    if (!t) return false;
    const r = t.getBoundingClientRect();
    return r.height > 0 && r.top > 60 && r.bottom < window.innerHeight - 10;
  })).catch(() => []);
  const order = [...new Set([...(looking ? [looking.rect.i] : []), ...shuffle(texts.map((_, i) => i))])].filter((i) => texts[i]);
  let tweet = null, openKey = null;
  for (const i of order) {
    openKey = await tweetKey(tweets.nth(i));
    if (!openKey || memory.opened.has(openKey)) continue; // không có giờ đăng = quảng cáo -> bỏ qua
    tweet = tweets.filter({ has: page.locator(`a[href="${openKey}"]:has(time)`) }).first(); // bám theo link, không theo số thứ tự
    break;
  }
  if (!tweet) log('[browse] Không có bài nào đang hiện đủ chữ để mở -- lướt tiếp.');

  if (tweet) {
    const tweetText = tweet.locator('[data-testid="tweetText"]').first();
    const beforeUrl = page.url();
    let opened = false;

    log('[browse] Mở xem 1 bài, đang chờ xác nhận...');

    try {
      if (!(await clickTweetText(page, tweetText, moveMouseVisibly, clickVisibly, log, deps, 'bài đang xem'))) {
        throw new Error('không bấm được vào phần chữ của bài');
      }

      // Điều kiện 1: URL phải chuyển sang trang chi tiết post.
      const reachedPostUrl = await page
        .waitForURL(
          url => url.href !== beforeUrl, // trang đổi sang chỗ khác là biết ngay, không đứng chờ hết 10s
          { timeout: 10000 }
        )
        .then(() => /\/status\/\d+(?:\/|$)/.test(new URL(page.url()).pathname))
        .catch(() => false);

      if (!reachedPostUrl) {
        throw new Error(
          'Đã click nhưng URL không chuyển sang trang /status/'
        );
      }

      // Điều kiện 2: ô trả lời hiện ra -- hoặc nút lùi trên đầu trang bài (bài giới hạn người trả lời thì không có ô trả lời).
      const tweetTextarea = page
        .locator('[data-testid="tweetTextarea_0"]')
        .or(page.locator('[data-testid="app-bar-back"]'))
        .first();

      const textareaAppeared = await tweetTextarea
        .waitFor({
          state: 'visible',
          timeout: 10000,
        })
        .then(() => true)
        .catch(() => false);

      if (!textareaAppeared) {
        throw new Error(
          'Đã vào URL post nhưng nội dung bài không hiện ra'
        );
      }

      opened = true;
      log(
        '[browse] Đã mở post thành công.'
      );
    } catch (err) {
      log(`[browse] Mở post thất bại: ${err.message}`);
    }

    if (page.isClosed()) {
      throw new Error(
        'Trang đã bị đóng trong lúc mở chi tiết tweet.'
      );
    }

    if (opened) {
      // Chỉ đọc khi đã xác nhận thật sự vào post.
      memory.opened.add(openKey);
      const scrolled = await readDetail(page, moveMouseVisibly, mood, 3);
      log(scrolled ? `[browse] Đọc bài + lướt bình luận ${scrolled} cú.` : '[browse] Đọc bài xong, không xem bình luận.');

      // Quay lại bằng tab Home, không dùng page.goBack().
      await backToHome(
        page,
        log,
        moveMouseVisibly,
        clickVisibly,
        deps
      ).catch(err => {
        log(`[browse] Không quay lại Home được: ${err.message}`);
      });
    } else if (isHomeUrl(page)) {
      log('[browse] Vẫn ở Home -- lướt tiếp.'); // bấm hụt mà trang không đổi thì không có gì phải hồi phục
    } else {
      // Click không mở được post: không gọi goBack().
      log(
        '[browse] Post không tải được, bấm Home để hồi phục...'
      );

      await page.keyboard.press('Escape').catch(() => {});

      await backToHome(
        page,
        log,
        moveMouseVisibly,
        clickVisibly,
        deps
      ).catch(err => {
        log(`[browse] Hồi phục về Home thất bại: ${err.message}`);
      });

      await page.waitForTimeout(randomBetween(1000, 2200));
    }
  }
}

return likedThisBeat;
}

// Quay lại Home sau 1 chuyến đi -- LUÔN bấm vào tab Home trên thanh
// điều hướng (data-testid="AppTabBar_Home_Link"), đúng cách người thật
// quay lại Home: điều hướng NỘI BỘ trong SPA, không bao giờ tải lại
// trang. TRƯỚC ĐÂY dùng goto() cứng (toàn bộ hoặc làm dự phòng), tải
// lại toàn bộ trang, dễ tạo ra trạng thái DOM tạm thời lúc đang tải rồi
// lỡ tay bấm trúng thứ không mong muốn, và nhìn giống hệt bấm F5 liên
// tục -- đã bỏ hoàn toàn theo yêu cầu, không còn goto() nào trong hàm
// này nữa.
async function backToHome(page, log, moveMouseVisibly, clickVisibly,deps) {
  // Lớp bảo vệ THỨ 2 (bên cạnh check ngay sau goBack() ở
  // readAndScrollBeat) -- phòng trường hợp việc đóng tab xảy ra KHÔNG
  // đồng bộ (Chrome xử lý xong việc đóng chậm hơn vài chục ms so với
  // lúc goBack() trả về), khiến check đầu bị lọt. backToHome() được
  // gọi từ RẤT NHIỀU nơi (5 "chuyến đi" + watchdog + ensureBackOnHome),
  // đặt check ở đây bảo vệ được TẤT CẢ, không chỉ riêng đường goBack().
  if (page.isClosed()) {
    throw new Error('backToHome(): trang đã bị đóng, không thể thao tác gì thêm.');
  }

  // Tên biến KHÔNG được trùng hàm homeTab() -- trước 14/12/2026 trùng nên dòng chờ "For you" ở cuối luôn ném lỗi (bị .catch nuốt), chưa bao giờ chờ Home hiện ra.
  const homeLink = page.locator('[data-testid="AppTabBar_Home_Link"]').first();
  const homeLinkVisible = await homeLink.isVisible({ timeout: 3000 }).catch(() => false);

  if (!homeLinkVisible) {
    log('[browse] Không thấy tab Home trên toolbar để bấm -- bỏ qua, không tải lại trang.');
    return;
  }
  await dismissRandomNotice(page, log, deps);
  if (!(await tryClick(page, homeLink, clickVisibly, log, 'nút Home'))) {
    // Thường do 1 menu / hộp thoại đang che -- Esc đóng nó rồi bấm lại 1 lần
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(randomBetween(500, 1200));
    if (!(await tryClick(page, homeLink, clickVisibly, log, 'nút Home (lần 2)'))) return;
  }
  await ambientMouseMove(page, moveMouseVisibly);
  await page.waitForURL((u) => /^\/home\/?$/.test(u.pathname), { timeout: 15000 }).catch(() => {});
  await homeTab(page, 'For you').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  if (!(await isOnHome(page))) log(`[browse] Đã bấm Home nhưng chưa thấy trang Home (đang ở ${page.url().slice(0, 80)}).`);
}

// Sau khi rời Home TẠM THỜI (mở 1 bài/bài báo rồi page.goBack()), xác
// nhận nhẹ xem đã thực sự về đúng Home chưa -- nếu goBack() vì lý do
// gì đó (lịch sử SPA lệch, mạng chậm...) không đưa về đúng chỗ, tự gọi
// backToHome() để hồi phục thay vì để các bước sau đó chạy mù trên 1
// trang không phải Home mà không ai hay.
async function ensureBackOnHome(page, log, moveMouseVisibly, clickVisibly, deps) { // [UPDATE U4] nhận deps
  const maxAttempts = 3; // giới hạn số lần thử -- không lặp mãi nếu Home không bao giờ xuất hiện
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (page.isClosed()) {
      throw new Error('ensureBackOnHome(): trang đã bị đóng, dừng lại thay vì lặp tiếp vô ích.');
    }

    await homeTab(page, 'For you').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {}); // isVisible() không chờ -- trang vừa lùi về cần chút thời gian
    const onHome = await isOnHome(page);
    if (onHome) return; // đã về đúng Home -- xong, không cần làm gì thêm

    log(`[browse] goBack() có vẻ không về đúng Home (lần ${attempt}/${maxAttempts}) -- bấm tab Home rồi kiểm tra lại.`);
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps); // [UPDATE U4]
  }
  log(`[browse] Sau ${maxAttempts} lần thử vẫn chưa xác nhận về Home -- bỏ cuộc, đi tiếp.`);
}

// Thỉnh thoảng ghé qua tab "Following" trên chính Home rồi quay lại
// "For you" -- thêm 1 trục biến thể mới, trước đây phiên nào cũng chỉ
// ở đúng 1 tab "For you" suốt.
// Hộp "Add your team" của trang chủ đề (lúc có lúc không) -- bấm "Not now", không chọn gì.
async function closeTopicPrompt(page, log, clickVisibly, ms) {
  const notNow = page.getByRole('dialog').getByRole('button', { name: /^Not now$/i }).first();
  if (!(await notNow.waitFor({ state: 'visible', timeout: ms }).then(() => true).catch(() => false))) return;
  await page.waitForTimeout(randomBetween(700, 2000)); // đọc xem hộp hỏi gì
  if (await tryClick(page, notNow, clickVisibly, log, 'Not now')) log('[browse] Trang chủ đề hỏi chọn đội -- bấm Not now.');
  await notNow.waitFor({ state: 'hidden', timeout: 4000 }).catch(() => {});
}

// Tab chủ đề riêng (VD "NFL") có lúc hiện ngay trong Home, có lúc mở ra 1 TRANG KHÁC (có nút lùi, tab con Home / Games / Standings...), lần đầu còn bật hộp "Add your team".
// Đóng hộp bằng "Not now" (không chọn gì) -> lướt -> có lúc xem tab con / mở 1 bài -> quay ra Home.
async function readTopicPage(page, log, moveMouseVisibly, clickVisibly, deps) {
  const mood = { name: 'browser', abandonChance: 0.14 };
  const closePrompt = (ms) => closeTopicPrompt(page, log, clickVisibly, ms);
  try {
    await closePrompt(5000);
    if (!(await waitLoaded(page, log, mood, 'trang chủ đề'))) return;
    await page.waitForTimeout(humanBetween(1000, 2800));
    await skimList(page, moveMouseVisibly, mood, 1, 2);
    await closePrompt(300); // hộp có khi hiện muộn
    if (hasTime(page, 10000) && Math.random() < 0.3) {
      const name = await switchSubTab(page, log, clickVisibly, /^(Games|Standings|Players)$/i);
      if (name) { log(`[browse] Xem mục ${name}.`); await skimList(page, moveMouseVisibly, mood, 0, 1); }
    } else if (hasTime(page, 14000) && Math.random() < 0.25) {
      await openListedPost(page, log, moveMouseVisibly, clickVisibly, mood, deps);
    }
    await closePrompt(300);
  } finally {
    await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
  }
}

async function visitFollowingTab(page, log, moveMouseVisibly, clickVisibly,deps) {
  // Tài khoản có tab riêng (VD "NFL") cạnh For you / Following thì có lúc ghé tab đó thay vì Following
  let name = 'Following';
  if (Math.random() < CONFIG.otherTabChance) {
    const all = page.locator('[data-testid="primaryColumn"]').getByRole('tab');
    const names = await all.allInnerTexts().catch(() => []);
    const others = (await inViewportIndexes(page, all)).map((i) => (names[i] || '').trim()).filter((n) => n && !/^(For you|Following)$/i.test(n));
    if (others.length) name = others[randomInt(0, others.length - 1)];
  }
  const followingTab = homeTab(page, name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const visible = await followingTab.isVisible({ timeout: 1000 }).catch(() => false);
  if (!visible) return;

  await dismissRandomNotice(page, log, deps);
  if (!(await tryClick(page, followingTab, clickVisibly, log, `tab ${name}`))) return;
  log(`[browse] Ghé xem tab ${name} một lát...`);
  if (name !== 'Following' && await page.waitForURL((u) => !/^\/home\/?$/.test(u.pathname), { timeout: 3000 }).then(() => true).catch(() => false)) {
    return readTopicPage(page, log, moveMouseVisibly, clickVisibly, deps);
  }
  if (name !== 'Following') await closeTopicPrompt(page, log, clickVisibly, 500);
  await page.waitForTimeout(randomBetween(1500, 3500));
  await waitLoaded(page, log, { name: 'browser' }, `tab ${name}`, { home: true });

  const ticks = randomInt(1, 2);
  for (let i = 0; i < ticks; i++) {
    // Trang chủ đề có khi mở ra MUỘN (mạng chậm) -- lúc đó không còn ở Home nữa, phải đọc theo kiểu trang chủ đề rồi quay ra
    if (!isHomeUrl(page)) return readTopicPage(page, log, moveMouseVisibly, clickVisibly, deps);
    if (Math.random() < 0.6) await ambientMouseMove(page, moveMouseVisibly); // không phải lần cuộn nào cũng cần di chuột trước
    await momentumScroll(page, randomBetween(200, 500));
    await page.waitForTimeout(randomBetween(800, 2000));
  }

  // Thấy bài hay thì mở ra đọc luôn rồi mới về For you
  if (hasTime(page, 14000) && Math.random() < 0.2 && await openListedPost(page, log, moveMouseVisibly, clickVisibly, { name: 'browser', abandonChance: 0.14 }, deps) && !isHomeUrl(page)) {
    await leaveToHome(page, log, moveMouseVisibly, clickVisibly, deps);
  }

  const forYouTab = homeTab(page, 'For you');
  const forYouVisible = await forYouTab.isVisible({ timeout: 1000 }).catch(() => false);
  if (forYouVisible) {
    await dismissRandomNotice(page, log, deps);
    await tryClick(page, forYouTab, clickVisibly, log, 'tab For you');
    await forYouTab.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  }
  await page.waitForTimeout(randomBetween(500, 1200));
}

// Tab Notifications ở thanh bên có chấm số thông báo chưa đọc không -- X ghi số đó vào aria-label của link
// (VD "Notifications (3 unread notifications)") và hiện 1 badge aria-live bên trong. Không đọc được thì coi như không có.
async function hasUnreadNotifications(page) {
  const link = page.locator('[data-testid="AppTabBar_Notifications_Link"]').first();
  const label = await link.getAttribute('aria-label', { timeout: 1500 }).catch(() => null);
  if (label && /unread/i.test(label)) return true;
  const badge = await link.locator('[aria-live="polite"]').first().innerText({ timeout: 500 }).catch(() => '');
  return /\d/.test(badge);
}

// Chuỗi selector dự phòng cho danh sách "item" thông báo -- CHƯA XÁC
// MINH được đúng selector thật trên DOM X, nên thử lần lượt vài
// phương án phổ biến thay vì phụ thuộc 100% vào 1 selector duy nhất.
// Nếu không cái nào khớp, gửi tôi selector đúng để thêm vào danh sách.
const NOTIFICATION_ITEM_SELECTORS = [
  '[data-testid="cellInnerDiv"]',
  '[data-testid="notification"]',
  'article',
];

async function locateNotificationItems(page) {
  for (const sel of NOTIFICATION_ITEM_SELECTORS) {
    const items = page.locator(sel);
    const count = await items.count().catch(() => 0);
    if (count > 0) return items;
  }
  return null;
}

async function checkNotifications(page, log, moveMouseVisibly, clickVisibly, mood,deps) {
  const tab = page.locator('[data-testid="AppTabBar_Notifications_Link"]');
  const tabVisible = await tab.first().isVisible({ timeout: 1000 }).catch(() => false);
  if (!tabVisible) return;

  // BỌC try/finally: dù bất kỳ bước nào bên trong throw lỗi (kể cả sau
  // khi đã điều hướng rời khỏi Home), vẫn LUÔN cố quay lại Home ở cuối
  // -- trước đây nếu click nút back lỗi thì backToHome() bị bỏ qua
  // luôn, để script kẹt lại ở màn chi tiết 1 thông báo.
  try {
    await dismissRandomNotice(page, log, deps);
    await clickVisibly(page, tab.first());
    log('[browse] Ghé xem Thông báo...');
    const scale = moodDwellScale(mood);
    if (!(await waitLoaded(page, log, mood, 'Thông báo', { sel: inColumn('article') }))) return;
    await page.waitForTimeout(humanBetween(1500, 3500) * scale);

    // Thỉnh thoảng chỉ LIẾC qua rồi rời đi ngay, không bấm vào thông báo
    // nào cả.
    const justGlance = Math.random() < 0.22;
    if (!justGlance) {
      // Xem ĐÚNG 1 thông báo rồi thôi -- KHÔNG bấm nút back trên toolbar
      // (app-bar-back) để quay lại danh sách xem thêm cái khác nữa; đã
      // bỏ hành vi đó theo yêu cầu. Việc quay lại Home đã có backToHome()
      // ở khối finally bên dưới lo, không cần điều hướng lùi ở đây nữa.
      const items = await locateNotificationItems(page);
      // [UPDATE U7] chỉ chọn thông báo đang nằm trọn trên màn hình -- tránh giật nhảy trang tới 1 mục ngoài khung nhìn
      const visibleItemIdxs = items ? await inViewportIndexes(page, items) : [];
      const count = visibleItemIdxs.length;
      if (count > 0) {
        const item = items.nth(visibleItemIdxs[randomInt(0, count - 1)]);
        await dismissRandomNotice(page, log, deps);
        const listUrl = page.url();
        if (await tryClick(page, item, clickVisibly, log, 'thông báo')) {
          log('[browse] Xem 1 thông báo...');
          // Có thông báo bấm vào không mở trang nào -> đọc ngay tại danh sách
          const moved = await page.waitForURL((u) => u.href !== listUrl, { timeout: 6000 }).then(() => true).catch(() => false);
          if (!moved || await waitLoaded(page, log, mood, 'nội dung thông báo', { from: listUrl })) {
            await page.waitForTimeout(humanBetween(1800, 5000) * scale);
            if (moved && Math.random() < 0.45) await skimList(page, moveMouseVisibly, mood, 1, 2);
          }
        }
      }
    } else {
      log('[browse] Chỉ liếc qua Thông báo rồi rời đi...');
    }
  } finally {
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {}); // [UPDATE U4] truyền deps
  }
}

// [UPDATE U2] Các index phần tử nằm TRỌN trong khung nhìn (cả ngang lẫn dọc) -- có `clip` thì
// dùng thêm mép trái/phải của phần tử đó làm giới hạn ngang (VD dải tab Explore có overflow:hidden, tab bị
// che bên phải vẫn "nằm trong viewport" nhưng mắt người không thấy, không được chọn).
async function inViewportIndexes(page, locator, clip = null) {
  const rects = await locator.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; })).catch(() => []);
  let bound = await page.evaluate(() => ({ l: 0, t: 0, r: window.innerWidth, b: window.innerHeight })).catch(() => ({ l: 0, t: 0, r: 1280, b: 900 }));
  if (clip) {
    const c = await clip.boundingBox().catch(() => null);
    if (c) bound = { ...bound, l: Math.max(bound.l, c.x), r: Math.min(bound.r, c.x + c.width) }; // chỉ kẹp CHIỀU NGANG -- dải tab chỉ bị che theo chiều ngang, kẹp cả chiều dọc thì tab lệch vài px do padding là bị loại oan
  }
  return rects.map((r, i) => (r.w > 0 && r.h > 0 && r.l >= bound.l - 1 && r.r <= bound.r + 1 && r.t >= bound.t - 1 && r.b <= bound.b + 1 ? i : -1)).filter((i) => i >= 0);
}

// [UPDATE U2] Chuyển sang 1 tab con của Explore (For you/Trending/News/Sports/Entertainment) --
// chỉ chọn tab CHƯA được chọn và đang thực sự hiện trong dải tab.
async function switchExploreTab(page, log, clickVisibly, mood, deps, visited = new Set()) {
  const list = page.locator('[data-testid="ScrollSnap-List"]').first();
  if (!(await list.isVisible({ timeout: 3000 }).catch(() => false))) return null;
  const tabs = list.locator('a[role="tab"][aria-selected="false"]');
  const hrefs = await tabs.evaluateAll((els) => els.map((e) => e.getAttribute('href'))).catch(() => []);
  const idxs = (await inViewportIndexes(page, tabs, list)).filter((i) => !visited.has(hrefs[i])); // bỏ tab đã xem trong chuyến này
  if (idxs.length === 0) return null;
  const tab = tabs.nth(idxs[randomInt(0, idxs.length - 1)]);
  const href = await tab.getAttribute('href').catch(() => null);
  await page.waitForTimeout(randomBetween(400, 1200)); // liếc dải tab trước khi bấm
  await dismissRandomNotice(page, log, deps);
  await clickVisibly(page, tab);
  if (href) await page.locator(`a[role="tab"][href="${href}"][aria-selected="true"]`).first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  log(`[explore] Chuyển sang tab ${href ? href.split('/').pop() : '(?)'}`);
  await page.waitForTimeout(humanBetween(1500, 3500) * moodDwellScale(mood));
  return href || '?';
}

// [UPDATE U2] Mở 1 trend đang hiện trên màn hình -> đọc kết quả tìm kiếm của trend đó.
async function openRandomTrend(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  const trends = page.locator('[data-testid="trend"]');
  let idxs = await inViewportIndexes(page, trends);
  // Chưa thấy trend nào trọn trong màn hình: cuộn xuống 1 cú, vẫn không có (VD đã lướt quá hết danh sách) thì cuộn NGƯỢC lên tối đa 2 cú
  for (const delta of [randomBetween(200, 420), -randomBetween(350, 650), -randomBetween(350, 650)]) {
    if (idxs.length > 0) break;
    await momentumScroll(page, delta);
    await page.waitForTimeout(randomBetween(700, 1500));
    idxs = await inViewportIndexes(page, trends);
  }
  if (idxs.length === 0) { log('[explore] Không thấy trend nào để mở.'); return false; }

  const trend = trends.nth(idxs[randomInt(0, idxs.length - 1)]);
  const label = ((await trend.innerText().catch(() => '')) || '').split('\n').map((t) => t.trim()).filter(Boolean).join(' | ').slice(0, 80);
  await trend.hover({ timeout: 2000 }).catch(() => {}); // rê vào đọc tên trend trước
  await page.waitForTimeout(randomBetween(500, 1400));

  // Bấm vào PHẦN CHỮ bên trái của trend -- góc phải có nút "..." (caret) mở menu "Not interested", bấm trúng là ra popup
  const before = page.url();
  await dismissRandomNotice(page, log, deps);
  const box = await trend.boundingBox({ timeout: 1000 }).catch(() => null); // đo SAU khi đóng popup -- đóng xong danh sách có thể xê dịch
  if (!box) return false;
  await clickVisibly(page, { x: box.x + box.width * randomBetween(0.08, 0.3), y: box.y + box.height * 0.2, width: box.width * 0.3, height: box.height * 0.6 });
  const moved = await page.waitForURL((u) => u.href !== before, { timeout: 10000 }).then(() => true).catch(() => false);
  if (!moved) { log(`[explore] Bấm trend "${label}" nhưng trang không chuyển -- bỏ qua.`); await page.keyboard.press('Escape').catch(() => {}); return false; }

  log(`[explore] Mở trend: ${label}`);
  const scale = moodDwellScale(mood);
  if (!(await somethingToRead(page, log, mood, 'kết quả', { sel: inColumn('[data-testid="tweet"]'), from: before }))) return true;
  await page.waitForTimeout(humanBetween(2000, 4500) * scale);
  let reads = maybeAbandonEarly(mood, mood.name === 'skimmer' ? randomInt(1, 2) : randomInt(1, 3));
  for (let i = 0; i < reads; i++) {
    if (Math.random() < 0.6) await ambientMouseMove(page, moveMouseVisibly);
    await momentumScroll(page, randomBetween(250, 600));
    await page.waitForTimeout(randomBetween(1200, 3000) * scale);
    await loadVisibleImage(page, mood, 0.22);
  }
  return true;
}

// [UPDATE U2] Xem xong 1 tab (đang ở trang kết quả trend) -> bấm lại Explore ở thanh trái để quay về dải tab.
async function returnToExplore(page, log, clickVisibly, deps) {
  const exploreLink = page.locator('[data-testid="AppTabBar_Explore_Link"]').first();
  if (!(await exploreLink.isVisible({ timeout: 2000 }).catch(() => false))) return false;
  await dismissRandomNotice(page, log, deps);
  await clickVisibly(page, exploreLink);
  const ok = await page.locator('[data-testid="ScrollSnap-List"]').first().waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  if (ok) await page.waitForTimeout(randomBetween(1000, 2500));
  return ok;
}

// [UPDATE U2] Explore: xem 1-3 tab con, MỖI tab lướt 0-2 cú rồi ~65% bấm 1 trend xem kết quả (còn lại chỉ lướt).
// ctx.deadline (hạn phiên) -- hết giờ thì không sang tab kế, nhưng tab đầu luôn xem trọn (lướt + trend).
async function checkExplore(page, log, moveMouseVisibly, clickVisibly, mood, deps, ctx = {}) {
  const tab = page.locator('[data-testid="AppTabBar_Explore_Link"]');
  const tabVisible = await tab.first().isVisible({ timeout: 1000 }).catch(() => false);
  if (!tabVisible) return;

  try {
    await dismissRandomNotice(page, log, deps);
    await clickVisibly(page, tab.first());
    log('[browse] Ghé xem Explore/Trending...');
    const scale = moodDwellScale(mood);
    if (!(await waitLoaded(page, log, mood, 'Explore', { sel: inColumn('[data-testid="trend"]', '[data-testid="tweet"]', '[data-testid^="news_"]') }))) return;
    await page.waitForTimeout(humanBetween(1500, 3500) * scale);

    const [minTabs, maxTabs] = CONFIG.exploreTabsRange;
    const plannedTabs = maybeAbandonEarly(mood, randomInt(minTabs, mood.name === 'skimmer' ? Math.min(2, maxTabs) : maxTabs));
    const visited = new Set();
    let leftExplore = false; // đã vào trang kết quả trend (rời dải tab) chưa
    for (let t = 0; t < plannedTabs; t++) {
      if (t > 0) {
        if (ctx.deadline && Date.now() > ctx.deadline - 5000) { log('[explore] Sắp hết giờ phiên -- không xem thêm tab.'); break; }
        // Đang ở trang kết quả trend -> bấm Explore ở thanh trái về dải tab; vẫn ở Explore (không bấm trend) thì bấm thẳng tab kế
        if (leftExplore && !(await returnToExplore(page, log, clickVisibly, deps))) { log('[explore] Không quay lại được dải tab Explore -- dừng.'); break; }
        leftExplore = false;
      }
      // Tab đầu có lúc ở lại luôn tab đang mở sẵn; từ tab thứ 2 luôn bấm sang 1 tab CHƯA xem
      let href = null;
      if (t > 0 || Math.random() >= CONFIG.exploreStayFirstTabChance) {
        href = await switchExploreTab(page, log, clickVisibly, mood, deps, visited);
        if (!href && t > 0 && (await returnToExplore(page, log, clickVisibly, deps))) href = await switchExploreTab(page, log, clickVisibly, mood, deps, visited); // dải tab bị cuộn khuất -> về Explore rồi thử lại
      }
      if (!href) href = await page.locator('[data-testid="ScrollSnap-List"] a[role="tab"][aria-selected="true"]').first().getAttribute('href').catch(() => null);
      if (href) visited.add(href);

      // Lướt danh sách trend 0-2 cú
      for (let i = 0, n = mood.name === 'skimmer' ? randomInt(0, 1) : randomInt(0, 2); i < n; i++) {
        if (Math.random() < 0.6) await ambientMouseMove(page, moveMouseVisibly); // không phải lần cuộn nào cũng cần di chuột trước
        await momentumScroll(page, randomBetween(200, 500));
        await page.waitForTimeout(randomBetween(1000, 2500) * scale);
      }
      // ~65% bấm 1 trend vào xem tiếp; còn lại chỉ lướt thêm 1 cú rồi thôi
      if (Math.random() < PROFILE.exploreOpenTrendChance) {
        leftExplore = await openRandomTrend(page, log, moveMouseVisibly, clickVisibly, mood, deps);
      } else {
        log('[explore] Chỉ lướt danh sách trend, không bấm.');
        await momentumScroll(page, randomBetween(200, 500));
        await page.waitForTimeout(randomBetween(1200, 3000) * scale);
      }
    }
  } finally {
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {}); // [UPDATE U4] truyền deps
  }
}

async function checkMessages(page, log, moveMouseVisibly, clickVisibly, mood,deps) {
  const tab = page.locator('[data-testid="AppTabBar_DirectMessage_Link"]');
  const tabVisible = await tab.first().isVisible({ timeout: 1000 }).catch(() => false);
  if (!tabVisible) return;

  try {
    await dismissRandomNotice(page, log, deps);
    await clickVisibly(page, tab.first());
    log('[browse] Ghé check tin nhắn...');
    // Khung Chat hiện trước, danh sách còn là các ô xám -- có chữ thật trong danh sách mới là tải xong
    const passcode = page.locator('[data-testid="pin-code-input-container"]').first();
    const inbox = page.locator('[data-testid="dm-inbox-panel"]').first();
    const ready = async () => await passcode.isVisible() || (await inbox.isVisible() && (await inbox.innerText({ timeout: 500 })).trim().length > 25);
    if (!(await waitLoaded(page, log, mood, 'Chat', { ready }))) return;
    const saved = page.__browse?.saved;
    const locked = await passcode.isVisible().catch(() => false);
    if (saved) saved.chatLocked = locked; // bị khoá thì các lần chạy sau ít ghé Chat hơn
    if (locked) {
      log('[browse] Chat đòi mã passcode -- không nhập, nhìn rồi ra.');
      await page.waitForTimeout(humanBetween(1000, 3000));
      return;
    }
    await page.waitForTimeout(humanBetween(1500, 4000) * moodDwellScale(mood));
  } finally {
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {}); // [UPDATE U4] truyền deps
  }
}

async function checkProfile(page, log, moveMouseVisibly, clickVisibly, mood, deps) { // [UPDATE U4] nhận deps
  const tab = page.locator('[data-testid="AppTabBar_Profile_Link"]');
  const tabVisible = await tab.first().isVisible({ timeout: 1000 }).catch(() => false);
  if (!tabVisible) return;

  try {
    await clickVisibly(page, tab.first());
    log('[browse] Ghé xem bài viết của mình...');
    const scale = moodDwellScale(mood);
    if (!(await somethingToRead(page, log, mood, 'trang của mình'))) return;
    await page.waitForTimeout(humanBetween(1500, 3500) * scale);

    let scrollCount = mood.name === 'skimmer' ? randomInt(0, 2) : randomInt(1, 3);
    scrollCount = maybeAbandonEarly(mood, scrollCount);
    for (let i = 0; i < scrollCount; i++) {
      if (Math.random() < 0.6) await ambientMouseMove(page, moveMouseVisibly); // không phải lần cuộn nào cũng cần di chuột trước
      await momentumScroll(page, randomBetween(200, 550));
      await page.waitForTimeout(randomBetween(1000, 2500) * scale);
      await loadVisibleImage(page, mood, 0.2);
    }
  } finally {
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {}); // [UPDATE U4] truyền deps
  }
}

async function checkBookmarks(page, log, moveMouseVisibly, clickVisibly, mood,deps) {
  const link = page.locator('[aria-label="History"]');
  const linkVisible = await link.first().isVisible({ timeout: 1000 }).catch(() => false);
  if (!linkVisible) return;

  try {
    await dismissRandomNotice(page, log, deps);
    await clickVisibly(page, link.first());
    log('[browse] Ghé xem Bookmarks...');
    const scale = moodDwellScale(mood);
    if (!(await somethingToRead(page, log, mood, 'Bookmarks'))) return;
    await page.waitForTimeout(humanBetween(1500, 3500) * scale);

    let scrollCount = mood.name === 'skimmer' ? randomInt(0, 1) : randomInt(1, 2);
    scrollCount = maybeAbandonEarly(mood, scrollCount);
    for (let i = 0; i < scrollCount; i++) {
      if (Math.random() < 0.6) await ambientMouseMove(page, moveMouseVisibly); // không phải lần cuộn nào cũng cần di chuột trước
      await momentumScroll(page, randomBetween(200, 550));
      await page.waitForTimeout(randomBetween(1000, 2500) * scale);
      await loadVisibleImage(page, mood, 0.2);
    }
  } finally {
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {}); // [UPDATE U4] truyền deps
  }
}

// [UPDATE U3] Các mục trong Settings. safePivots = DANH SÁCH TRẮNG các mục con được phép mở
// xem. Không có trong danh sách = chỉ rê chuột đọc mô tả, không bấm. Lý do loại:
//   - Your account: Account information / Download archive (đòi nhập mật khẩu), Change your
//     password (form đổi mật khẩu), Deactivate (vô hiệu hoá tài khoản) -> cả mục KHÔNG bấm gì.
//   - Privacy: Inferred identity / Data sharing / Grok (cả trang là 1 công tắc lớn -- không có gì
//     để "xem", rủi ro bấm nhầm), Privacy center / Privacy policy / Contact us (link ngoài, mở tab mới).
//   - Accessibility: Keyboard shortcuts (/i/keyboard_shortcuts mở hộp thoại, không phải trang).
//   - Security: Connected accounts / Delegate (dễ hỏi lại mật khẩu, ít ai vào chỉ để xem).
const SETTINGS_SECTIONS = [
  { link: 'accountLink', screen: 'accountScreen', name: 'Your account', safePivots: [] },
  { link: 'privacyAndSafetyLink', screen: 'privacyAndSafetyScreen', name: 'Privacy and safety', safePivots: ['/settings/audience_and_tagging', '/settings/your_tweets', '/settings/content_you_see', '/settings/mute_and_block', '/settings/direct_messages', '/settings/spaces', '/settings/contacts', '/settings/about_your_account', '/settings/ads_preferences', '/settings/location_information'] },
  { link: 'accessibilityLink', screen: 'accessibilityScreen', name: 'Accessibility, display and languages', safePivots: ['/settings/accessibility', '/settings/display', '/settings/languages', '/settings/data'] },
  { link: 'accountAccessLink', screen: 'accountAccessScreen', name: 'Security and account access', safePivots: ['/settings/security', '/settings/apps_and_sessions'] },
];
const PASSWORD_PROMPT = 'input[name="current_password"], input[name="password"], input[type="password"]';

// [UPDATE U6] Rê chuột vào 1 điểm bên trong phần tử (phần đang hiện trên màn hình) -- dùng trước
// khi lăn chuột trong Settings, vì lăn khi con trỏ nằm trên cột menu trái thì cuộn nhầm cột đó.
async function moveMouseInto(page, locator, moveMouseVisibly) {
  const b = await locator.boundingBox().catch(() => null);
  const vp = page.viewportSize() || { width: 1280, height: 800 };
  const top = b ? Math.max(b.y, 0) : 0, bottom = b ? Math.min(b.y + b.height, vp.height) : 0;
  if (!b || bottom - top < 30) return ambientMouseMove(page, moveMouseVisibly);
  await moveMouseVisibly(page, b.x + b.width * randomBetween(0.2, 0.8), top + (bottom - top) * randomBetween(0.2, 0.8));
}

// [UPDATE U3] Xem 1 mục Settings: bấm mục ở cột trái -> đọc -> rê qua vài mục con -> thỉnh thoảng
// mở 1 mục con trong danh sách trắng. Trả về false nếu phải rút ra (gặp ô mật khẩu / trôi khỏi Settings).
async function visitSettingsSection(page, log, moveMouseVisibly, clickVisibly, mood, deps, sec, scale) {
  const link = page.locator(`[data-testid="${sec.link}"]`).first();
  if (!(await link.isVisible({ timeout: 2000 }).catch(() => false))) { log(`[settings] Không thấy mục "${sec.name}" -- bỏ qua.`); return true; }
  await dismissRandomNotice(page, log, deps);
  await clickVisibly(page, link);
  const screen = page.locator(`[data-testid="${sec.screen}"]`).first();
  if (!(await screen.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false))) { log(`[settings] Mục "${sec.name}" không hiện nội dung -- bỏ qua.`); return true; }
  log(`[settings] Xem mục "${sec.name}"`);
  await page.waitForTimeout(humanBetween(1500, 4000) * scale); // đọc dòng mô tả + lướt mắt qua danh sách

  // Rê chuột qua vài mục con như đang đọc mô tả -- KHÔNG bấm
  const pivots = screen.locator('[data-testid="pivot"]');
  const n = await pivots.count().catch(() => 0);
  for (let i = 0, hovers = Math.min(n, randomInt(1, 3)); i < hovers; i++) {
    await pivots.nth(randomInt(0, n - 1)).hover({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(randomBetween(600, 1700) * scale);
  }

  if (sec.safePivots.length === 0 || Math.random() >= CONFIG.settingsOpenPivotChance) return true;
  const available = [];
  for (const href of sec.safePivots) if (await screen.locator(`a[data-testid="pivot"][href="${href}"]`).first().isVisible().catch(() => false)) available.push(href);
  if (available.length === 0) return true;
  const href = available[randomInt(0, available.length - 1)];
  await clickVisibly(page, screen.locator(`a[data-testid="pivot"][href="${href}"]`).first());
  await page.waitForURL((u) => u.pathname.startsWith(href), { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(randomBetween(800, 1600));
  if (await page.locator(PASSWORD_PROMPT).first().isVisible().catch(() => false)) { log(`[settings] ${href} hỏi mật khẩu -- không nhập, rút ra luôn.`); return false; }
  log(`[settings] Mở xem ${href}`);
  await page.waitForTimeout(humanBetween(2000, 5000) * scale);
  const detail = page.locator('section[aria-labelledby="detail-header"]').first();
  for (let i = 0, scrolls = randomInt(0, 2); i < scrolls; i++) {
    await moveMouseInto(page, detail, moveMouseVisibly); // [UPDATE U6]
    await momentumScroll(page, randomBetween(180, 420));
    await page.waitForTimeout(randomBetween(1000, 2500) * scale);
  }
  return true;
}

// [UPDATE U3] Chuyến đi Settings: More -> Settings -> xem 1-3 mục -> về Home (finally).
async function checkSettings(page, log, moveMouseVisibly, clickVisibly, mood, deps) {
  const more = page.locator('[data-testid="AppTabBar_More_Menu"]').first();
  if (!(await more.isVisible({ timeout: 1000 }).catch(() => false))) return;
  try {
    await dismissRandomNotice(page, log, deps);
    await clickVisibly(page, more);
    const settingsItem = page.locator('[data-testid="settings"]').first();
    if (!(await settingsItem.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false))) {
      log('[settings] Menu More không có mục Settings -- đóng menu, bỏ qua.');
      await page.keyboard.press('Escape').catch(() => {});
      return;
    }
    await page.waitForTimeout(randomBetween(400, 1100)); // liếc menu rồi mới bấm
    await clickVisibly(page, settingsItem);
    await page.waitForURL((u) => u.pathname.startsWith('/settings'), { timeout: 10000 }).catch(() => {});
    log('[settings] Vào Settings...');
    const scale = moodDwellScale(mood);
    await page.waitForTimeout(humanBetween(1500, 3000) * scale);

    const sections = shuffle(SETTINGS_SECTIONS).slice(0, randomInt(...CONFIG.settingsSectionsRange));
    for (const sec of sections) {
      if (page.isClosed() || !new URL(page.url()).pathname.startsWith('/settings')) break; // trôi khỏi Settings thì thôi
      if (!(await visitSettingsSection(page, log, moveMouseVisibly, clickVisibly, mood, deps, sec, scale))) break;
    }
  } finally {
    await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {});
  }
}

const EXCURSION_HANDLERS = {
  notifications: checkNotifications,
  explore: checkExplore,
  messages: checkMessages,
  profile: checkProfile,
  bookmarks: checkBookmarks,
  sidebar: checkSidebar,
  search: checkSearch,
  settings: checkSettings, // [UPDATE U3] KHÔNG có trong CONFIG.excursionTypeWeights -> không bao giờ được rút theo trọng số, chỉ vào qua settingsVisitChance
};

// X thỉnh thoảng tự bật lên đủ loại popup không báo trước lúc nào -- nút
// đóng popup thật có data-testid="app-bar-close". TRƯỚC ĐÂY dùng selector
// quá rộng [role="button"][aria-label="Close"] -- X.com có RẤT NHIỀU nút
// "X" khác nhau cho nhiều mục đích khác nhau (xoá gợi ý, ẩn bài khỏi
// timeline...), selector rộng dễ bấm trúng nhầm nút không phải "đóng
// popup", đẩy trang vào trạng thái lạ rồi kéo theo hàng loạt lượt
// backToHome() không cần thiết (nhìn giống F5 liên tục) -- xác nhận từ
// quan sát thực tế lúc chạy, không phải suy đoán.
async function dismissCloseButtonIfPresent(page, log, clickVisibly,deps) {
  const closeBtn = page.locator('[data-testid="app-bar-close"]');
  const present = await closeBtn.first().isVisible({ timeout: 500 }).catch(() => false);
  if (!present) return false;
  await dismissRandomNotice(page, log, deps);
  await clickVisibly(page, closeBtn.first()).catch(() => closeBtn.first().click({ timeout: 3000 }).catch(() => {}));
  log('[browse] Đóng 1 popup/overlay bất ngờ hiện ra (app-bar-close)');
  return true;
}

// Đôi khi 1 cú click vô tình đưa trang trôi về màn login -- kiểm tra
// URL trước mỗi hành động, thấy trôi về login thì tự cố quay lại Home
// bằng goBack() (KHÔNG dùng goto() theo yêu cầu). QUAN TRỌNG: luồng
// login trên X thường có NHIỀU bước con (mỗi bước tự đẩy 1 mốc lịch sử
// riêng), nên 1 lần goBack() có thể CHƯA thoát hẳn khỏi login -- nếu
// hàm này bị gọi lại LIÊN TỤC mỗi vòng lặp mà không giới hạn, sẽ gọi
// goBack() dồn dập nhiều lần trong tích tắc, lùi qua LUÔN cả Home, cả
// lần điều hướng đầu tiên tới x.com, rồi lùi RA HẲN NGOÀI x.com (ví dụ
// về lại trang trước đó trong lịch sử tab, kiểu google.com) -- ĐÃ XÁC
// NHẬN xảy ra thật khi test. Giới hạn số lần thử qua recoveryState, và
// DỪNG HẲN phiên ngay nếu phát hiện đã lùi ra khỏi x.com -- an toàn hơn
// nhiều so với cố lùi thêm (dễ lùi xa hơn nữa) hoặc cứ chạy tiếp mù
// trên 1 trang hoàn toàn không liên quan.
async function recoverIfOnLoginPage(page, log, lastAction, moveMouseVisibly, clickVisibly, recoveryState,deps) {
  const url = page.url();
  if (!url.includes('/i/flow/login') && !url.includes('/login')) return false;

  if (recoveryState.count >= CONFIG.maxLoginRecoveryAttempts) {
    log(`[browse] Vẫn ở URL giống login (${url}) sau ${recoveryState.count} lần thử goBack() -- DỪNG thử thêm, dừng phiên để an toàn.`);
    recoveryState.giveUp = true;
    return true;
  }

  recoveryState.count++;
  log(`[browse] Bị trôi về trang login (${url}) sau hành động "${lastAction || 'không rõ'}" -- goBack() lần ${recoveryState.count}/${CONFIG.maxLoginRecoveryAttempts}.`);
  await page.goBack({ timeout: 15000 }).catch(() => {});

  const afterUrl = page.url();
  if (!afterUrl.includes('x.com') && !afterUrl.includes('twitter.com')) {
    log(`[browse] goBack() đã lùi RA KHỎI x.com (đang ở ${afterUrl}) -- DỪNG lại ngay, dừng phiên để an toàn.`);
    recoveryState.giveUp = true;
    return true;
  }

  const homeLink = page.locator('[data-testid="AppTabBar_Home_Link"]').first(); // không đặt tên homeTab -- trùng hàm homeTab() dùng bên dưới
  const homeLinkVisible = await homeLink.isVisible({ timeout: 3000 }).catch(() => false);
  if (homeLinkVisible) {
    await dismissRandomNotice(page, log, deps);
    await tryClick(page, homeLink, clickVisibly, log, 'nút Home');
    await ambientMouseMove(page, moveMouseVisibly);
  } else {
    log('[browse] goBack() khỏi login không thấy tab Home -- bỏ qua, không tải lại trang.');
  }
  await homeTab(page, 'For you').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  return true;
}

// [UPDATE U1] Ô "Show N posts" (X báo có bài mới) trên Home. Thấy ô đang nằm trong màn hình thì
// (thường) bấm -> lướt lên vài cú xem bài mới -> đứng đọc 1 lúc -> lướt xuống đọc tiếp. "Kệ" thì
// ghi nhớ trong state, một lúc sau mới xét lại. Trả về true nếu đã bấm (vòng chính tính là 1 nhịp).
const SHOW_NEW_POSTS_XPATH = 'xpath=//*[@data-testid="cellInnerDiv" and .//*[contains(text(),"Show") and contains(text(),"posts")]]';

async function maybeClickShowNewPosts(page, log, moveMouseVisibly, clickVisibly, mood, deps, state) {
  if (Date.now() < state.ignoredUntil) return false;
  const cell = await firstVisibleLocator(page, page.locator(SHOW_NEW_POSTS_XPATH));
  if (!cell) return false;
  if (Math.random() >= PROFILE.showNewPostsClickChance) {
    state.ignoredUntil = Date.now() + randomBetween(...CONFIG.showNewPostsIgnoreMsRange);
    log('[browse] Thấy ô "Show posts" nhưng kệ, đọc tiếp...');
    return false;
  }
  await dismissRandomNotice(page, log, deps);
  if (Math.random() < 0.6) await ambientMouseMove(page, moveMouseVisibly);
  await clickVisibly(page, cell);
  log('[browse] Bấm "Show posts" xem bài mới...');
  await page.waitForTimeout(randomBetween(800, 1800)); // chờ X chèn bài mới vào timeline

  const ups = randomInt(...CONFIG.showNewPostsScrollUpTicksRange);
  for (let i = 0; i < ups; i++) {
    if (Math.random() < 0.4) await ambientMouseMove(page, moveMouseVisibly);
    await momentumScroll(page, -randomBetween(250, 600));
    await page.waitForTimeout(randomBetween(500, 1400));
  }
  await page.waitForTimeout(humanBetween(...CONFIG.showNewPostsReadPauseMsRange) * moodDwellScale(mood)); // "đợi 1 lúc" đọc bài mới
  for (let i = 0, downs = randomInt(1, 2); i < downs; i++) {
    await momentumScroll(page, randomBetween(300, 700));
    await page.waitForTimeout(randomBetween(600, 1500));
  }
  log(`[browse] Đã lướt lên ${ups} cú xem bài mới, giờ lướt xuống đọc tiếp.`);
  return true;
}

// Nút xanh nổi trên đầu feed ("... posted" / "See new posts") khi có bài mới (14/12/2026): có lúc bấm -> X đưa lên đầu feed -> đọc bài mới -> lướt tiếp.
// Nút này hiện gần như suốt phiên nên phần lớn là kệ, tối đa 2 lần / phiên. Trả về true nếu đã bấm.
async function maybeClickNewPostsPill(page, log, moveMouseVisibly, clickVisibly, mood, deps, state) {
  if (state.pillClicks >= 2 || Date.now() < state.pillIgnoredUntil) return false;
  const pill = page.locator('[data-testid="primaryColumn"] button').filter({ has: page.locator('[data-testid="pillLabel"]') }).first();
  if (!(await pill.isVisible().catch(() => false))) return false;
  // Đang lướt xuống thì X giấu nút ra sau thanh tab (vẫn "visible" trên DOM) -- mắt không thấy thì không bấm, lướt lên nút trồi ra mới xét
  const onTop = await pill.evaluate((el) => { const r = el.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && el.contains(t); }, undefined, { timeout: 1000 }).catch(() => false);
  if (!onTop) return false;
  state.pillIgnoredUntil = Date.now() + randomBetween(...CONFIG.newPostsPillIgnoreMsRange);
  if (Math.random() >= PROFILE.newPostsPillClickChance) return false;
  await dismissRandomNotice(page, log, deps);
  if (!(await tryClick(page, pill, clickVisibly, log, 'nút bài mới'))) return false;
  state.pillClicks++;
  log('[browse] Bấm nút xanh có bài mới, lên đầu feed đọc...');
  await page.waitForTimeout(randomBetween(700, 1600));
  for (const t0 = Date.now(); Date.now() - t0 < 5000 && await page.evaluate(() => window.scrollY).catch(() => 0) > 150;) await page.waitForTimeout(250); // chờ trang trượt lên đầu
  await waitLoaded(page, log, mood, 'bài mới', { home: true });
  if (Math.random() < 0.5) await ambientMouseMove(page, moveMouseVisibly);
  await page.waitForTimeout(humanBetween(...CONFIG.showNewPostsReadPauseMsRange) * moodDwellScale(mood));
  return true;
}

// Lên lịch chuyến đi cho VỪA thời lượng phiên (14/12/2026): xếp lần lượt theo thời gian thật từng loại, chuyến nào không vừa thì bỏ, rồi chia
// khoảng trống còn dư ngẫu nhiên vào giữa -- phần dư cuối phiên lớn hơn chút vì các nhịp đọc hay kéo dài quá dự tính.
// Trả về { names, offsets } (offsets = bao lâu sau lúc này thì tới lượt).
function planExcursions(names, msAvailable, firstEarly = false) {
  const kept = [];
  const cost = (name) => CONFIG.excursionCostMs[name] || 15000;
  let used = 3000; // lướt feed vài giây trước đã
  for (const name of names) {
    const need = cost(name) + (kept.length ? CONFIG.excursionPlanGapMs : 0);
    if (used + need > msAvailable) continue;
    kept.push(name); used += need;
  }
  const slack = Math.max(0, msAvailable - used);
  const parts = kept.map(() => randomBetween(0.3, 1)).concat(randomBetween(0.9, 1.6));
  const sum = parts.reduce((a, b) => a + b, 0);
  let at = 3000;
  const offsets = kept.map((name, i) => {
    const wait = slack * parts[i] / sum;
    at += i === 0 && firstEarly ? Math.min(5000, wait) : wait;
    const start = at;
    at += cost(name) + CONFIG.excursionPlanGapMs;
    return start;
  });
  return { names: kept, offsets };
}

// Quỹ like cho CẢ phiên, tuỳ tâm trạng.
function rollLikesBudget(mood) {
  if (mood.name === 'skimmer') return randomInt(0, 1);
  if (mood.name === 'reader') return randomInt(1, 3);
  return randomInt(1, 2);
}

// -------------------------------------------------------------------
// Hàm chính. Tổng thời lượng phiên random 20s-60s MỖI LẦN GỌI. Roll 1
// "tâm trạng phiên" duy nhất, chọn ngẫu nhiên 1 tập con các "chuyến đi"
// (phân phối lệch cho SỐ LƯỢNG, trọng số cho LOẠI, thứ tự xáo ngẫu
// nhiên riêng), rải chúng vào các mốc thời gian ngẫu nhiên trong suốt
// phiên, xen giữa hành vi nền (đọc + cuộn / ghé Following) diễn ra liên
// tục. Có watchdog tự hồi phục nếu lỗi liên tiếp quá nhiều lần.
// -------------------------------------------------------------------
// options.tasks: mảng HÀM BẤT KỲ dạng async (page) => {...} (follow/post/reply/retweet... -- file này không cần biết hàm làm gì).
//   Mỗi hàm được CHÈN VÀO GIỮA phiên lướt ở 1 thời điểm ngẫu nhiên, thứ tự xáo ngẫu nhiên. Hàm nào chạy THÀNH CÔNG thì bị XOÁ khỏi
//   chính mảng truyền vào -- sau khi gọi xong, mảng chỉ còn các hàm bị LỖI hoặc CHƯA chạy (VD phiên dừng sớm), nơi gọi tự chạy lại.
//   Thời gian chạy hàm KHÔNG trừ vào thời lượng lướt -- deadline tự lùi lại đúng bằng thời gian hàm chiếm.
// options.deadlineAt: mốc hết giờ của cả script (ms, 0 = không giới hạn) -- sắp hết giờ thì task làm ngay khi tới lượt, vẫn đọc đủ khoảng nghỉ giữa các việc (xem CONFIG.taskTimeEstimateMs).
async function browseHomeVaried(page, log, deps = {}, options = {}) {
  const saved = homeMemory.loadMemory(page.__profileId, CONFIG.memoryDir);
  try {
    return await runBrowseSession(page, log, deps, options, saved);
  } finally { // phiên dừng giữa chừng vẫn nhớ những gì đã làm; ghi file lỗi thì thôi, không làm hỏng lượt chạy
    try {
      if (page.__browse?.memory) saved.read = [...page.__browse.memory.read];
      homeMemory.saveMemory(page.__profileId, saved, CONFIG.memoryDir);
    } catch (err) { log(`[browse] Không ghi được trí nhớ lướt Home (${err.message}) -- bỏ qua.`); }
  }
}

async function runBrowseSession(page, log, deps, options, saved) {
  deps = { ambientMouseMove, ...deps }; // [UPDATE U4] nơi gọi chỉ truyền helpers (như ví dụ Usage) thì vẫn có ambientMouseMove cho dismissRandomNotice
  const { moveMouseVisibly, clickVisibly, showVisibleCursor } = deps;
  const taskQueue = options.tasks || [];
  const tasks = shuffle(taskQueue);
  const taskName = (fn) => fn.name || 'task';
  const hardDeadline = options.deadlineAt || 0;
  const timeLeft = () => (hardDeadline ? hardDeadline - Date.now() : Infinity);
  if (!moveMouseVisibly || !clickVisibly) {
    throw new Error(
      'browseHomeVaried needs moveMouseVisibly and clickVisibly -- call it as ' +
      'browseHomeVaried(page, log, require("common/helpers"))'
    );
  }

  if (showVisibleCursor) await showVisibleCursor(page);

  const mood = rollSessionMood();

  const [minDuration, maxDuration] = CONFIG.sessionDurationMsRange;
  const durationMs = randomBetween(minDuration, maxDuration);
  let deadline = Date.now() + durationMs;
  // Thông số riêng của PHIÊN NÀY (rút mỗi lần chạy) cho các thói quen trong readAndScrollBeat:
  //   fatigue: về cuối phiên giảm khả năng dừng đọc 20-40%; endQuietMs: còn bấy nhiêu thì không mở thêm tab/bài mới;
  //   lookBackChance: tỉ lệ lướt nhanh xong kéo ngược lên đọc lại; alignChance: tỉ lệ chỉnh bài vào tầm mắt trước khi đọc.
  page.__browse = {
    start: Date.now(),
    end: () => deadline,
    fatigue: randomBetween(0.2, 0.4),
    endQuietMs: humanBetween(6000, 10000),
    lookBackChance: randomBetween(0.1, 0.2),
    alignChance: randomBetween(0.55, 0.85),
    log,
    click: clickVisibly,
    saved,
    memory: { read: new Set(saved.read), liked: new Set(), opened: new Set() }, // bài đã đọc kỹ ở các lần chạy trước: gặp lại chỉ liếc
    reserved: () => 0, // đặt lại khi đã lên lịch chuyến đi (bên dưới)
  };
  page.__readMomentum = 1;
  page.__glanceStreak = 0;
  page.__postBurst = false;
  log(`[browse] Phiên lướt Home lần này dài ${Math.round(durationMs / 1000)}s, tâm trạng: ${mood.name}.`);

  // Có thể được gọi khi đang ở trang khác (VD vừa check followers ở trang Profile) -- về Home trước khi bắt đầu lướt.
  const onHome = await isOnHome(page);
  if (!onHome) await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {});

  await waitLoaded(page, log, mood, 'feed', { home: true }); // lúc vào phiên feed có khi còn vòng xoay -- có bài rồi mới bắt đầu lướt

  // Profile mới chưa có chủ đề quan tâm: nhìn feed thật của tài khoản mà đoán (X xếp feed theo cái tài khoản hay xem)
  if (!saved.interests.length) {
    homeMemory.learnInterests(saved, await page.locator('[data-testid="tweet"]:has(time) [data-testid="tweetText"]').allInnerTexts().catch(() => []));
    log(`[browse] Chủ đề quan tâm của profile này: ${saved.interests.join(', ')}.`);
  }

  // "Khựng lại" định thần vài giây ngay khi vừa vào Home -- người thật
  // không bấm cuộn ngay tích tắc khi trang vừa load xong.
  await ambientMouseMove(page, moveMouseVisibly);
  await page.waitForTimeout(humanBetween(...CONFIG.settleInPauseMsRange));

  // Chọn ngẫu nhiên 1 TẬP CON các chuyến đi (phân phối lệch cho số
  // lượng, trọng số cho loại nào được chọn) rồi xáo thứ tự ngẫu nhiên
  // RIÊNG -- đảm bảo 2 lần chạy không bao giờ giống nhau cả về "có làm
  // gì" lẫn "thứ tự làm".
  const allExcursions = Object.keys(CONFIG.excursionTypeWeights); // [UPDATE U3] lấy theo bể có trọng số, KHÔNG gồm settings (settings roll riêng bên dưới)
  // Số chuyến đi "mong muốn" theo phân phối lệch; có vừa thời lượng phiên hay không thì planExcursions bên dưới lo.
  const excursionCount = rollExcursionCount(allExcursions.length, PROFILE.excursionCountWeights);
  // Chỗ vừa ghé ở lần chạy trước thì ít muốn vào lại, lâu chưa ghé thì hơi muốn hơn
  const weights = Object.fromEntries(Object.entries(PROFILE.excursionTypeWeights).map(([k, w]) => [k, w * homeMemory.visitFactor(saved, k)]));
  let excursions = shuffle(pickWeightedExcursions(excursionCount, { ...PROFILE, excursionTypeWeights: weights }));
  // Có thông báo chưa đọc (chấm số trên tab Notifications) thì người thật hay bấm vào xem -- và thường xem SỚM trong phiên.
  // Tỉ lệ rút mỗi lần (không phải lần nào thấy chấm đỏ cũng bấm), chỉ khi phiên đủ thời gian cho ít nhất 1 chuyến.
  let notifFirst = false;
  if (durationMs > 20000 && await hasUnreadNotifications(page) && Math.random() < humanBetween(0.55, 0.9)) {
    const at = excursions.indexOf('notifications');
    if (at >= 0) excursions.splice(at, 1);
    notifFirst = Math.random() < 0.7;
    excursions.splice(notifFirst ? 0 : randomInt(0, excursions.length), 0, 'notifications');
    log(`[browse] Thấy có thông báo chưa đọc -- sẽ ghé Notifications${notifFirst ? ' sớm' : ''}.`);
  }
  // [UPDATE U3] Settings: roll RIÊNG 1 lần/phiên với xác suất rất thấp, chỉ khi phiên đủ dài, chèn vào vị trí ngẫu nhiên
  if (durationMs >= CONFIG.settingsMinSessionMs && Math.random() < PROFILE.settingsVisitChance) {
    excursions.splice(randomInt(0, excursions.length), 0, 'settings');
  }
  const plan = planExcursions(excursions, deadline - Date.now(), notifFirst);
  excursions = plan.names;
  log(`[browse] Chuyến đi phiên này (đã xáo thứ tự, ${excursions.length} việc): ${excursions.join(', ') || '(không có, chỉ đọc + cuộn)'}`);

  const earliestMs = 3000;
  const latestMs = Math.max(earliestMs + 1000, durationMs - 5000);
  const excursionTimes = plan.offsets.map((ms) => Date.now() + ms);

  // Mốc thời gian ngẫu nhiên cho từng task, rải trong cùng khoảng với các chuyến đi.
  const taskTimes = tasks.map(() => Date.now() + humanBetween(earliestMs, latestMs)).sort((a, b) => a - b);
  if (tasks.length) log(`[browse] Việc chèn vào giữa phiên (${tasks.length}): ${tasks.map(taskName).join(' → ')}`);

  let likesLeft = rollLikesBudget(mood);
  let excursionIndex = 0;
  let taskIndex = 0;
  page.__browse.reserved = () => excursions.slice(excursionIndex).reduce((sum, name) => sum + (CONFIG.excursionCostMs[name] || 15000) * 0.8, 0);
  page.__browse.nextTripAt = () => excursionTimes[excursionIndex] ?? Infinity; // giờ định đi chuyến kế tiếp
  let lostCount = 0; // số lần liên tiếp thấy mình không ở Home
  let rushLogged = false;
  let nextSpecialAt = 0; // mốc sớm nhất được làm chuyến đi/task tiếp theo (xem CONFIG.specialGapMsRange)
  let lastAction = 'start';
  let consecutiveErrors = 0;
  const recoveryState = { count: 0, giveUp: false }; // theo dõi số lần thử goBack() thoát login xuyên suốt cả phiên
  const showPostsState = { ignoredUntil: 0, pillIgnoredUntil: Date.now() + randomBetween(5000, 15000), pillClicks: 0 }; // [UPDATE U1] nhớ lần "kệ" ô Show posts

  // Lùi deadline + mọi mốc chưa tới thêm đúng thời gian task vừa chiếm -- thời gian lướt thật không bị task "ăn" mất.
  const shiftSchedule = (ms) => {
    deadline += ms;
    for (let i = excursionIndex; i < excursionTimes.length; i++) excursionTimes[i] += ms;
    for (let i = taskIndex; i < taskTimes.length; i++) taskTimes[i] += ms;
  };

  while (Date.now() < deadline || taskIndex < tasks.length) { // hết giờ mà còn task chưa chạy thì vẫn lướt tiếp tới khi chạy hết
    if (timeLeft() < CONFIG.minTimeLeftToStartTaskMs) {
      log(`[browse] Sắp hết giờ script (còn ${Math.round(timeLeft() / 1000)}s) -- dừng phiên${taskIndex < tasks.length ? `, ${tasks.length - taskIndex} việc chưa chạy để lần sau` : ''}.`);
      return taskIndex >= tasks.length; // mọi việc đã xong thì vẫn tính là 1 lần lướt, chỉ còn việc dở mới báo chưa xong (14/12/2026)
    }
    const rush = timeLeft() < (tasks.length - taskIndex) * CONFIG.taskTimeEstimateMs + 30000;
    if (rush && taskIndex >= tasks.length) { log(`[browse] Còn ${Math.round(timeLeft() / 1000)}s trước khi hết giờ script -- kết thúc phiên lướt sớm.`); return true; }
    if (rush && !rushLogged) { rushLogged = true; log(`[browse] Còn ${Math.round(timeLeft() / 1000)}s trước khi hết giờ script -- ${tasks.length - taskIndex} việc còn lại làm ngay khi tới lượt (vẫn đọc ${CONFIG.specialGapMsRange.map((v) => v / 1000).join('-')}s giữa các việc), không mở chuyến đi mới.`); }
    const special = Date.now() >= nextSpecialAt; // khoảng đọc giữa 2 việc luôn giữ nguyên, kể cả khi sắp hết giờ
    const recovered = await recoverIfOnLoginPage(page, log, lastAction, moveMouseVisibly, clickVisibly, recoveryState, deps); // [UPDATE U4]
    
    await dismissRandomNotice(page, log, deps);

    if (recoveryState.giveUp) {
      log('[browse] Dừng phiên sớm -- không thể hồi phục an toàn về Home sau khi trôi khỏi login.');
      return false; // dừng sớm -- chưa lướt đủ thời lượng
    }
    if (recovered) { lastAction = 'recover'; consecutiveErrors = 0; continue; }
    await dismissCloseButtonIfPresent(page, log, clickVisibly, deps); // [UPDATE U4]

    // Mọi việc bên dưới đều tính là đang ở Home -- lỡ lạc sang trang khác (bấm nhầm, trang mở muộn) thì quay về trước đã (14/12/2026)
    if (!isHomeUrl(page)) {
      if (page.isClosed()) { log('[browse] Trang đã đóng -- dừng hẳn phiên lướt Home.'); return false; }
      if (++lostCount > 4) { log('[browse] Thử mãi không về được Home -- dừng phiên.'); return false; }
      log(`[browse] Đang lạc ở ${page.url().slice(0, 80)} -- quay về Home.`);
      await page.waitForTimeout(randomBetween(600, 1800)); // nhận ra mình đang ở trang khác
      await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {});
      continue;
    }
    lostCount = 0;

    // Watchdog: lỗi liên tiếp quá nhiều -- thử quay lại Home để hồi
    // phục thay vì cứ lặp lại lỗi vô hạn. Dùng chung backToHome() (chỉ
    // bấm tab Home, không còn goto() nào).
    if (consecutiveErrors >= CONFIG.maxConsecutiveErrors) {
      log(`[browse] Lỗi liên tiếp ${consecutiveErrors} lần -- watchdog tự đưa về Home để hồi phục.`);
      if (page.isClosed()) {
        log('[browse] Trang đã đóng -- dừng hẳn phiên lướt Home (watchdog).');
        return false; // dừng sớm -- chưa lướt đủ thời lượng
      }
      await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {}); // [UPDATE U4]
      consecutiveErrors = 0;
      continue;
    }

    // Tới lúc cho chuyến đi tiếp theo chưa?
    const nearEnd = browseState(page).nearEnd && taskIndex >= tasks.length; // sắp hết phiên: không mở thêm chuyến đi / tab mới
    // Chuyến đã lên lịch mà tới lượt muộn: còn được gần nửa thời gian thì vẫn đi (lố phiên vài giây như người xem nốt), ít hơn thì thôi
    const enough = excursionIndex < excursions.length && (taskIndex < tasks.length || deadline - Date.now() > (CONFIG.excursionCostMs[excursions[excursionIndex]] || 15000) * 0.45);
    if (special && !rush && enough && timeLeft() > 60000 && Date.now() >= excursionTimes[excursionIndex]) {
      const name = excursions[excursionIndex];
      excursionIndex++;
      lastAction = name;
      saved.visits[name] = Date.now();
      try {
        await EXCURSION_HANDLERS[name](page, log, moveMouseVisibly, clickVisibly, mood, deps, { deadline }); // [UPDATE U4] trước đây không truyền deps; [UPDATE U2] + hạn phiên cho Explore
        consecutiveErrors = 0;
      } catch (err) {
        // Kiểm tra NGAY TẠI ĐÂY (trong catch), không phải đoán trước --
        // lúc exception thực sự văng ra thì trang đã ở trạng thái CUỐI
        // CÙNG (đóng hay chưa), không còn race condition kiểu "vừa check
        // xong thì 1 chút sau mới đóng" như đặt check ở chỗ khác trước
        // khi lỗi xảy ra.
        if (page.isClosed()) {
          log(`[browse] Trang đã đóng (phát hiện khi xử lý lỗi chuyến đi "${name}") -- dừng hẳn phiên lướt Home.`);
          return false; // dừng sớm -- chưa lướt đủ thời lượng
        }
        consecutiveErrors++;
        log(`[browse] Chuyến đi "${name}" bị lỗi, bỏ qua: ${err.message}`);
        await page.waitForTimeout(500);
      }
      nextSpecialAt = Date.now() + humanBetween(...CONFIG.specialGapMsRange);
      continue;
    }

    // Tới lúc chèn task (follow/post/reply/retweet...) chưa? Lỗi của task KHÔNG tính vào watchdog -- log rồi lướt tiếp.
    if (special && taskIndex < tasks.length && (rush || Date.now() >= taskTimes[taskIndex])) {
      const task = tasks[taskIndex];
      taskIndex++;
      lastAction = `task:${taskName(task)}`;
      const t0 = Date.now();
      log(`[browse] Chèn việc "${taskName(task)}" vào giữa phiên lướt...`);
      let lastTaskOk = false;
      try {
        await task(page);
        lastTaskOk = true;
        log(`[browse] Việc "${taskName(task)}" xong, quay lại lướt Home.`);
      } catch (err) {
        if (page.isClosed()) {
          log(`[browse] Trang đã đóng (khi chạy việc "${taskName(task)}") -- dừng hẳn phiên lướt Home.`);
          return false; // dừng sớm -- hàm này + các hàm sau vẫn còn trong mảng tasks của nơi gọi
        }
        log(`[browse] Việc "${taskName(task)}" bị lỗi, để chạy lại sau phiên lướt: ${err.message}`);
      }
      if (lastTaskOk) taskQueue.splice(taskQueue.indexOf(task), 1); // chạy thành công -- xoá khỏi mảng của nơi gọi; lỗi thì giữ lại để nơi gọi chạy lại
      // Task làm ngay trên Home (VD retweet bài đang thấy trên feed) thì đứng nguyên đó lướt tiếp -- bấm tab Home lúc này sẽ đẩy feed về đầu.
      const stillOnHome = /^\/home\/?$/.test(new URL(page.url()).pathname);
      if (!stillOnHome) await backToHome(page, log, moveMouseVisibly, clickVisibly, deps).catch(() => {});
      shiftSchedule(Date.now() - t0);
      nextSpecialAt = Date.now() + humanBetween(...CONFIG.specialGapMsRange);
      deadline = Math.max(deadline, nextSpecialAt); // task cuối xong thì vẫn lướt thêm 1 đoạn, không thoát phiên ngay sau khi post/follow
      continue;
    }

    // [UPDATE U1] Ô "Show N posts" đang hiện trong màn hình -> xét bấm trước mọi hành vi nền khác
    try {
      if (await maybeClickShowNewPosts(page, log, moveMouseVisibly, clickVisibly, mood, deps, showPostsState)) {
        lastAction = 'showNewPosts';
        consecutiveErrors = 0;
        continue;
      }
      if (!nearEnd && await maybeClickNewPostsPill(page, log, moveMouseVisibly, clickVisibly, mood, deps, showPostsState)) {
        lastAction = 'newPostsPill';
        consecutiveErrors = 0;
        continue;
      }
    } catch (err) {
      if (page.isClosed()) {
        log('[browse] Trang đã đóng (phát hiện khi xử lý lỗi "Show posts") -- dừng hẳn phiên lướt Home.');
        return false;
      }
      consecutiveErrors++;
      log(`[browse] Bấm "Show posts" bị lỗi, bỏ qua: ${err.message}`);
      await page.waitForTimeout(500);
      continue;
    }

    // Thỉnh thoảng ghé "Following" thay vì 1 nhịp đọc + cuộn bình
    // thường.
    if (!nearEnd && hasTime(page, 12000) && Math.random() < PROFILE.followingTabVisitChance) {
      lastAction = 'followingTab';
      try {
        await visitFollowingTab(page, log, moveMouseVisibly, clickVisibly, deps); // [UPDATE U4]
        consecutiveErrors = 0;
      } catch (err) {
        if (page.isClosed()) {
          log('[browse] Trang đã đóng (phát hiện khi xử lý lỗi ghé Following) -- dừng hẳn phiên lướt Home.');
          return false; // dừng sớm -- chưa lướt đủ thời lượng
        }
        consecutiveErrors++;
        log(`[browse] Ghé Following bị lỗi, bỏ qua: ${err.message}`);
        await page.waitForTimeout(500);
      }
      continue;
    }

    // Hành vi nền: đọc + cuộn
    lastAction = 'readAndScroll';
    try {
      await dismissRandomNotice(page, log, deps);
      const liked = await readAndScrollBeat(page, log, moveMouseVisibly, clickVisibly, likesLeft > 0, mood, deps); // [UPDATE U4]
      if (liked) likesLeft--;
      consecutiveErrors = 0;
    } catch (err) {
      if (page.isClosed()) {
        log('[browse] Trang đã đóng (phát hiện khi xử lý lỗi đọc + cuộn) -- dừng hẳn phiên lướt Home.');
        return false; // dừng sớm -- chưa lướt đủ thời lượng
      }
      consecutiveErrors++;
      log(`[browse] Bỏ qua 1 đoạn đọc bị lỗi: ${err.message}`);
      await page.waitForTimeout(500);
    }

    await dismissRandomNotice(page, log, deps);
  }
  return true; // lướt đủ hết thời lượng phiên -- interactX dựa vào giá trị này để tính 1 lần lướt trong ngày
}

module.exports = { browseHomeVaried, ambientMouseMove, momentumScroll };

// Export riêng, CHỈ để verify-profile-diversity.js (hoặc test khác) dùng
// kiểm chứng độ đa dạng giữa các hồ sơ -- không ảnh hưởng gì tới cách
// dùng thật (require('./interactXHome').browseHomeVaried vẫn y hệt).
module.exports.__test = {
  createProfile,
  rollSessionMood,
  pickWeightedExcursions,
  rollExcursionCount,
  ambientPoint,
  CONFIG,
  MOOD_PRESETS,
  PROFILE,
  planExcursions,
  SETTINGS_SECTIONS, // [UPDATE U3]
};