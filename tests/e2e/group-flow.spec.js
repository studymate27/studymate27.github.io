// 4~6단계 확인 항목을 실제 브라우저에서 돌려 본다. A = 그룹 만든 사람, B = 초대받은 친구
import { expect, test } from "@playwright/test";
import { login, loginOnScreen, makeUser, mark, screens, todayIndex } from "./helpers.js";

test.describe.configure({ mode: "serial" });

let A, B, pageA, pageB, groupId, inviteCode;

test.beforeAll(async ({ browser }) => {
    [A, B] = await Promise.all([makeUser("a", "에이"), makeUser("b", "비이")]);
    pageA = await (await browser.newContext()).newPage();
    pageB = await (await browser.newContext()).newPage();
});

test.afterAll(async () => {
    await pageA?.context().close();
    await pageB?.context().close();
});

const groupUrl = tab => `/#/g/${groupId}/${tab}`;

// 이미 같은 주소면 goto가 화면을 다시 그리지 않으므로 새로고침까지 해서 서버 상태를 본다
async function visit(page, url) {
    await page.goto(url);
    await page.reload();
}

test("처음 로그인하면 빈 그룹 목록", async () => {
    await pageA.goto("/");
    await expect(pageA.getByRole("button", { name: "구글 계정으로 계속하기" })).toBeVisible();
    await screens(pageA, "01-login");
    await loginOnScreen(pageA, A);
    await expect(pageA.getByText("아직 들어간 그룹이 없어요.")).toBeVisible();
    await screens(pageA, "02-groups-empty");
});

test("A가 그룹을 만들면 관리 탭에서 초대 링크를 받는다", async () => {
    await pageA.getByRole("button", { name: "그룹 만들기" }).click();
    await pageA.locator("input[name=name]").fill("E2E 스터디");
    await expect(pageA.locator("input[name=nickname]")).toHaveValue("에이");
    await pageA.getByRole("button", { name: "만들기", exact: true }).click();

    await expect(pageA.getByText("그룹을 만들었어요!")).toBeVisible();
    groupId = pageA.url().match(/#\/g\/([^/]+)\/manage/)[1];
    inviteCode = (await pageA.locator(".invite-code strong").textContent()).trim();
    expect(inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    await expect(pageA.locator("[data-invite-link]")).toHaveText(`http://localhost:5173/#/join/${inviteCode}`);
    await screens(pageA, "03-manage-admin");
});

test("로그아웃 상태의 B가 초대 링크를 열면 로그인 후 가입 화면으로 돌아온다", async () => {
    await pageB.goto(`/#/join/${inviteCode}`);
    await expect(pageB.getByRole("button", { name: "구글 계정으로 계속하기" })).toBeVisible();
    await loginOnScreen(pageB, B);

    await expect(pageB.getByText("E2E 스터디")).toBeVisible();
    await expect(pageB.getByText("지금 멤버 1명")).toBeVisible();
    await expect(pageB.locator("input[name=nickname]")).toHaveValue("비이");
    await screens(pageB, "04-join");
    await pageB.getByRole("button", { name: "참여하기" }).click();

    await expect(pageB.getByText("E2E 스터디 그룹에 참여했어요!")).toBeVisible();
    await expect(pageB).toHaveURL(new RegExp(`#/g/${groupId}`));
    await expect(pageB.locator(".friend-card")).toHaveCount(2);
});

test("이미 가입한 그룹의 초대 링크를 다시 열면 그룹 화면으로 간다", async () => {
    await pageB.goto(`/#/join/${inviteCode}`);
    await expect(pageB.getByText("이미 참여한 그룹이에요.")).toBeVisible();
    await expect(pageB).toHaveURL(new RegExp(`#/g/${groupId}`));
});

test("자율 모드: B는 본인 카드만 조작할 수 있다", async () => {
    await visit(pageB, groupUrl("week"));
    await expect(mark(pageB, B.id, "study")).toBeEnabled();
    await expect(mark(pageB, A.id, "study")).toBeDisabled();
    const cardA = pageB.locator(".friend-card", { hasText: "에이" });
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    await expect(cardA.getByRole("button", { name: "Day Off" })).toHaveCount(0);
    await expect(cardB.getByRole("button", { name: "Day Off" })).toBeVisible();

    // 빈칸 → ○ → X : 공부 시간 못 지킴 = 벌점 1
    await mark(pageB, B.id, "study").click();
    await expect(mark(pageB, B.id, "study")).toHaveText("○");
    await mark(pageB, B.id, "study").click();
    await expect(mark(pageB, B.id, "study")).toHaveText("X");
    await mark(pageB, B.id, "start").click();
    await expect(mark(pageB, B.id, "start")).toHaveText("○");
    await pageB.waitForTimeout(500); // 저장 요청이 끝나도록

    await pageB.reload();
    await expect(mark(pageB, B.id, "study")).toHaveText("X");
    await expect(mark(pageB, B.id, "start")).toHaveText("○");
    await expect(cardB.locator(".fine-amount")).toHaveText("-₩500");
    await screens(pageB, "05-week-member-self");

    // A 화면에도 반영
    await visit(pageA, groupUrl("week"));
    await expect(mark(pageA, B.id, "study")).toHaveText("X");
    await expect(mark(pageA, B.id, "study")).toBeEnabled();
    await screens(pageA, "06-week-admin");
});

test("요일별 시작 시간과 Day Off를 저장한다", async () => {
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    await cardB.getByRole("button", { name: "시작 시간 설정" }).click();
    const dialog = pageB.getByRole("dialog", { name: "요일별 시작 시간" });
    await dialog.locator("[data-target='0']").fill("930");
    await dialog.locator("[data-target='0']").blur();
    await expect(dialog.locator("[data-target='0']")).toHaveValue("09:30");
    await screens(pageB, "07-modal-targets");
    await dialog.locator("[data-ok]").click();
    await expect(cardB.locator(".target-values span").first()).toHaveText("09:30");

    // 오늘이 아닌 요일 하나를 Day Off로
    const offDay = (todayIndex() + 1) % 7;
    await cardB.getByRole("button", { name: "Day Off" }).click();
    const offDialog = pageB.getByRole("dialog", { name: "Day Off 요일 선택" });
    await offDialog.locator(`[data-day='${offDay}']`).click();
    await offDialog.locator("[data-ok]").click();
    await expect(mark(pageB, B.id, "study", offDay)).toHaveText("OFF");
    await pageB.waitForTimeout(500);

    await pageB.reload();
    await expect(cardB.locator(".target-values span").first()).toHaveText("09:30");
    await expect(mark(pageB, B.id, "study", offDay)).toHaveText("OFF");
});

test("방장 관리 모드: B는 조회만, A는 B 기록을 고칠 수 있다", async () => {
    await visit(pageA, groupUrl("manage"));
    await pageA.locator("input[name=edit_mode][value=admin_only]").check();
    await pageA.getByRole("button", { name: "설정 저장" }).click();
    await expect(pageA.getByText("설정을 저장했어요.")).toBeVisible();

    await visit(pageB, groupUrl("week"));
    await expect(pageB.getByText("방장만 기록")).toBeVisible();
    await expect(mark(pageB, B.id, "study")).toBeDisabled();
    await expect(pageB.getByRole("button", { name: "Day Off" })).toHaveCount(0);
    await screens(pageB, "08-week-member-readonly");

    await visit(pageA, groupUrl("week"));
    await mark(pageA, B.id, "bonus").click();
    await expect(mark(pageA, B.id, "bonus")).toHaveText("○");
    await pageA.waitForTimeout(500);
    await pageB.reload();
    await expect(mark(pageB, B.id, "bonus")).toHaveText("○");
});

test("상점을 끄면 상점 줄이 사라지고 점수에서 빠진다", async () => {
    const cardB = pageB.locator(".friend-card", { hasText: "비이" });
    // 상점 켜짐: 벌점 1 − 상점 1 = 0
    await expect(cardB.locator(".fine-amount")).toHaveText("₩0");

    await visit(pageA, groupUrl("manage"));
    await pageA.locator("input[name=bonus_enabled]").uncheck();
    await pageA.getByRole("button", { name: "설정 저장" }).click();
    await expect(pageA.getByText("설정을 저장했어요.")).toBeVisible();

    await pageB.reload();
    await expect(pageB.getByText("상점 없음")).toBeVisible();
    await expect(pageB.locator("[data-kind=bonus]")).toHaveCount(0);
    await expect(cardB.locator(".fine-amount")).toHaveText("-₩500");
});

test("월간 탭: 멤버별 벌점·벌금", async () => {
    await visit(pageB, groupUrl("month"));
    const rowB = pageB.locator(".month-table tbody tr", { hasText: "비이" });
    await expect(rowB).toBeVisible();
    await expect(pageB.locator(".month-table thead")).not.toContainText("상점");
    await expect(rowB.locator("td").first()).toHaveText("1");
    await expect(rowB).toContainText("500");
    await screens(pageB, "09-month");
});

test("디데이는 3개까지", async () => {
    await visit(pageA, groupUrl("manage"));
    const year = new Date().getFullYear() + 1;
    for (const [label, date] of [["수능", `${year}-11-12`], ["모의고사", `${year}-06-04`], ["기말", `${year}-07-01`]]) {
        await pageA.locator("[data-form=dday] input[name=label]").fill(label);
        await pageA.locator("[data-form=dday] input[name=date]").fill(date);
        await pageA.getByRole("button", { name: "디데이 추가" }).click();
        await expect(pageA.getByText("디데이를 추가했어요.").last()).toBeVisible();
        await expect(pageA.locator(".manage-section", { hasText: label }).first()).toBeVisible();
    }
    await expect(pageA.getByText("디데이 (3/3)")).toBeVisible();
    await expect(pageA.locator("[data-form=dday]")).toHaveCount(0);
    await expect(pageA.locator(".dday-list li")).toHaveCount(3);
    await screens(pageA, "10-manage-ddays");
});

test("방장 2명이면 둘 다 설정을 바꿀 수 있다", async () => {
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "방장 지정" }).click();
    await expect(pageA.getByText("비이 님을 방장으로 지정했어요.")).toBeVisible();

    await visit(pageB, groupUrl("manage"));
    await expect(pageB.locator("[data-form=settings]")).toBeVisible();
    await pageB.locator("input[name=fine_unit]").fill("1000");
    await pageB.getByRole("button", { name: "설정 저장" }).click();
    await expect(pageB.getByText("설정을 저장했어요.")).toBeVisible();

    await visit(pageA, groupUrl("week"));
    await expect(pageA.getByText("₩1,000/점")).toBeVisible();
});

test("방장을 넘기면 이전 방장은 멤버 권한만 가진다", async () => {
    await visit(pageA, groupUrl("manage"));
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "방장 해제" }).click();
    await expect(pageA.getByText("비이 님의 방장을 해제했어요.")).toBeVisible();
    await pageA.locator(".member-item", { hasText: "비이" }).getByRole("button", { name: "방장 넘기기" }).click();
    await pageA.getByRole("dialog", { name: "방장 넘기기" }).locator("[data-ok]").click();
    await expect(pageA.getByText("비이 님에게 방장을 넘겼어요.")).toBeVisible();

    // A는 이제 규칙을 읽기만 하고, 방장 관리 모드라 기록도 못 고친다
    await expect(pageA.locator("[data-form=settings]")).toHaveCount(0);
    await expect(pageA.getByText("규칙은 방장이 바꿀 수 있어요.")).toBeVisible();
    await screens(pageA, "11-manage-member");
    await visit(pageA, groupUrl("week"));
    await expect(mark(pageA, A.id, "study")).toBeDisabled();
    await expect(mark(pageA, B.id, "study")).toBeDisabled();
});

test("한 계정이 그룹 2개에 들어가 목록에서 오간다", async () => {
    await visit(pageB, "/#/groups");
    await pageB.getByRole("button", { name: "그룹 만들기" }).click();
    await pageB.locator("input[name=name]").fill("두 번째 그룹");
    await pageB.getByRole("button", { name: "만들기", exact: true }).click();
    await expect(pageB.getByText("그룹을 만들었어요!")).toBeVisible();

    await pageB.getByRole("link", { name: "내 그룹 목록으로" }).click();
    await expect(pageB.locator(".group-card")).toHaveCount(2);
    await screens(pageB, "12-groups-two");
    await pageB.locator(".group-card", { hasText: "E2E 스터디" }).click();
    await expect(pageB.locator(".group-title")).toHaveText("E2E 스터디");
    await pageB.getByRole("link", { name: "내 그룹 목록으로" }).click();
    await pageB.locator(".group-card", { hasText: "두 번째 그룹" }).click();
    await expect(pageB.locator(".group-title")).toHaveText("두 번째 그룹");
});

test("내보낸 멤버는 그룹을 더 이상 볼 수 없다", async () => {
    await visit(pageB, groupUrl("manage"));
    await pageB.locator(".member-item", { hasText: "에이" }).getByRole("button", { name: "내보내기" }).click();
    await pageB.getByRole("dialog", { name: "멤버 내보내기" }).locator("[data-ok]").click();
    await expect(pageB.getByText("에이 님을 내보냈어요.")).toBeVisible();

    await visit(pageA, "/#/groups");
    await expect(pageA.getByText("아직 들어간 그룹이 없어요.")).toBeVisible();
    await visit(pageA, groupUrl("week"));
    await expect(pageA.getByText("그룹을 볼 수 없어요")).toBeVisible();
});

test("내 계정 화면", async () => {
    await visit(pageB, "/#/account");
    await expect(pageB.getByText(B.email)).toBeVisible();
    await screens(pageB, "13-account");
});
