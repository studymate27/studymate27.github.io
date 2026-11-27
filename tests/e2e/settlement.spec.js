// 주가 끝난 뒤의 정산 흐름: 방장이 지난주 벌금을 '입금' 처리하면 멤버에게 정산 완료로 보인다
import { expect, test } from "@playwright/test";
import { lastMondayKey, login, loginOnScreen, makeUser, mark, screens, sql } from "./helpers.js";

test.describe.configure({ mode: "serial" });

let A, B, pageA, pageB, groupId;

test.beforeAll(async ({ browser }) => {
    [A, B] = await Promise.all([makeUser("sa", "방장님"), makeUser("sb", "멤버님")]);
    pageA = await (await browser.newContext()).newPage();
    pageB = await (await browser.newContext()).newPage();
});

test.afterAll(async () => {
    await pageA?.context().close();
    await pageB?.context().close();
});

async function visit(page, url) {
    await page.goto(url);
    await page.reload();
}

const card = (page, name) => page.locator(".friend-card", { hasText: name });

test("준비: 그룹을 만들고 두 사람 모두 지난주부터 참여한 것으로 맞춘다", async () => {
    await login(pageA, A);
    await pageA.getByRole("button", { name: "그룹 만들기" }).click();
    await pageA.locator("input[name=name]").fill("정산 테스트");
    await pageA.getByRole("button", { name: "만들기", exact: true }).click();
    await expect(pageA.getByText("그룹을 만들었어요!")).toBeVisible();
    groupId = pageA.url().match(/#\/g\/([^/]+)\/manage/)[1];
    const code = (await pageA.locator(".invite-code strong").textContent()).trim();

    await pageB.goto(`/#/join/${code}`);
    await loginOnScreen(pageB, B);
    await pageB.getByRole("button", { name: "참여하기" }).click();
    await expect(pageB.getByText("그룹에 참여했어요!")).toBeVisible();

    sql(`update public.group_members set start_week = '${lastMondayKey()}' where group_id = '${groupId}';`);
});

test("방장: 지난주 벌금이 남은 멤버에게 '입금' 버튼, 누르면 정산 완료", async () => {
    await visit(pageA, `/#/g/${groupId}/week`);
    await pageA.getByRole("button", { name: "이전 주" }).click();
    await expect(card(pageA, "멤버님")).toBeVisible();

    // 지난주 월요일: 공부 시간 못 지킴 → 벌점 1
    await mark(pageA, B.id, "study", 0).click();
    await mark(pageA, B.id, "study", 0).click();
    await expect(mark(pageA, B.id, "study", 0)).toHaveText("X");
    await expect(card(pageA, "멤버님").locator(".fine-amount")).toHaveText("-₩500");

    const payB = card(pageA, "멤버님").getByRole("button", { name: "입금" });
    await expect(payB).toHaveClass(/is-overdue/);
    // 낼 벌금도 납부 기록도 없으면 회색 (납부한 사람의 초록과 구분)
    await expect(card(pageA, "방장님").getByRole("button", { name: "입금" })).toHaveClass(/is-open/);
    await screens(pageA, "20-settle-admin-before");

    await payB.click();
    await expect(payB).toHaveAttribute("aria-pressed", "true");
    await expect(card(pageA, "멤버님").locator(".fine-amount")).toHaveText("₩0");
    await expect(payB).toHaveClass(/is-paid/);
    await pageA.waitForTimeout(500);
    await pageA.reload(); // 새로고침하면 이번 주로 돌아온다
    await pageA.getByRole("button", { name: "이전 주" }).click();
    await expect(card(pageA, "멤버님").getByRole("button", { name: "입금" })).toHaveAttribute("aria-pressed", "true");
    await screens(pageA, "21-settle-admin-after");
});

test("멤버: 지난주는 정산 완료(초록), 벌금 없는 사람은 표시 없음", async () => {
    await visit(pageB, `/#/g/${groupId}/week`);
    await pageB.getByRole("button", { name: "이전 주" }).click();
    const status = card(pageB, "멤버님").locator(".fine-status");
    await expect(status).toHaveText("정산 완료");
    await expect(status).toHaveCSS("color", "rgb(59, 135, 123)"); // --success
    await expect(card(pageB, "방장님").locator(".fine-status")).toHaveText("");
    await screens(pageB, "22-settle-member");

    // 이번 주로 오면 정산한 벌점은 다시 나오지 않는다
    await pageB.getByRole("button", { name: "다음 주" }).click();
    await expect(card(pageB, "멤버님").locator(".fine-amount")).toHaveText("₩0");
});

test("정산 취소하면 멤버에게 '미입금'으로 보인다", async () => {
    await card(pageA, "멤버님").getByRole("button", { name: "입금" }).click();
    await expect(card(pageA, "멤버님").getByRole("button", { name: "입금" })).toHaveAttribute("aria-pressed", "false");
    await pageA.waitForTimeout(500);

    await visit(pageB, `/#/g/${groupId}/week`);
    await pageB.getByRole("button", { name: "이전 주" }).click();
    await expect(card(pageB, "멤버님").locator(".fine-status")).toHaveText("미입금");
    await expect(card(pageB, "멤버님").locator(".fine-amount")).toHaveText("-₩500");
    await screens(pageB, "23-settle-member-unpaid");
});
