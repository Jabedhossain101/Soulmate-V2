# Soulmate 2.0 — Data Privacy, Consent & Retention Policy Plan

---

## 1. Public vs. Private Data Segregation

| Classification | Fields | Storage & Access Control |
|---|---|---|
| **Public Discovery Profile** | `biodataId`, `biodataType`, `fullName`, `age`, `division`, `educationLevel`, `occupation`, `maritalStatus`, `sect`, `familyValues`, `expectedPartner*` | Returned only when `publicationStatus === "published"`, `deletedAt === null`, and no bidirectional block exists. |
| **Conditional Photo Asset** | `profileImageUrl`, `galleryImageUrls` | When `privacySetting` is `"blurred"` or `"accepted_only"`, raw URL is suppressed unless viewer is owner, staff, or mutually matched (`canViewUnblurredPhoto`). |
| **Restricted Private Contact** | `privateContact.contactEmail`, `mobileNumber`, `residentialAddress`, `guardianContact` | Stored with `select: false`. Exposed ONLY via `toAuthorizedBiodataDto()` when `canViewPrivateContact()` passes (owner, admin, approved contact request, or active eligible premium tier). |
| **Internal & Sensitive Docs** | `internalModerationNote`, verification documents (Phase 7) | Excluded from all public DTOs (`select: false` / private Cloudinary assets). |

---

## 2. Adult-Only Eligibility & Consent

- **Minor Exclusion:** `adultDobSchema` (`src/schemas/biodata.schema.ts`), `BiodataModel.pre("validate")`, `biodataRepository.findPublicDirectory` (`age: { $gte: 18 }`), and `transformLegacyDataset` all enforce minimum age **18** and maximum age **100**.
- **Voluntary Sensitive Attributes:** Fields like `sect`, `practiceLevel`, `diet`, and `incomeRange` are optional.
- **Explicit Visibility Controls:** Users choose `"public"`, `"accepted_only"`, or `"blurred"` for photo visibility and can switch `publicationStatus` to `"hidden"` or `"draft"` at any time.

---

## 3. Data Retention & Account Deletion Strategy

- **Soft Deletion First:** `users.deletedAt` and `biodatas.deletedAt` immediately hide profiles from discovery, matches, and login (`findById` / `findPublicDirectory` filter `deletedAt: null`).
- **30-Day Grace & Anonymization Pipeline (Planned Phase 11):** After the retention window, personally identifying fields (`displayName`, `email`, `privateContact`, photos) are permanently erased/anonymized while preserving non-identifying financial ledger records (`payments`) and anonymized `auditLogs` required for legal/tax compliance.
- **Permanent Records:** `messages`, `payments`, and `auditLogs` do not use automatic TTL expiration.
