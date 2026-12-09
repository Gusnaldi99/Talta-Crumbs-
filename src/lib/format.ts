export const STORE_TIMEZONE = "Asia/Jakarta";

const idrFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const jakartaPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: STORE_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const jakartaWeekdayFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: STORE_TIMEZONE,
  weekday: "long",
});

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function getJakartaParts(dateInput: string | Date): {
  year: number;
  month: number;
  day: number;
  hour: string;
  minute: string;
} | null {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return null;

  const parts = jakartaPartsFormatter.formatToParts(d);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const hourRaw = pick("hour");
  return {
    year: Number(pick("year")),
    month: Number(pick("month")),
    day: Number(pick("day")),
    hour: hourRaw === "24" ? "00" : hourRaw.padStart(2, "0"),
    minute: pick("minute").padStart(2, "0"),
  };
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const prefix = safe < 0 ? "-Rp " : "Rp ";
  return `${prefix}${idrFormatter.format(Math.abs(safe))}`;
}

export function formatNumberId(value: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatDateTimeId(dateInput: string | Date): string {
  const p = getJakartaParts(dateInput);
  if (!p) return "-";
  return `${p.day} ${MONTHS_SHORT_ID[p.month - 1]} ${p.year}, ${p.hour}.${p.minute}`;
}

export function formatDayDateTimeId(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const p = getJakartaParts(d);
  if (!p) return "-";
  const weekday = jakartaWeekdayFormatter.format(d);
  return `${weekday}, ${p.day} ${MONTHS_SHORT_ID[p.month - 1]} ${p.year}, ${p.hour}.${p.minute}`;
}

export function formatDateShortId(dateInput: string | Date): string {
  const p = getJakartaParts(dateInput);
  if (!p) return "-";
  return `${p.day} ${MONTHS_SHORT_ID[p.month - 1]} ${p.year}`;
}

export function formatJakartaYymmdd(dateInput: Date = new Date()): string {
  const p = getJakartaParts(dateInput);
  if (!p) return "000000";
  return `${String(p.year).slice(-2)}${String(p.month).padStart(2, "0")}${String(p.day).padStart(2, "0")}`;
}

export function getJakartaMonthStart(dateInput: Date = new Date()): string {
  const p = getJakartaParts(dateInput);
  if (!p) return "1970-01-01";
  return `${p.year}-${String(p.month).padStart(2, "0")}-01`;
}

export function getJakartaRangeStartIso(
  range: "TODAY" | "WEEK" | "MONTH" | "ALL",
  now: Date = new Date()
): string | null {
  if (range === "ALL") return null;
  const p = getJakartaParts(now);
  if (!p) return null;

  const pad = (n: number) => String(n).padStart(2, "0");
  if (range === "MONTH") {
    return new Date(`${p.year}-${pad(p.month)}-01T00:00:00+07:00`).toISOString();
  }

  const startToday = new Date(`${p.year}-${pad(p.month)}-${pad(p.day)}T00:00:00+07:00`);
  if (range === "TODAY") {
    return startToday.toISOString();
  }

  return new Date(startToday.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString();
}
