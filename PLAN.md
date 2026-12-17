# lingo-call 開發計畫（MVP）

好友制的視訊聊天室：一對一視訊，視訊下方文字聊天，訊息自動翻譯成每個人自己的語言（中文繁體 zh-TW、英文 en、越南文 vi）。給擁有者和他的外國朋友私下使用，重視隱私。

> 這份檔案是規格。實作者要照它做，完成時逐條回報「驗收清單」的結果。偏離計畫要在回報中說明原因。

## 0. 原則

- 免費優先：不需要網域；目前**沒有任何服務帳號**，所以一定要有「Demo 模式」，不用帳號、不用金鑰就能在本機完整跑起來、能測試。
- 之後擁有者申請 Supabase 後，只要填環境變數就切到「正式模式」，不用改程式。
- 不把任何密鑰寫進程式或 commit。Repo 是 public（為了免費 GitHub Pages）。
- 介面語言跟著使用者設定（zh-TW / en / vi），預設依瀏覽器語言。
- 手機優先的版面（iPhone Safari、Android Chrome），電腦也要能用。

## 1. 技術選擇（不要換）

| 部分 | 選擇 |
|---|---|
| 前端 | Vite + React + TypeScript，PWA（manifest + service worker，可加到主畫面） |
| 樣式 | 純 CSS 或 CSS Modules（不要引入大型 UI 框架） |
| 視訊 | 瀏覽器原生 WebRTC，一對一點對點（P2P）；STUN 用公開的 `stun:stun.l.google.com:19302`；TURN 先留設定欄位（`VITE_TURN_URL/USER/CRED`），沒有就不用 |
| 帳號／好友／訊息／信令（正式模式） | Supabase：Auth（Email magic link 與 Google 登入）、Postgres、Realtime（訊息與 WebRTC 信令用 Realtime broadcast channel） |
| 翻譯（正式模式） | Supabase Edge Function `translate`，在伺服器端呼叫翻譯服務；provider 可設定 `google`（Google Cloud Translation v2）或 `claude`（Anthropic Messages API，模型 `claude-haiku-5-5`）；金鑰只放在 Supabase secrets |
| 部署 | GitHub Actions → GitHub Pages（`https://nealhuang0107.github.io/lingo-call/`），Vite `base` 要設對；SPA 路由用 hash router 避免 404 |
| 測試 | Vitest（單元）＋ Playwright（端對端，用 Chromium 的假攝影機 `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`） |

## 2. 兩種模式

在 `src/backend/` 定義介面 `Backend`（auth、profiles、friends、messages、signaling）與 `Translator`，各有兩個實作：

- **Demo 模式**（沒有 `VITE_SUPABASE_URL` 時自動啟用，畫面上方顯示「Demo 模式」小標籤）
  - 帳號：輸入暱稱即「登入」，存在 localStorage。
  - 資料：存在 localStorage；跨分頁同步與 WebRTC 信令用 `BroadcastChannel`。
  - 結果：同一台電腦開兩個瀏覽器分頁（或一般＋無痕分不了的話，用 `?as=<name>` 參數切換身份，每個身份用獨立的 storage 前綴）就能互加好友、視訊、聊天。
  - 翻譯：`MockTranslator`，內建一個小字典（常用問候語三語對照），查不到就回傳 `[→vi] 原文` 這種標示，讓流程可測。
- **正式模式**（有 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`）
  - 用 Supabase 實作同一介面；翻譯呼叫 Edge Function；Edge Function 沒設金鑰時回傳原文並標「未翻譯」。

## 3. 功能（MVP 範圍）

### 3.1 登入與個人資料
- 正式模式：Email magic link、Google 登入。Demo：輸入暱稱。
- 個人資料：顯示名稱、我的語言（zh-TW / en / vi）、頭像（先用名字首字母的色塊，不做上傳）。
- 每個人有唯一的好友代碼（8 碼，避免易混字元）。

### 3.2 好友
- 「邀請朋友」頁：顯示我的邀請連結 `…/#/add/<好友代碼>`、QR Code（前端產生）、複製與系統分享按鈕（Web Share API）。
- 對方打開連結 → 若未登入先登入 → 顯示「送出好友邀請給 X？」。
- 我會在「好友邀請」看到並可接受或拒絕。接受後雙方出現在好友清單。
- 可以刪除好友、封鎖（封鎖後對方不能邀請、不能打來、看不到我的上線狀態）。
- 只有互為好友才能聊天、視訊。沒有搜尋陌生人的功能。

### 3.3 聊天室（每對好友一個）
- 版面：上方視訊區（對方大畫面＋自己小畫面），下方訊息列表與輸入框；沒在視訊時，訊息區佔滿。
- 文字訊息：送出後即時出現在雙方畫面。
- 翻譯：每則訊息依「讀者」的語言顯示翻譯，下方小字可展開原文；自己的訊息顯示原文。翻譯結果快取（同一則訊息同一語言只翻一次）。
- 顯示上線狀態與「對方正在輸入」。
- 訊息保存期限：預設 7 天，設定頁可選 1 / 7 / 30 天（正式模式用排程或查詢時過濾＋清除；Demo 模式查詢時過濾）。

### 3.4 視訊
- 在聊天室按「視訊」發起，對方畫面跳出來電（鈴聲可關），可接聽或拒絕；30 秒未接視為未接，聊天室留一則系統訊息。
- 控制：靜音、關鏡頭、切換前後鏡頭（手機）、掛斷。
- 斷線自動嘗試重連一次（ICE restart），失敗顯示「連線失敗，可能需要中繼伺服器（TURN）」。
- 不錄影、不錄音。

### 3.5 隱私
- 視訊走 WebRTC，P2P 傳輸本身加密（DTLS-SRTP），畫面不經過我們的伺服器。
- Supabase 資料表全部啟用 Row Level Security：只有訊息雙方能讀寫該聊天室；只有本人能改自己的資料。
- 翻譯的 Edge Function 不記錄訊息內容（不 console.log 原文）。
- 設定頁有「刪除我的所有訊息」與「刪除帳號」。
- 隱私說明頁（三語），白話說明：什麼會存、存多久、翻譯會把文字送到哪裡。

## 4. 資料（正式模式）

`supabase/migrations/` 內放 SQL：
- `profiles(id uuid pk = auth.uid, display_name, lang, friend_code unique, created_at)`
- `friend_requests(id, from_id, to_id, status pending|accepted|declined, created_at)`
- `friendships(user_a, user_b, created_at)`（user_a < user_b）
- `blocks(blocker_id, blocked_id)`
- `messages(id, room_id, sender_id, body, lang, created_at)`；`room_id` 由兩人 id 排序後組成
- `message_translations(message_id, lang, text)`
- 每張表的 RLS policy，以及刪除過期訊息的函式。
- `supabase/functions/translate/index.ts`。

## 5. 專案結構與文件

- `README.md`（中文）：是什麼、Demo 模式怎麼跑、怎麼切到正式模式（申請 Supabase、跑 migration、部署 function、設 secrets、設 GitHub Actions 變數），一步一步、給非工程師看得懂。
- `.env.example` 列出所有環境變數。
- `npm run dev`、`npm test`、`npm run e2e`、`npm run build` 都要能用。

## 6. 驗收清單（完成時逐條回報 通過／未通過／原因）

1. `npm install && npm run build` 成功，沒有 TypeScript 錯誤。
2. `npm test` 全過，涵蓋：好友代碼產生、room_id 組法、訊息過期過濾、翻譯快取、Demo backend 的好友流程。
3. `npm run e2e`（Playwright，Demo 模式，兩個 browser context 代表兩個人）全過，至少涵蓋：
   a. A 取得邀請連結 → B 打開 → B 送邀請 → A 接受 → 雙方好友清單互相出現。
   b. A 傳中文訊息 → B（語言 vi）看到翻譯結果與可展開的原文。
   c. A 發起視訊 → B 接聽 → 雙方 `<video>` 都有在播放的遠端串流（檢查 `videoWidth > 0`）→ A 掛斷 → 雙方回到聊天畫面。
   d. B 封鎖 A 後，A 不能再傳訊息或撥打。
4. 手機寬度（390×844）版面不跑版：視訊與輸入框同時可見，輸入框不被鍵盤以外的元素蓋住。
5. GitHub Actions：push 到 main 會跑測試並部署到 GitHub Pages；部署後的網址打開是 Demo 模式且能用。
6. 正式模式的程式碼、migration、Edge Function 都寫好並有說明，即使現在沒有帳號無法實測；用型別檢查與單元測試（mock Supabase client）覆蓋。
7. Repo 中沒有任何密鑰；`.env` 在 `.gitignore`。
8. README 的「切到正式模式」步驟完整。

## 7. 不在 MVP 範圍（不要做）

群組視訊、語音即時字幕、推播通知、檔案或圖片傳送、原生 App、付費功能。

## 8. 工作方式

- 在新分支開發，分成幾個有意義的 commit。
- 完成後開 PR 到 main，PR 說明貼上驗收清單結果。
- 你負責這個 PR 直到可以合併：看 CI，失敗就修。
- 回報要誠實：沒做到或沒測到的要寫出來。
