# lingo-call

好友專屬的一對一視訊聊天室，視訊下方提供即時文字聊天，並會將對方訊息自動翻譯成你設定的語言（**繁體中文 `zh-TW`** / **英文 `en`** / **越南文 `vi`**）。

- **重視隱私**：沒有陌生人搜尋，只有透過邀請連結／QR Code 互為好友才能聊天與視訊；視訊採用瀏覽器原生 WebRTC 點對點加密（DTLS-SRTP），不錄影、不錄音。
- **免費優先**：內建「Demo 模式」，不需帳號或金鑰即可在本機或 GitHub Pages 完整體驗；之後申請免費 Supabase 並填入環境變數，不用改程式就能切換成「正式模式」。
- **手機優先 PWA**：支援 iPhone Safari 與 Android Chrome，可「加入主畫面」像 App 一樣使用。

線上展示（GitHub Pages）：`https://nealhuang0107.github.io/lingo-call/`

---

## 功能亮點（MVP）

- **三語介面**：繁體中文（`zh-TW`）、英文（`en`）、越南文（`vi`），預設依瀏覽器語言並可在設定切換。
- **好友邀請制**：8 碼防混淆好友代碼、邀請連結（`…/#/add/<代碼>`）、前端產生 QR Code、一鍵複製與系統分享（Web Share API）。支援接受／拒絕邀請、刪除好友、封鎖與解除封鎖。
- **自動翻譯文字聊天**：依讀者語言自動翻譯、結果快取（同一訊息同一語言只翻一次）、小字可展開原文、顯示上線狀態與「對方正在輸入」、訊息保存期限可選 1 / 7 / 30 天（預設 7 天）。
- **一對一視訊通話**：來電提醒（鈴聲可關）、30 秒未接留下系統訊息、靜音／關鏡頭／切換前後鏡頭／掛斷、斷線自動 ICE restart 重連一次（失敗會提示可能需要 TURN 中繼伺服器）。
- **隱私控制**：設定頁可「刪除我的所有訊息」與「刪除帳號」，內建三語白話隱私說明頁。

---

## 快速開始：Demo 模式（不用任何帳號與金鑰）

### 環境需求

- Node.js 20 或 22 以上（含 npm）

### 本機啟動步驟

```bash
# 1. 安裝套件
npm install

# 2. 啟動開發伺服器（未設定 VITE_SUPABASE_URL 時會自動啟用 Demo 模式）
npm run dev
```

啟動後瀏覽器打開終端機顯示的網址（預設為 `http://localhost:5173/`），畫面上方會顯示「Demo 模式」小標籤。

### 如何在同一台電腦測試兩個人互加好友、聊天與視訊？

Demo 模式使用同一個瀏覽器的 `localStorage` 與 `BroadcastChannel` 同步資料與 WebRTC 信令，並支援用 `?as=<名稱>` 參數切換身份槽位：

1. **分頁 A**：打開 `http://localhost:5173/?as=alice`
   - 選擇語言（例如「繁體中文」），輸入暱稱 `Alice` 登入。
   - 切到「邀請」頁，複製「我的邀請連結」（格式類似 `http://localhost:5173/#/add/XXXXXXXX`）。
2. **分頁 B**（與分頁 A 在**同一個瀏覽器視窗**開新分頁，不要用無痕，否則無法共用 localStorage）：
   - 先打開 `http://localhost:5173/?as=bob`（或在貼邀請連結時在 `#` 前加上 `?as=bob`，例如 `http://localhost:5173/?as=bob#/add/XXXXXXXX`）。
   - 選擇語言（例如「Tiếng Việt」），輸入暱稱 `Bob` 登入，並貼上邀請連結送出好友邀請。
3. 回到 **分頁 A** 的「好友」頁按「接受」，雙方即可出現在好友清單中，開始互傳翻譯訊息與進行視訊通話！

> 在線上的 GitHub Pages（`https://nealhuang0107.github.io/lingo-call/`）也可以用相同方式開兩個分頁 `?as=alice` 與 `?as=bob` 測試。

---

## 開發與測試指令

```bash
# TypeScript 型別檢查
npm run typecheck

# 執行單元測試（Vitest）
npm test

# 建置正式版（輸出到 dist/，base path 為 /lingo-call/）
npm run build

# 首次執行 E2E 前，安裝 Playwright Chromium（只需執行一次）
npx playwright install chromium

# 執行端對端測試（Playwright，含假攝影機視訊與 390x844 手機版面驗證）
npm run e2e
```

---

## 切到正式模式（Supabase 完整步驟，給非工程師也能照著做）

當你準備好讓自己和不同手機／電腦上的朋友真正跨網路使用時，請依照以下步驟申請免費的 Supabase 帳號並設定變數（**不需要修改任何程式碼**）。

### 步驟 1：建立 Supabase 專案

1. 前往 [https://supabase.com](https://supabase.com) 註冊免費帳號，點選 **New Project** 建立一個專案。
2. 記下資料庫密碼（Database Password），選擇離你們最近的區域（例如 Singapore 或 Tokyo）。
3. 等待專案建立完成後，到左側選單 **Project Settings → API**，記下兩個值：
   - **Project URL**（對應 `VITE_SUPABASE_URL`）
   - **anon public key**（對應 `VITE_SUPABASE_ANON_KEY`）

> `anon key` 是設計給前端使用的公開金鑰，真正保護資料的是步驟 3 的 Row Level Security（RLS）規則。但**絕對不要**把 `service_role` key 放到前端或 repo！

### 步驟 2：開啟登入方式（Email Magic Link 與 Google）

1. 在 Supabase 左側選單進入 **Authentication → URL Configuration**：
   - **Site URL** 填入：`https://nealhuang0107.github.io/lingo-call/`
   - **Redirect URLs** 加入：
     - `https://nealhuang0107.github.io/lingo-call/**`
     - `http://localhost:5173/**`（方便本機測試）
2. 進入 **Authentication → Providers**：
   - **Email**：預設已啟用，確認 **Enable Email provider** 開啟即可使用 Magic Link 登入。
   - **Google**（選用）：到 Google Cloud Console 建立 OAuth 2.0 Client ID，將 Supabase 顯示的 Callback URL 貼到 Google，再把 Client ID / Secret 貼回 Supabase 開啟。

### 步驟 3：建立資料表與 RLS 權限規則（跑 Migration）

你可以使用**網頁介面（最簡單）**或 CLI 任選一種方式：

- **方法 A：直接在 Supabase 網頁執行（不用裝 CLI）**
  1. 在 Supabase 左側選單打開 **SQL Editor** → 點 **New query**。
  2. 複製本專案 [`supabase/migrations/20261217000000_init.sql`](supabase/migrations/20261217000000_init.sql) 的全部內容貼上。
  3. 點選 **Run**，看到 Success 即完成建表、RLS 保護、Realtime 與過期清除函式。

- **方法 B：使用 Supabase CLI**
  ```bash
  npx supabase login
  npx supabase link --project-ref <你的專案ID>
  npx supabase db push
  ```

### 步驟 4：部署翻譯 Edge Function 並設定翻譯金鑰（Secrets）

翻譯金鑰**只會存在 Supabase 伺服器端**，絕不寫在前端或 GitHub repo。

1. 安裝並登入 Supabase CLI（如步驟 3 方法 B）：
   ```bash
   npx supabase login
   npx supabase link --project-ref <你的專案ID>
   ```
2. 部署 `translate` 函式：
   ```bash
   npx supabase functions deploy translate
   ```
3. 選擇一個翻譯服務並設定 Secret（若暫時不設，App 仍可運作，會顯示原文並標註「未翻譯」）：
   - **選項 A：Google Cloud Translation v2**
     ```bash
     npx supabase secrets set TRANSLATE_PROVIDER=google GOOGLE_TRANSLATE_API_KEY=<你的Google金鑰>
     ```
   - **選項 B：Anthropic Claude（使用 `claude-haiku-5-5`）**
     ```bash
     npx supabase secrets set TRANSLATE_PROVIDER=claude ANTHROPIC_API_KEY=<你的Anthropic金鑰>
     ```

### 步驟 5：（可選）設定自動清除過期訊息排程

前端查詢時已經會依使用者設定的保存期限（1 / 7 / 30 天）過濾舊訊息。若也想讓資料庫定期實體刪除超過 7 天（或 30 天）的舊訊息，可在 Supabase **SQL Editor** 啟用 `pg_cron` 並執行：

```sql
select cron.schedule(
  'cleanup-expired-lingo-call-messages',
  '0 3 * * *',
  $$ select public.cleanup_expired_messages(7); $$
);
```

### 步驟 6：設定環境變數切換到正式模式

#### 本機測試正式模式

複製 `.env.example` 為 `.env`（`.env` 已列入 `.gitignore`，不會被上傳）：

```bash
cp .env.example .env
```

編輯 `.env` 填入你的 Supabase URL 與 anon key，重新執行 `npm run dev` 就會自動切換為正式模式（上方不再顯示「Demo 模式」標籤）。

#### GitHub Pages 正式部署

1. 打開 GitHub Repo → **Settings → Secrets and variables → Actions → Variables** 分頁（注意是 **Variables**，因為這些值會打包進前端公開靜態檔）。
2. 設定以下 Repository Variables：
   - `VITE_SUPABASE_URL`：你的 Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY`：你的 Supabase anon public key（publishable key）
   - `ENABLE_SUPABASE`：預設請維持 `false`（維持部署為 Demo 模式），**等你完成步驟 3（跑完 SQL migration）與步驟 4（部署 translate Edge Function）之後，再將 `ENABLE_SUPABASE` 改為 `true`**！
   - （可選，若行動網路下視訊無法直連時再加）`VITE_TURN_URL`、`VITE_TURN_USER`、`VITE_TURN_CRED`
3. 確認 `ENABLE_SUPABASE` 已設為 `true` 後，到 GitHub Repo 的 **Actions** 分頁，點選 **CI & Deploy to GitHub Pages → Run workflow**（或 push 新 commit 到 `main`），部署完成後 `https://nealhuang0107.github.io/lingo-call/` 就會自動切換為正式模式！
   > 若 `ENABLE_SUPABASE` 不是 `true`（例如 `false` 或未設定），GitHub Actions 會刻意不帶入 Supabase 變數，讓線上網站安全地維持在 Demo 模式運作。

---

## 專案結構

```text
├── .github/workflows/ci-deploy.yml    # GitHub Actions 測試與 GitHub Pages 部署
├── public/                            # PWA manifest、Service Worker、圖示
├── src/
│   ├── backend/
│   │   ├── interfaces.ts              # Backend 與 Translator 共同介面
│   │   ├── translationCache.ts        # 翻譯快取（每則訊息每語言只翻一次）
│   │   ├── demo/                      # Demo 模式（localStorage + BroadcastChannel + MockTranslator）
│   │   └── supabase/                  # 正式模式（Supabase Auth / Postgres / Realtime / Edge Function）
│   ├── webrtc/CallManager.ts          # 瀏覽器原生 WebRTC 一對一視訊管理（含 1 次 ICE restart）
│   ├── i18n/                          # zh-TW / en / vi 三語字典
│   ├── components/                    # 共用元件（視訊畫面、來電彈窗、版面殼等）
│   └── pages/                         # 登入、好友、邀請、加好友、聊天室、設定、隱私說明
├── supabase/
│   ├── migrations/                    # Postgres 建表、RLS policies、過期清除函式
│   └── functions/translate/index.ts   # 伺服器端翻譯 Edge Function（不記錄原文）
├── tests/                             # Vitest 單元測試
└── e2e/                               # Playwright 端對端測試（雙 BrowserContext + 手機版面）
```
