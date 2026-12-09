interface TlvField {
  tag: string;
  value: string;
}

export function computeCrc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function parseTopLevelTlv(payload: string): TlvField[] | null {
  const fields: TlvField[] = [];
  let index = 0;

  while (index < payload.length) {
    if (index + 4 > payload.length) return null;
    const tag = payload.slice(index, index + 2);
    const lenStr = payload.slice(index + 2, index + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) return null;

    const len = Number.parseInt(lenStr, 10);
    const valueStart = index + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > payload.length) return null;

    fields.push({ tag, value: payload.slice(valueStart, valueEnd) });
    index = valueEnd;
  }

  return fields;
}

function serializeTlv(fields: TlvField[]): string {
  return fields
    .map((f) => `${f.tag}${String(f.value.length).padStart(2, "0")}${f.value}`)
    .join("");
}

export function verifyQrisCrc(payload: string): boolean {
  const trimmed = payload.trim();
  if (trimmed.length < 12 || !trimmed.startsWith("000201")) return false;
  const crcTagIndex = trimmed.lastIndexOf("6304");
  if (crcTagIndex === -1 || crcTagIndex + 8 !== trimmed.length) return false;

  const dataWithoutCrc = trimmed.slice(0, crcTagIndex + 4);
  const providedCrc = trimmed.slice(crcTagIndex + 4).toUpperCase();
  return computeCrc16CcittFalse(dataWithoutCrc) === providedCrc;
}

export function generateDynamicQris(
  staticPayload: string,
  amountIdr: number
): string | null {
  const trimmed = staticPayload.trim();
  const safeAmount = Math.round(amountIdr);
  if (!trimmed || !Number.isFinite(safeAmount) || safeAmount <= 0) {
    return null;
  }
  if (!verifyQrisCrc(trimmed)) {
    return null;
  }

  const parsed = parseTopLevelTlv(trimmed);
  if (!parsed) return null;

  const withoutCrcAndAmount = parsed.filter((f) => f.tag !== "63" && f.tag !== "54");
  const updated: TlvField[] = [];
  let hasPointOfInitiation = false;
  let insertedAmount = false;
  const amountField: TlvField = { tag: "54", value: String(safeAmount) };

  for (const field of withoutCrcAndAmount) {
    if (field.tag === "01") {
      hasPointOfInitiation = true;
      updated.push({ tag: "01", value: "12" });
      continue;
    }

    if (!insertedAmount && field.tag === "58") {
      updated.push(amountField);
      insertedAmount = true;
    }
    updated.push(field);
  }

  if (!hasPointOfInitiation) {
    updated.splice(1, 0, { tag: "01", value: "12" });
  }
  if (!insertedAmount) {
    updated.push(amountField);
  }

  const bodyWithCrcPrefix = `${serializeTlv(updated)}6304`;
  return `${bodyWithCrcPrefix}${computeCrc16CcittFalse(bodyWithCrcPrefix)}`;
}
