import { describe, expect, it } from "vitest";
import { MAX_BYTES, REQUIRED, brokerName, checkPlan, docPath, sniffMime } from "./verification-rules";

describe("seller verification rules", () => {
  it("asks each kind of seller for its own documents", () => {
    expect(REQUIRED.owner).toEqual(["gov_id", "ownership"]);
    expect(REQUIRED.broker).toEqual(["prc_id"]);
    expect(REQUIRED.agent).toEqual(["prc_id"]);
    expect(REQUIRED.developer).toEqual(["license_to_sell", "registration"]);
  });

  it("accepts exactly the documents needed, as images or PDFs under 10 MB", () => {
    const ok = [
      { kind: "gov_id", mime: "image/jpeg", size: 1000 },
      { kind: "ownership", mime: "application/pdf", size: 2000 },
    ];
    expect(checkPlan("owner", ok)).toBeNull();
    expect(checkPlan("owner", ok.slice(0, 1))).toMatch(/every document/);
    expect(checkPlan("owner", [ok[0]!, ok[0]!])).toMatch(/every document/);
    expect(checkPlan("broker", [{ kind: "gov_id", mime: "image/png", size: 10 }])).toMatch(/every document/);
    expect(checkPlan("broker", [{ kind: "prc_id", mime: "image/gif", size: 10 }])).toMatch(/photo .* or a PDF/);
    expect(checkPlan("broker", [{ kind: "prc_id", mime: "image/png", size: MAX_BYTES + 1 }])).toMatch(/10 MB/);
    expect(checkPlan("broker", [{ kind: "prc_id", mime: "image/png", size: 0 }])).toMatch(/empty/);
    expect(checkPlan("broker", [{ kind: "prc_id", mime: "image/png", size: "5" }])).toMatch(/empty/);
  });

  it("files each document under its business and request", () => {
    expect(docPath("b1", "r1", "prc_id", "image/webp")).toBe("b1/r1/prc_id.webp");
    expect(docPath("b1", "r1", "ownership", "application/pdf")).toBe("b1/r1/ownership.pdf");
  });

  it("knows a file by its first bytes, not its name", () => {
    const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
    expect(sniffMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffMime(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe("image/webp");
    expect(sniffMime(new TextEncoder().encode("%PDF-1.7\n"))).toBe("application/pdf");
    expect(sniffMime(new TextEncoder().encode("<html>"))).toBeNull();
    expect(sniffMime(new Uint8Array())).toBeNull();
  });

  it("takes a broker's name, tidied", () => {
    expect(brokerName("  Maria   Cruz Realty ")).toBe("Maria Cruz Realty");
    expect(brokerName("M")).toBeNull();
    expect(brokerName("x".repeat(121))).toBeNull();
    expect(brokerName(42)).toBeNull();
  });
});
