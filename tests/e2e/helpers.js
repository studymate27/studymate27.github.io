// 화면 테스트 도우미: 로컬 Supabase에 테스트 계정을 만들고, 개발용 이메일 로그인으로 들어간다
import { execSync } from "node:child_process";
import { expect } from "@playwright/test";

const env = Object.fromEntries(
    execSync("npx supabase status -o env", { encoding: "utf8" })
        .split("\n")
        .map(line => line.match(/^(\w+)="?(.*?)"?$/))
        .filter(Boolean)
        .map(([, key, value]) => [key, value]),
);

export const PASSWORD = "password-1234";

/** 이메일 인증까지 끝난 계정을 만든다. full_name은 구글 계정 이름 역할 */
export async function makeUser(label, fullName) {
    const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.local`;
    const res = await fetch(`${env.API_URL}/auth/v1/admin/users`, {
        method: "POST",
        headers: {
            apikey: env.SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } }),
    });
    if (!res.ok) throw new Error(`계정 생성 실패: ${res.status} ${await res.text()}`);
    const user = await res.json();
    return { id: user.id, email, name: fullName };
}

/** 지금 화면이 로그인 화면일 때 개발용 이메일 로그인으로 들어간다 */
export async function loginOnScreen(page, user) {
    await page.locator(".dev-login summary").click();
    await page.locator(".dev-login input[name=email]").fill(user.email);
    await page.locator(".dev-login input[name=password]").fill(PASSWORD);
    await page.locator(".dev-login button[type=submit]").click();
}

export async function login(page, user) {
    await page.goto("/#/login");
    await loginOnScreen(page, user);
    await expect(page.getByRole("heading", { name: "내 그룹" })).toBeVisible();
}

/** 오늘이 월요일 기준 몇 번째 칸인지 (월=0 … 일=6) */
export const todayIndex = () => (new Date().getDay() + 6) % 7;

export const mark = (page, userId, kind, day = todayIndex()) =>
    page.locator(`[data-action=mark][data-user="${userId}"][data-day="${day}"][data-kind="${kind}"]`);

/** 휴대폰 폭과 PC 폭으로 한 장씩 캡처 */
export async function screens(page, name) {
    const size = page.viewportSize();
    await page.screenshot({ path: `test-results/screens/${name}-mobile.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: `test-results/screens/${name}-desktop.png`, fullPage: true });
    await page.setViewportSize(size);
}

/** 로컬 DB에 SQL을 직접 실행 (권한 규칙을 거치지 않는 테스트 준비용) */
export function sql(query) {
    return execSync(`docker exec -i supabase_db_studymate-groups psql -U postgres -d postgres -tA -v ON_ERROR_STOP=1`, {
        input: query,
        encoding: "utf8",
    }).trim();
}

/** 지난주 월요일 날짜 문자열 (YYYY-MM-DD) */
export function lastMondayKey() {
    const d = new Date();
    d.setDate(d.getDate() - todayIndex() - 7);
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
