/**
 * Email and Indian phone number checks shared by the browser forms, the server
 * actions and the CSV import, so every entry point accepts and stores the same thing.
 */

export type CheckResult = { ok: true; value: string | null } | { ok: false; error: string };

const EMAIL_RE = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

/** Trims and lower-cases; blank is allowed (returns null). */
export function checkEmail(raw: string | null | undefined): CheckResult {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v) return { ok: true, value: null };
  if (/\s/.test(v)) return { ok: false, error: "Email cannot contain spaces" };
  if (!v.includes("@")) return { ok: false, error: "Email must contain @, e.g. name@school.in" };
  if (v.length > 254 || !EMAIL_RE.test(v)) return { ok: false, error: "Enter a valid email, e.g. name@school.in" };
  return { ok: true, value: v };
}

/**
 * Accepts Indian numbers only:
 *  - mobiles: 10 digits starting 6–9, optionally prefixed with +91, 91 or 0 → saved as "+91 98765 43210"
 *  - landlines with STD code: 0 + STD code + number, 10 digits after the 0 (e.g. 079-2654 3210,
 *    0261 2345678, +91 79 2654 3210) → saved as "079 26543210" when the STD code is clear, else "07926543210"
 * Blank is allowed (returns null).
 */
export function checkPhone(raw: string | null | undefined): CheckResult {
  const input = (raw ?? "").trim();
  if (!input) return { ok: true, value: null };
  if (/[^\d\s+\-().\/]/.test(input)) return { ok: false, error: "Phone number can only contain digits, spaces, + and -" };
  if (input.lastIndexOf("+") > 0) return { ok: false, error: "Enter one phone number per field" };

  let digits = input.replace(/\D/g, "");
  let hadTrunk = false; // an explicit leading 0 (or +91), as written for landlines
  let rest = input.replace(/^\s+/, "");
  if (input.startsWith("+")) {
    if (!digits.startsWith("91")) return { ok: false, error: "Only Indian numbers (+91) are accepted" };
    digits = digits.slice(2);
    rest = rest.replace(/^\+\s*9\s*1[\s\-.()]*/, "");
    hadTrunk = true;
  } else if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
    rest = rest.replace(/^9\s*1[\s\-.()]*/, "");
    hadTrunk = true;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
    rest = rest.replace(/^[\s(]*0[\s\-.]*/, "");
    hadTrunk = true;
  }

  if (digits.length < 10) {
    return {
      ok: false,
      error: digits.length >= 6 && digits.length <= 8
        ? "Add the STD code to landline numbers, e.g. 079 2654 3210"
        : "Phone number is too short: use a 10-digit mobile or a landline with STD code",
    };
  }
  if (digits.length > 10) return { ok: false, error: "Phone number is too long: use a 10-digit mobile or a landline with STD code" };
  if (digits.startsWith("0")) return { ok: false, error: "Enter a valid Indian phone number" };

  // The STD code is the first group when the number was written with a separator, e.g. "079-26543210".
  const group = rest.match(/^\(?(\d{2,4})\)?[\s\-.\/]+\d/);
  const stdLen = group && digits.startsWith(group[1]) ? group[1].length : 0;

  // 6–9 is a mobile unless written as "0 + short STD code + separator" (e.g. Ahmedabad 079-2654 3210).
  // A misread here only changes how it is displayed: "+91" + the 10 digits dials either kind.
  if (/^[6-9]/.test(digits) && !(hadTrunk && stdLen)) return { ok: true, value: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
  return { ok: true, value: stdLen ? `0${digits.slice(0, stdLen)} ${digits.slice(stdLen)}` : `0${digits}` };
}

/** Field names → labels, used to build clear messages ("Principal phone: …"). */
export const PHONE_FIELDS = { phone: "Phone", principalPhone: "Principal / Director phone", coordinatorPhone: "Coordinator / Centre head phone" } as const;
export const EMAIL_FIELDS = { email: "Email", principalEmail: "Principal / Director email", coordinatorEmail: "Coordinator / Centre head email" } as const;

/**
 * Checks every school-level phone/email field plus the extra contacts list.
 * Returns cleaned values and errors keyed by field name ("contacts.2.phone" for contacts).
 */
export function checkProspectContacts(
  get: (field: string) => string | null | undefined,
  contacts: { name?: string; phone?: string; email?: string }[] = [],
) {
  const values: Record<string, string | null> = {};
  const errors: Record<string, string> = {};
  for (const f of Object.keys(PHONE_FIELDS)) {
    const r = checkPhone(get(f));
    if (r.ok) values[f] = r.value; else errors[f] = r.error;
  }
  for (const f of Object.keys(EMAIL_FIELDS)) {
    const r = checkEmail(get(f));
    if (r.ok) values[f] = r.value; else errors[f] = r.error;
  }
  const cleanContacts = contacts.map((c, i) => {
    const p = checkPhone(c.phone);
    const e = checkEmail(c.email);
    if (!p.ok) errors[`contacts.${i}.phone`] = p.error;
    if (!e.ok) errors[`contacts.${i}.email`] = e.error;
    return { ...c, phone: (p.ok && p.value) || undefined, email: (e.ok && e.value) || undefined };
  });
  return { values, errors, contacts: cleanContacts };
}
