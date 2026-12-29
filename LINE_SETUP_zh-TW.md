# 讀經計畫 LINE 登入設定

這份說明適用於 GitHub Pages + **讀經計畫專屬 Supabase** 正式站。網站網址是 `https://weiyyu.github.io/daily-word-web/`。LINE Channel ID：`2013463303`。Channel secret 只能填入 Supabase Auth 的設定，不能放在 GitHub、前端 `.env` 或聊天訊息。

1. 先完成 [CLOUD_DEPLOY_zh-TW.md](CLOUD_DEPLOY_zh-TW.md) 中的新 Supabase 專案建立，取得新 Project URL 與 publishable key。不要使用禱告祭壇原有專案。
2. 新專案 Supabase Dashboard → Authentication → Sign In / Providers → New Provider。選 **Manual configuration (OAuth2)**，識別名稱填 `line-web`（完整識別碼為 `custom:line-web`），顯示名稱 `LINE`。Issuer URL 為 `https://access.line.me`，Authorization URL 為 `https://access.line.me/oauth2/v2.1/authorize`，Token URL 為 `https://api.line.me/oauth2/v2.1/token`，Userinfo URL 為 `https://api.line.me/oauth2/v2.1/userinfo`；JWKS URI 留空。Client ID 填 `2013463303`，Client Secret 只在控制台填入 LINE Channel secret。Scopes 使用 `openid, profile`；啟用 **Allow users without email**。不要選 OIDC Auto-discovery：LINE 網頁登入的 ID token 簽章與 Supabase 的 OIDC 驗證不相容。
3. 建立 Provider 畫面會顯示一條 **Callback URL**。複製畫面顯示的完整網址，到 LINE Developers Console → 這個 LINE Login Channel → LINE Login → Callback URL 填入，兩端必須完全一致。**不要**填網站首頁，也不要填舊版 `/api/line/callback`。
4. Supabase Dashboard → Authentication → URL Configuration：Site URL 設 `https://weiyyu.github.io/daily-word-web/`，Redirect URL 加入同一條完整網址。若需要本機驗收，可另加本機網址，但正式站不需要第二個站點。
5. 在 GitHub 專案 Variables 設 `DW_LINE_ENABLED=true`，並重新執行 Pages 部署。未完成前應維持 `false`，讓帳密登入先可用。
6. 以自己的 LINE 帳號實測：首次登入、同帳號再次登入進度仍在、頭像/名稱、登出、回跳網址。LINE Channel 在 Developing 時只有 Admin／Tester 可登入；要開放組員時需改為 Published，且不能改回 Developing。之前誤建的 `custom:line` OIDC 供應商不能用於網頁登入，驗收新供應商後應停用。

注意：正式網站只提供 LINE 登入；既有帳號資料沒有被清除，但不再提供帳密登入。LINE 不自動取得小組長身分；管理者另提供小組長授權碼。小組長可瀏覽全站已註冊使用者的名字與頭像並直接加入小組，加入後才可讀取進度，登入頁會明確告知。LINE Channel 在 Developing 時只有 Admin／Tester 可登入；要開放組員須改成 Published，且不能再改回 Developing。

官方設定參考：[Supabase Custom OAuth/OIDC](https://supabase.com/docs/guides/auth/custom-oauth-providers)、[LINE Login](https://developers.line.biz/en/docs/line-login/web/integrate-line-login/)。
