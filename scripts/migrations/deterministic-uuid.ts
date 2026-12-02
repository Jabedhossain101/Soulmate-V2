import { createHash } from "node:crypto";

const OBJECT_ID_HEX = /^[a-f\d]{24}$/i;

export function assertLegacyObjectId(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!OBJECT_ID_HEX.test(trimmed)) {
    throw new Error(`Invalid legacy MongoDB ObjectId: ${raw}`);
  }
  return trimmed;
}

/**
 * Generates a deterministic RFC 4122 v5-shaped UUID from `(collection, legacyObjectId)`.
 * Guarantees repeatable, idempotent legacy imports across retries and environments.
 */
export function deterministicUuidFromLegacyId(
  legacyCollection: string,
  legacyObjectId: string
): string {
  const validHex = assertLegacyObjectId(legacyObjectId);
  const hash = createHash("sha256")
    .update(`soulmate-v2-legacy:${legacyCollection.trim().toLowerCase()}:${validHex}`)
    .digest();

  // Set RFC 4122 version (5) and variant (10xx) bits
  hash[6] = ((hash[6] ?? 0) & 0x0f) | 0x50;
  hash[8] = ((hash[8] ?? 0) & 0x3f) | 0x80;

  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
