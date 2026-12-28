# 日同行 LINE 登入設定

這份說明適用於 GitHub Pages + **日同行專屬 Supabase** 正式站。網站網址預計是 `https://weiyyu.github.io/daily-word-web/`，不是額外的測試站。LINE Channel ID 已建立：`2013463303`。Channel secret 只能填入 Supabase Auth 的設定，不能放在 GitHub、前端 `.env` 或聊天訊息。

1. 先完成 [CLOUD_DEPLOY_zh-TW.md](CLOUD_DEPLOY_zh-TW.md) 中的新 Supabase 專案建立，取得新 Project URL 與 publishable key。不要使用禱告祭壇原有專案。
2. 新專案 Supabase Dashboard → Authentication → Providers → Add provider / Custom OAuth Provider。選 **OIDC Auto-discovery**，識別名稱填 `custom:line`，顯示名稱 `LINE`，Client ID 填 `2013463303`，Client Secret 在控制台直接填入 LINE Channel secret，Issuer URL 填 `https://access.line.me`。Scopes 使用 `openid profile`；啟用 **email optional**，因為這個 Channel 不要求 email。保留預設 PKCE 和 nonce 驗證。
3. 建立 Provider 畫面會顯示一條 **Callback URL**。複製畫面顯示的完整網址，到 LINE Developers Console → 這個 LINE Login Channel → LINE Login → Callback URL 填入，兩端必須完全一致。**不要**填網站首頁，也不要填舊版 `/api/line/callback`。
4. Supabase Dashboard → Authentication → URL Configuration：Site URL 設 `https://weiyyu.github.io/daily-word-web/`，Redirect URL 加入同一條完整網址。若需要本機驗收，可另加本機網址，但正式站不需要第二個站點。
5. 在 GitHub 專案 Variables 設 `DW_LINE_ENABLED=true`，並重新執行 Pages 部署。未完成前應維持 `false`，讓帳密登入先可用。
6. 以自己的 LINE 帳號實測：首次登入、同帳號再次登入進度仍在、頭像/名稱、登出、回跳網址。LINE Channel 若仍在 Developing，可能只有指定測試者可登入；要開放組員時再依 LINE 控制台規則發布。

注意：帳號密碼註冊與 LINE 登入是兩種獨立身份。現階段**沒有自動合併帳號**，同一人混用可能看到兩份進度，請先選主要方式。LINE 不自動取得小組長身分；管理者另提供小組長授權碼。小組長可瀏覽全站已註冊使用者的名字與頭像並直接加入小組，加入後才可讀取進度，註冊頁會明確告知。

官方設定參考：[Supabase Custom OAuth/OIDC](https://supabase.com/docs/guides/auth/custom-oauth-providers)、[LINE Login](https://developers.line.biz/en/docs/line-login/web/integrate-line-login/)。
