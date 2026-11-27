// 시간 입력값을 "HH:MM"으로 정리한다 (9 → 09:00, 930 → 09:30, 0930 → 09:30)

export function normalizeTimeText(value) {
    const raw = String(value || "").trim();
    const colonMatch = raw.match(/^(\d{1,2})(?::(\d{0,2}))?$/);
    if (colonMatch) {
        const hour = Math.min(23, Number(colonMatch[1] || 0));
        const minute = Math.min(59, Number((colonMatch[2] || "0").padEnd(2, "0")));
        return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }

    const compact = raw.replace(/[^\d]/g, "");
    if (compact.length === 1 || compact.length === 2) {
        const hour = Math.min(23, Number(compact));
        return `${String(hour).padStart(2, "0")}:00`;
    }
    if (compact.length === 3) {
        // 930 → 09:30 (앞 1자리 = 시, 뒤 2자리 = 분)
        const hour = Math.min(23, Number(compact.slice(0, 1)));
        const minute = Math.min(59, Number(compact.slice(1, 3)));
        return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }
    if (compact.length === 4) {
        const hour = Math.min(23, Number(compact.slice(0, 2)));
        const minute = Math.min(59, Number(compact.slice(2, 4)));
        return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }

    return "08:40";
}

export function formatTimeTyping(value) {
    const digits = String(value || "").replace(/[^\d]/g, "").slice(0, 4);
    if (digits.length <= 1) return digits;
    // 9 → 93 처럼 시가 될 수 없는 두 자리(24 이상)면 첫 자리만 시로 본다 (93 → 09:3)
    const hourLength = Number(digits.slice(0, 2)) > 23 ? 1 : 2;
    const hour = Number(digits.slice(0, hourLength));
    if (digits.length === hourLength) return String(hour).padStart(2, "0");
    const minuteDigits = digits.slice(hourLength, hourLength + 2);
    const minute = Math.min(59, Number(minuteDigits.padEnd(2, "0")));
    const minuteText = minuteDigits.length === 1
        ? Number(minuteDigits) > 5 ? "59" : minuteDigits
        : String(minute).padStart(2, "0");
    return `${String(hour).padStart(2, "0")}:${minuteText}`;
}
