// 화면 자동 테스트: 로컬 Supabase(`npm run db:start`)가 떠 있어야 한다. `npm run test:e2e`
// CI에서는 돌리지 않는다 (로컬 DB 필요). 화면 캡처는 test-results/screens/ 에 남는다.
import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "tests/e2e",
    fullyParallel: false,
    workers: 1,
    timeout: 120_000,
    expect: { timeout: 10_000 },
    reporter: "list",
    use: {
        baseURL: "http://localhost:5173",
        channel: "chrome",
        locale: "ko-KR",
        timezoneId: "Asia/Seoul",
        viewport: { width: 390, height: 844 },
        trace: "retain-on-failure",
    },
    webServer: {
        command: "npm run dev -- --port 5173 --strictPort",
        url: "http://localhost:5173",
        reuseExistingServer: true,
    },
});
