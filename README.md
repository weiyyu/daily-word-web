# 日同行 / Daily Word

Independent phone-first reading-plan app. This project does not connect to or modify Android BibleMemory or prayer-care-web / Supabase.

## Cloud deployment

The intended public site is `https://weiyyu.github.io/daily-word-web/`, backed by a NEW independent Supabase project. It is the actual site, not a separate test site. The old prayer-care Supabase project is blocked in code. See [CLOUD_DEPLOY_zh-TW.md](CLOUD_DEPLOY_zh-TW.md) and [LINE_SETUP_zh-TW.md](LINE_SETUP_zh-TW.md). The GitHub Pages workflow refuses to publish without a new Project URL and publishable key. Never put a secret/service-role key in GitHub variables or `VITE_` settings.

The cloud backend uses the independent `qqxpycasicgxjybqwbjt` Supabase project. GitHub Pages publishes this repository after its Actions workflow passes. The Node/SQLite demo below remains for local interface testing only. The cloud LINE login uses Supabase's manual OAuth2 provider `custom:line-web`; the legacy local Node callback below is a separate implementation.

## Run

Node.js >=24 is required (built-in SQLite). `npm install`, then `npm run dev`.
Open http://127.0.0.1:5190. API runs on 127.0.0.1:5191.
Local demo uses a separate `data/demo.sqlite` with fictional users, a fictional group and a clearly labelled preview date of 2027-01-07. Member and leader experience buttons are disabled in production. Do not enter real passwords/private information in the demo.

Legacy self-hosted Node option only: `npm run build`, set environment variables from `.env.example`, then `node --env-file=.env server/index.mjs`. This is separate from GitHub Pages + Supabase. SQLite and its WAL/SHM are under `data/`; never put this directory in Git or the public folder.

## Implemented

- Validated 365-day 2027 schedule copied from the independently checked PDF transcription.
- Daily passage checks, cancellation, date selection/backfill, monthly calendar, weekly/year progress.
- Actual server-side SQLite persistence, unique account name + display name + password registration, password hashing and HTTP-only sessions. Same display name is allowed; username is unique.
- LINE authorization-code callback and server verification via the official LINE ID-token verification endpoint, state/nonce validation, expiring one-time login state. Never authenticate using a client-supplied name or LINE user ID.
- Group creation requires leader role. Role is granted via private admin setup code, not a self-selected role. Leaders can browse a paginated name/avatar directory and directly add registered users, granting progress visibility immediately. Invite-code self-application and leader approval remain an optional alternative. Only that group's leader sees active members' progress. Removal/exit revokes access without deleting personal progress; leaders can add the person again. Inform all users of this policy before registration/LINE login.
- CUV / NLT translation selector, font size and dark mode; missing content explicitly labelled, no invented Bible text.

## LINE setup (中文)

雲端版請看 [LINE_SETUP_zh-TW.md](LINE_SETUP_zh-TW.md)。舊 Node callback (`/api/line/callback`) 僅適用本機/自架版本，不能填入 GitHub Pages 的 LINE Channel 設定。

## 經文內容（稍後提供）

尚未匯入任何經文正文。確認版本授權後再提供檔案；不用先自行整理成程式格式。
目前預留 `content/cuv.json` 和 `content/nlt.json`（不在 public）。格式為「完整出處」對應節號與文字陣列，例如：

```json
{ "創世記 1-3": [ { "verse": "1:1", "text": "使用者提供且已獲授權的正文" } ] }
```

僅為資料結構範例，不是經文。可之後由章節化檔案產生，不必手工輸入 365 份。

## Verification / remaining release gates

`npm test` verifies date boundaries, auth, group consent/approval, cross-account access denial, role escalation denial, idempotent completion, member exit and session revocation.
`npm run build` builds the frontend; `npm run test:ui` tests responsive UI against the running local demo.

The V1 site is deployed on GitHub Pages. Cloud SQL/RLS and account-password sign-in were tested against the independent Supabase project; LINE login must be retested after the manual OAuth2 provider is enabled. Before inviting real users, add password recovery (username-only accounts have no real email), privacy/terms pages, backups with a restore drill, and account deletion/export. The older prayer-care backup does not cover this project. Node SQLite currently emits an experimental-feature notice.

Photo asset: https://images.unsplash.com/photo-1504052434569-70ad5836ab65 (downloaded copy at public/reading.jpg). Temporary app icon copied independently from prayer-care-web; no runtime reference to that project. No YouVersion logos, content or code are used. Design references reading-plan concepts, not an official affiliation.
