/** Only allow same-site relative paths as a post-login destination (no "//host" or "/\host" tricks). */
export function safeNext(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\") || s.startsWith("/login")) return "/";
  return s;
}
