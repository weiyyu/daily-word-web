import { test, expect } from "@playwright/test";
test("welcome copy and LINE-only sign-in fit on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("http://127.0.0.1:5190/");
  await expect(page.getByRole("heading", { name: "人活著，不是單靠食物，更要靠耶和華口裡所出的一切話。" })).toBeVisible();
  await expect(page.getByText("只是你們要行道，不要單單聽道，自己欺哄自己。")).toBeVisible();
  await expect(page.getByRole("button", { name: "帳號登入 / 註冊" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "使用 LINE 繼續" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "qa/phone-welcome.png", fullPage: true });
});
test("phone reading, persistent checks, reader, calendar, groups", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5190/");
  await page.getByRole("button", { name: "體驗組員" }).click();
  await expect(
    page.getByRole("heading", { name: "以恩，今天一起讀。" }),
  ).toBeVisible();
  const check = page.getByRole("checkbox").first();
  if ((await check.getAttribute("aria-checked")) === "true")
    await check.click();
  await expect(check).toHaveAttribute("aria-checked", "false");
  await check.click();
  await expect(check).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(page.getByRole("checkbox").first()).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("button", { name: "進度", exact: true }).click();
  await page.getByRole("button", { name: "2027/01/01", exact: false }).click();
  await page.getByRole("button", { name: "開始閱讀", exact: true }).click();
  await expect(page.locator(".reader-version")).toHaveText("和合本");
  await expect(page.locator(".scripture-chapter").first()).toBeVisible();
  expect(await page.locator(".verse").count()).toBeGreaterThan(0);
  await expect(page.getByRole("combobox", { name: "經文版本" })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator(".reader-footer > button").nth(1)).toBeVisible();
  await expect(page.getByRole("button", { name: "上一段" })).toBeDisabled();
  await page.getByRole("button", { name: "下一段" }).click();
  await expect(page.getByRole("heading", { name: "創世記 4-7" })).toBeVisible();
  await expect(page.getByRole("button", { name: "上一段" })).toBeEnabled();
  await page.getByRole("button", { name: "上一段" }).click();
  await expect(page.getByRole("heading", { name: "創世記 1-3" })).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator(".verse-selectable").first().dispatchEvent("pointerdown", { pointerType: "touch" });
  await page.waitForTimeout(650);
  await expect.poll(() => page.evaluate(() => getSelection().toString().length)).toBeGreaterThan(3);
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("創世記 1");
  await page.screenshot({ path: "qa/phone-reader.png", fullPage: true });
  await page.getByRole("button", { name: "返回今日讀經" }).click();
  await page.getByRole("button", { name: "進度", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "我的讀經進度" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "2027/01/01", exact: false }).click();
  await expect(
    page.getByRole("heading", { name: "創世記 1-3", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "小組", exact: true }).click();
  await expect(page.getByRole("heading", { name: "恩典小組" })).toBeVisible();
  await page.getByRole("button", { name: "帳號與閱讀設定" }).click();
  await page.getByRole("button", { name: "登出", exact: true }).click();
  await page.getByRole("button", { name: "體驗小組長" }).click();
  await page.getByRole("button", { name: "小組", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "本週同行狀況" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "查看 以恩 的進度", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({
    path: "qa/phone-member-progress.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "關閉", exact: true }).click();
  await page.getByRole("button", { name: "今日", exact: true }).click();
  await page.screenshot({ path: "qa/phone-today.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("combined verse numbers stay together in the phone reader", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("http://127.0.0.1:5190/");
  await page.getByRole("button", { name: "體驗組員" }).click();
  await page.getByRole("button", { name: "進度", exact: true }).click();
  await page.getByRole("button", { name: "2027/01/19", exact: false }).click();
  await expect(page.getByRole("heading", { name: "創世記 22-24" })).toBeVisible();
  await page.getByRole("button", { name: "開始閱讀", exact: true }).click();
  const merged = page.locator(".verse").filter({ has: page.locator("sup", { hasText: "29-30" }) });
  await expect(merged).toHaveCount(1);
  await merged.scrollIntoViewIfNeeded();
  await expect(page.getByText("〔原檔無獨立文字〕")).toHaveCount(0);
  await page.screenshot({ path: "qa/phone-merged-verse.png" });
});
test("future reading can turn pages but cannot be checked", async ({ page }) => {
  await page.goto("http://127.0.0.1:5190/");
  await page.getByRole("button", { name: "體驗組員" }).click();
  await page.getByRole("button", { name: "進度", exact: true }).click();
  await page.getByRole("button", { name: "2027/01/08", exact: false }).click();
  await page.getByRole("button", { name: "開始閱讀", exact: true }).click();
  await expect(page.getByRole("button", { name: "尚未到這一天" })).toBeDisabled();
  await page.getByRole("button", { name: "下一段" }).click();
  await expect(page.getByRole("button", { name: "上一段" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "尚未到這一天" })).toBeDisabled();
});
test("small phone and desktop fit", async ({ page }) => {
  await page.goto("http://127.0.0.1:5190/");
  await page.getByRole("button", { name: "體驗組員" }).click();
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `qa/layout-${viewport.width}.png`,
      fullPage: true,
    });
  }
});
test("leader searches directory and directly adds a member", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5190/");
  await page.getByRole("button", { name: "體驗小組長" }).click();
  await page.getByRole("button", { name: "小組", exact: true }).click();
  await page.getByRole("button", { name: "建立小組", exact: true }).click();
  const name = "驗收小組-" + Date.now();
  await page.getByLabel("小組名稱", { exact: true }).fill(name);
  await page.getByRole("button", { name: "確認", exact: true }).click();
  const group = page
    .locator("section.group")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(group.locator(".invite")).not.toBeVisible();
  await group.locator("summary").click();
  await expect(group.locator(".invite")).toBeVisible();
  await group.getByRole("button", { name: "加入組員", exact: true }).click();
  await page.getByRole("searchbox", { name: "搜尋使用者名字" }).fill("柏翰");
  const row = page
    .getByRole("dialog")
    .locator(".member")
    .filter({ hasText: "柏翰" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "加入", exact: true }).click();
  await expect(
    row.getByRole("button", { name: "已加入", exact: true }),
  ).toBeDisabled();
  await page.screenshot({ path: "qa/phone-direct-add.png", fullPage: true });
  await page.getByRole("button", { name: "關閉", exact: true }).click();
  await expect(
    group.getByRole("button", { name: "查看 柏翰 的進度", exact: true }),
  ).toBeVisible();
  await group.getByRole("button", { name: "查看 柏翰 的進度", exact: true }).click();
  await expect(page.getByRole("region", { name: "組員讀經摘要" })).toContainText("已完成天數");
  await page.getByRole("dialog").getByRole("button", { name: "關閉" }).click();
  await group.getByRole("button", { name: `更改 ${name} 名稱` }).click();
  const renamed = name + "-更新";
  await page.getByRole("dialog").getByLabel("小組名稱").fill(renamed);
  await page.getByRole("button", { name: "儲存名稱" }).click();
  const updated = page.locator("section.group").filter({ has: page.getByRole("heading", { name: renamed, exact: true }) });
  await expect(updated).toBeVisible();
  await updated.getByRole("button", { name: `刪除 ${renamed}` }).click();
  await expect(page.getByRole("dialog")).toContainText("個人的讀經紀錄會保留");
  await page.getByRole("dialog").getByRole("button", { name: "取消" }).click();
  await expect(updated).toBeVisible();
  await updated.getByRole("button", { name: `刪除 ${renamed}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "刪除小組" }).click();
  await expect(updated).toHaveCount(0);
});
