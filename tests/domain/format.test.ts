import { describe, expect, it } from "vitest";
import {
  formatDateShortId,
  formatDateTimeId,
  formatDayDateTimeId,
  formatJakartaYymmdd,
  getJakartaMonthStart,
  getJakartaRangeStartIso,
} from "@/lib/format";

describe("Asia/Jakarta date formatting and range helpers", () => {
  it("converts UTC evening to next-day WIB date and time", () => {
    // 2026-05-01 17:30 UTC is 2026-05-02 00:30 WIB (UTC+7)
    const utcTimestamp = "2026-05-01T17:30:00.000Z";
    expect(formatDateTimeId(utcTimestamp)).toBe("2 Mei 2026, 00.30");
    expect(formatDayDateTimeId(utcTimestamp)).toBe("Sabtu, 2 Mei 2026, 00.30");
    expect(formatDateShortId(utcTimestamp)).toBe("2 Mei 2026");
    expect(formatJakartaYymmdd(new Date(utcTimestamp))).toBe("260502");
  });

  it("computes Jakarta month start and TODAY range start at 00:00+07:00", () => {
    const now = new Date("2026-05-01T17:30:00.000Z"); // 2026-05-02 00:30 WIB
    expect(getJakartaMonthStart(now)).toBe("2026-05-01");
    expect(getJakartaRangeStartIso("TODAY", now)).toBe("2026-05-01T17:00:00.000Z");
    expect(getJakartaRangeStartIso("MONTH", now)).toBe("2026-04-30T17:00:00.000Z");
    expect(getJakartaRangeStartIso("ALL", now)).toBeNull();
  });
});
