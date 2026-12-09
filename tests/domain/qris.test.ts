import { describe, it, expect } from "vitest";
import {
  computeCrc16CcittFalse,
  verifyQrisCrc,
  generateDynamicQris,
} from "@/lib/domain/qris";

function buildValidStaticSample(): string {
  const body =
    "00020101021126300014ID.CO.QRIS.WWW0208123456785204549953033605802ID5912TALTA CRUMBS6007JAKARTA6304";
  return `${body}${computeCrc16CcittFalse(body)}`;
}

describe("EMVCo Static-to-Dynamic QRIS Generator", () => {
  it("computes standard CRC-16/CCITT-FALSE checksum", () => {
    // Standard test vector: "123456789" -> 0x29B1
    expect(computeCrc16CcittFalse("123456789")).toBe("29B1");
  });

  it("verifies valid QRIS payload CRC", () => {
    const sample = buildValidStaticSample();
    expect(verifyQrisCrc(sample)).toBe(true);
    expect(verifyQrisCrc(`${sample.slice(0, -1)}0`)).toBe(false);
  });

  it("converts static QRIS (01=11) to dynamic (01=12), injects tag 54 amount, and recalculates CRC", () => {
    const staticQris = buildValidStaticSample();
    const dynamicQris = generateDynamicQris(staticQris, 13000);

    expect(dynamicQris).not.toBeNull();
    expect(dynamicQris).toContain("010212");
    expect(dynamicQris).toContain("540513000");
    expect(verifyQrisCrc(dynamicQris!)).toBe(true);
  });

  it("returns null safely for invalid or empty payload", () => {
    expect(generateDynamicQris("", 10000)).toBeNull();
    expect(generateDynamicQris("not-a-qris", 10000)).toBeNull();
    expect(generateDynamicQris(buildValidStaticSample(), 0)).toBeNull();
  });
});
