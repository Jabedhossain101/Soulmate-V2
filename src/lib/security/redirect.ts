const DISALLOWED_RETURN_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/api/",
];

/**
 * Validates and normalizes a post-authentication redirect URL so open redirects
 * (protocol-relative, absolute external hosts, javascript:, backslashes, control chars)
 * are unconditionally rejected.
 */
export function sanitizeReturnUrl(
  rawUrl: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!rawUrl || typeof rawUrl !== "string") {
    return fallback;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    return fallback;
  }

  // Must start with a single leading slash and never `//` or `/\`
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }

  // Reject backslashes, control characters, or embedded scheme indicators
  if (/[\\\u0000-\u001f\u007f]/.test(trimmed)) {
    return fallback;
  }

  // Verify parsed URL stays strictly on the placeholder origin
  try {
    const parsed = new URL(trimmed, "https://soulmate.internal");
    if (parsed.origin !== "https://soulmate.internal") {
      return fallback;
    }

    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const lowerPath = parsed.pathname.toLowerCase();

    if (DISALLOWED_RETURN_PREFIXES.some((prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`))) {
      return fallback;
    }

    return normalized;
  } catch {
    return fallback;
  }
}
