import { describe, expect, it } from "vitest";
import { checkEmail, checkPhone } from "@/lib/contact-validation";

const ok = (raw: string) => {
  const r = checkPhone(raw);
  if (!r.ok) throw new Error(`${raw}: ${r.error}`);
  return r.value;
};
const bad = (raw: string) => {
  const r = checkPhone(raw);
  return r.ok ? null : r.error;
};

describe("checkPhone", () => {
  it("normalises mobiles with any prefix", () => {
    for (const raw of ["9825055555", "98250 55555", "98250-55555", "+91 98250 55555", "+91-9825055555", "+919825055555", "919825055555", "09825055555", "098250 55555", " 0 98250 55555 "])
      expect(ok(raw), raw).toBe("+91 98250 55555");
    expect(ok("6352012345")).toBe("+91 63520 12345");
  });
  it("normalises landlines with STD code", () => {
    expect(ok("079-26543210")).toBe("079 26543210");
    expect(ok("079 2654 3210")).toBe("079 26543210");
    expect(ok("(079) 26543210")).toBe("079 26543210");
    expect(ok("0 79 2654 3210")).toBe("079 26543210");
    expect(ok("+91 79 2654 3210")).toBe("079 26543210");
    expect(ok("0261 2345678")).toBe("0261 2345678");
    expect(ok("0261-234-5678")).toBe("0261 2345678");
    expect(ok("02612345678")).toBe("02612345678");
    expect(ok("2612345678")).toBe("02612345678");
    expect(ok("02762 234567")).toBe("02762 234567");
  });
  it("allows blank", () => {
    expect(checkPhone("")).toEqual({ ok: true, value: null });
    expect(checkPhone("  ")).toEqual({ ok: true, value: null });
    expect(checkPhone(null)).toEqual({ ok: true, value: null });
  });
  it("rejects bad numbers with a clear reason", () => {
    expect(bad("26543210")).toMatch(/STD code/);
    expect(bad("12345")).toMatch(/too short/);
    expect(bad("98250555551")).toMatch(/too long/);
    expect(bad("+1 415 555 0100")).toMatch(/Indian/);
    expect(bad("+44 20 7946 0958")).toMatch(/Indian/);
    expect(bad("98250 5555x")).toMatch(/digits/);
    expect(bad("abc")).toMatch(/digits/);
    expect(bad("9825055555 / +919825011111")).toBeTruthy();
    expect(bad("0000000000")).toBeTruthy();
  });
});

describe("checkEmail", () => {
  it("trims and lower-cases", () => {
    expect(checkEmail("  Info@DPSSurat.IN ")).toEqual({ ok: true, value: "info@dpssurat.in" });
    expect(checkEmail("principal.name+crm@school.edu.in")).toEqual({ ok: true, value: "principal.name+crm@school.edu.in" });
    expect(checkEmail("")).toEqual({ ok: true, value: null });
  });
  it("rejects malformed addresses", () => {
    for (const raw of ["info", "info@", "@school.in", "info@school", "info@@school.in", "in fo@school.in", "info@school..in", "info.@school.in", "info@-school.in", "info@school.i"])
      expect(checkEmail(raw).ok, raw).toBe(false);
    const r = checkEmail("info.school.in");
    expect(!r.ok && r.error).toMatch(/@/);
  });
});
