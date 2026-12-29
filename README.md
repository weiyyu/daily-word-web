# 讀經計畫

Independent phone-first reading-plan app. This project does not connect to or modify Android BibleMemory or prayer-care-web / Supabase.

## Cloud deployment

The intended public site is `https://weiyyu.github.io/daily-word-web/`, backed by a NEW independent Supabase project. It is the actual site, not a separate test site. The old prayer-care Supabase project is blocked in code. See [CLOUD_DEPLOY_zh-TW.md](CLOUD_DEPLOY_zh-TW.md) and [LINE_SETUP_zh-TW.md](LINE_SETUP_zh-TW.md). The GitHub Pages workflow refuses to publish without a new Project URL and publishable key. Never put a secret/service-role key in GitHub variables or `VITE_` settings.

The cloud backend uses the independent `qqxpycasicgxjybqwbjt` Supabase project. GitHub Pages publishes this repository after its Actions workflow passes. The Node/SQLite demo below remains for local interface testing only. The cloud LINE login uses Supabase's manual OAuth2 provider `custom:line-web`; the legacy local Node callback below is a separate implementation.

## Run

Node.js >=24 is required (built-in SQLite). `npm install`, then `npm run dev`.
Open http://127.0.0.1:5190. API runs on 127.0.0.1:5191.
Local demo uses a separate `data/demo.sqlite` with fictional users, a fictional group and a clearly labelled preview date of 2027-01-07. Member and leader experience buttons are disabled in production. Production sign-in is LINE only; the demo does not accept real account credentials.

Legacy self-hosted Node option only: `npm run build`, set environment variables from `.env.example`, then `node --env-file=.env server/index.mjs`. This is separate from GitHub Pages + Supabase. SQLite and its WAL/SHM are under `data/`; never put this directory in Git or the public folder.

## Implemented

- Validated 365-day 2027 schedule copied from the independently checked PDF transcription.
- Daily passage checks, cancellation, date selection/backfill, monthly calendar, weekly/year progress.
- Actual server-side SQLite persistence and HTTP-only sessions in the local self-hosted option. Public cloud sign-in uses LINE only; password registration and login endpoints have been removed without deleting legacy records.
- LINE authorization-code callback and server verification via the official LINE ID-token verification endpoint, state/nonce validation, expiring one-time login state. Never authenticate using a client-supplied name or LINE user ID.
- Group creation requires leader role. Role is granted via private admin setup code, not a self-selected role. Leaders can browse a paginated name/avatar directory and directly add registered users, granting progress visibility immediately. Invite-code self-application and leader approval remain an optional alternative. Only that group's leader sees active members' progress. Removal/exit revokes access without deleting personal progress; leaders can add the person again. Inform all users of this policy before LINE login.
- User-provided CUV text, loaded by book as needed; font size and dark mode. Missing source verses are labelled, never invented or replaced with another translation.

## LINE setup (中文)

雲端版請看 [LINE_SETUP_zh-TW.md](LINE_SETUP_zh-TW.md)。舊 Node callback (`/api/line/callback`) 僅適用本機/自架版本，不能填入 GitHub Pages 的 LINE Channel 設定。

## 經文內容

只有和合本。使用者提供的 `合併.csv` 以 `npm run import:cuv -- "C:\Users\weiyu\Desktop\經文整理\合併.csv"` 轉為本機忽略目錄 `data/bible/cuv/` 的逐書卷檔案；原 CSV 和經文文字都不放入新的 Git 提交或 GitHub Pages。正式站在登入後從 Supabase 私人 `dw-bible-texts` 桶取得經文，匿名使用者無權下載。`manifest.json` 記錄來源 SHA-256、各書卷檔案 SHA-256、修正數量及節數。來源有 31,094 筆；其中一筆是歷代志上 22:19 的空白佔位，已連同 21:31 至 22:18 的節號錯位校正。實際輸出 31,093 筆，其中 72 節與前節合併、11 個節號屬前節古卷註記、1 節無正文；閱讀頁分別標示，不擅自補字。匯入器統一書卷顯示名稱「啓示錄」→「啟示錄」；針對目前這份來源的固定 SHA-256，移除 2,715 個匯出雜訊 `P`（涉及 2,421 節），並把 104 個被半形 `*` 遮蔽的「洗」字還原（涉及 89 節）。全形 `＊` 註腳記號不更動。其他來源若出現英文字母或半形 `*` 會停止匯入，要求先人工檢查。本機有經文資料時 `npm test` 會核對全部 66 卷和全年 365 天引用；CI 沒有私人經文，會跳過全文校驗，但仍測試讀取權限與範圍解析。舊版 Git 提交曾包含經文，遷移不會抹去已公開的歷史或第三方快取。

## Verification / remaining release gates

`npm test` verifies date boundaries, auth, group consent/approval, cross-account access denial, role escalation denial, idempotent completion, member exit and session revocation.
`npm run build` builds the frontend; `npm run test:ui` tests responsive UI against the running local demo.

The V1 site is deployed on GitHub Pages. Cloud SQL/RLS and LINE first/repeat login were tested against the independent Supabase project. Before inviting real users, publish the LINE Login channel, add privacy/terms pages, backups with a restore drill, and account deletion/export. The older prayer-care backup does not cover this project. Node SQLite currently emits an experimental-feature notice.

Photo asset: https://images.unsplash.com/photo-1504052434569-70ad5836ab65 (downloaded copy at public/reading.jpg). Temporary app icon copied independently from prayer-care-web; no runtime reference to that project. No YouVersion logos, content or code are used. Design references reading-plan concepts, not an official affiliation.
