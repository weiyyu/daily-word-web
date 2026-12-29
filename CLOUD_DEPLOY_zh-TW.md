# 讀經計畫雲端部署

目標只有一個網站：`https://weiyyu.github.io/daily-word-web/`。GitHub Pages 提供畫面與和合本逐書卷檔案，獨立的 Supabase 專案負責帳號、讀經勾選及小組。它不讀寫禱告祭壇資料庫。

目前已建立獨立專案 `qqxpycasicgxjybqwbjt`，並匯入 365 天出處、部署 `reading-auth`。小組長授權碼已隨機產生，Supabase 內只保存 Secret，本機加密副本可在原 Windows 帳號執行 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\show-leader-code.ps1` 查看；不要貼到聊天或 GitHub。

## 需要管理者提供的資料

1. 在 Supabase 建立**新的空白專案**，例如 `daily-word-web`。完成後到 Project Settings → API / Data API，取得 **Project URL**（`https://<新代碼>.supabase.co`）及 **publishable key** (`sb_publishable_...`)。這兩項可用於前端；**不要提供** `sb_secret_...` 或 service_role key。
2. 把新 Project URL 與 publishable key 提供給協助部署者。若畫面只顯示 Legacy `anon` key，也可用，但必須確認 JWT payload 的 `role` 是 `anon`。絕不可使用禱告祭壇的 Project URL。
3. 在新專案 SQL Editor 依序執行 `supabase/migrations/001_reading.sql`、`supabase/migrations/002_schedule.sql`。第二份應有 365 天；SQL 只含使用者提供 PDF 中的出處，沒有經文正文。
4. 在 Supabase Edge Functions 部署 `reading-auth`，設定 `ALLOWED_ORIGINS=https://weiyyu.github.io` 和一組高強度、只由管理者持有的 `LEADER_SETUP_CODE`。Edge Functions 可從專案環境取得 `SUPABASE_URL` 及 `SUPABASE_SERVICE_ROLE_KEY`；若採專用 `READING_SECRET_KEY`，只放 Edge Function Secret。不要放進 GitHub。函式會自行驗證使用者 JWT；帳密註冊端點已移除。
5. GitHub repo `weiyyu/daily-word-web` 的 Settings → Secrets and variables → Actions → **Variables**，新增 `DW_SUPABASE_URL`、`DW_SUPABASE_PUBLISHABLE_KEY`，先把 `DW_LINE_ENABLED` 設 `false`。這裡不可存放任何 secret/service-role key。Actions 部署會先核對新專案網址，再執行測試與 `npm run build:pages`。
6. Repo Settings → Pages → Source 選 **GitHub Actions**。推送 main 後，網址為 `https://weiyyu.github.io/daily-word-web/`。沒有新專案設定時，部署工作會失敗而不會公開一個誤接舊庫的網站。
7. 和合本經文由使用者提供的 CSV 產生在忽略目錄 `data/bible/cuv/`，不隨 GitHub Pages 發布；使用 Supabase 私人 `dw-bible-texts/cuv/`。執行 `005_private_bible.sql` 後只有已登入者可讀。更新來源後先執行 `npm run import:cuv -- <CSV路徑>` 與 `npm test`，確認合併節與註記稽核報告，再用 `npx supabase storage cp --experimental --remote=qqxpycasicgxjybqwbjt --recursive --yes data/bible/cuv ss:///dw-bible-texts/cuv` 上傳並核對雜湊。`npm run build:pages` 會阻擋任何誤放回 `public/bible/cuv/` 的檔案。舊 Git 提交與第三方快取不會因新版本移除檔案而自動消失。
8. 再按 [LINE_SETUP_zh-TW.md](LINE_SETUP_zh-TW.md) 設定 LINE。LINE Channel Secret 只填在 Supabase Auth Custom Provider，不要填在此 repo。

## 上線前驗收

- 用兩個不同帳號驗證：個人勾選讀經、重新登入仍保留、小組長直接加入後才能看成員進度、移除後立即失去讀取權限。
- 確認手機瀏覽、2027 年日曆日期與台北時區；經文合併節、前節註記與無正文的位置標示清楚。
- 正式站只允許 LINE 登入；LINE Channel 在 Developing 階段只能供 Admin／Tester 測試。正式開放前補上帳號刪除與資料匯出流程。
- 新 Supabase 專案的備份、還原演練與使用量監控要獨立建立；禱告祭壇的備份不包含讀經計畫。
