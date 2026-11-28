# Soulmate 2.0 — Premium UI/UX & Design System Plan

---

## 1. Brand Identity & Aesthetic Direction

**Brand Essence:** *Timeless, dignified, trustworthy, international matrimony.*  
Soulmate 2.0 preserves the recognizable heritage of the legacy brand (warm pearl canvas, deep burgundy/crimson primary, antique gold accent, editorial serif headings) while eliminating the legacy visual inconsistencies (clashing raw `pink-600`/`blue-600`, dark-mode leaks in `EditBiodata`, excessive `blur-[120px]` blobs, repetitive giant `rounded-[3rem]` cards, and unstyled HTML admin tables).

### Design Principles
1. **Editorial Warmth over Generic SaaS:** Generous whitespace, warm alabaster/ivory surfaces, crisp hairline borders, and refined serif typography (`Playfair Display`) paired with clean geometric sans (`Plus Jakarta Sans` or `Inter`).
2. **Trust & Privacy Signals First:** Verification badges, privacy indicators (blurred photo states, locked contact badges), and clear moderation controls feel authoritative and reassuring—never noisy or gimmicky.
3. **Restrained Motion:** Subtle, purposeful transitions via Framer Motion (`150–250ms`, ease-out) respecting `prefers-reduced-motion`. No bouncing icons, infinite particle backgrounds, or distracting 3D tilts.
4. **Zero Placeholder Content:** Every badge, match percentage, counter, and notification is driven by real database state.

---

## 2. Color Palette & Semantic Tokens

Defined as CSS custom properties in `soulmate-v2/src/app/globals.css` (Tailwind v4 `@theme inline`):

| Token | Light Mode Value | Usage |
|---|---|---|
| `--background` | `#FAF8F5` (Warm Ivory) | Primary page canvas |
| `--surface` / `--card` | `#FFFFFF` (Pure White) | Elevated cards, forms, modals |
| `--surface-subtle` / `--secondary` | `#F3EFEA` (Soft Linen) | Filter bars, table headers, subtle containers |
| `--foreground` | `#1C1917` (Warm Charcoal) | Primary text & headings (contrast > 14:1) |
| `--muted-foreground` | `#57534E` (Stone 600) | Secondary labels, metadata (contrast > 6.5:1) |
| `--primary` | `#881337` (Deep Burgundy / Rose 900) | Primary CTAs, active nav, brand accent |
| `--primary-hover` | `#9F1239` (Rose 800) | Primary hover state |
| `--primary-foreground` | `#FFFFFF` | Text on primary |
| `--accent` | `#B4833E` (Muted Antique Gold) | Premium badges, verification highlights, subtle dividers |
| `--accent-soft` | `#FEF9EE` | Premium callout surface |
| `--success` | `#15803D` (Emerald 700) | Verified status, accepted match, approved request |
| `--warning` | `#B45309` (Amber 700) | Pending requests, incomplete profile |
| `--destructive` | `#B91C1C` (Red 700) | Decline, block, delete, errors |
| `--border` | `#E7E2DA` (Warm Stone 200) | Hairline borders & dividers |

*(Optional dark mode tokens supported cleanly via `.dark` without any hardcoded light/dark class collisions.)*

---

## 3. Typography & Spacing Scale

- **Display / Headings:** `Playfair Display` (weights 500, 600, 700, italic for subtle editorial emphasis) via `next/font/google`.
- **Body / UI / Tables:** `Plus Jakarta Sans` (weights 400, 500, 600, 700) with `tabular-nums` for ages, heights, stats, and currency values.
- **Scale:**
  - Hero H1: `clamp(2.5rem, 5vw, 4.25rem)` / `leading-[1.1]` / `tracking-[-0.02em]`
  - Page H1: `2rem`–`2.5rem` (`font-serif`)
  - Section H2: `1.5rem`–`2rem` (`font-serif`)
  - Card Title H3: `1.125rem`–`1.25rem` (`font-serif font-semibold`)
  - Body: `0.9375rem`–`1rem` (`leading-relaxed`)
  - Eyebrow / Meta: `0.75rem` (`uppercase tracking-[0.14em] font-semibold`)
- **Border Radius:** Disciplined hierarchy — `rounded-lg` (8px) for inputs/buttons, `rounded-xl` (12px) for cards/dropdowns, `rounded-2xl` (16px) for hero frames & modals (eliminating exaggerated `rounded-[3rem]` / `rounded-[4rem]` bubbles).

---

## 4. Key Page & Component Blueprints

### 4.1 Public Discovery (`/`, `/biodatas`, `/biodatas/[id]`)
- **Home Page:** Clean editorial hero with integrated Quick Match search bar (Bride/Groom, Age Range, Division, Religion), real-data Premium Curations grid, 4-step dignified Journey section, live database-backed Impact Counter, moderated Success Stories grid/slider, transparent Membership Tiers, and concise FAQ accordion.
- **Biodata Directory (`/biodatas`):** Sticky left filter rail on desktop / slide-over `Sheet` on mobile; active filter chips with one-click clear; sort selector (Best Match, Newest, Age); 3-column refined profile cards showing:
  - 4:5 portrait (with server-blurred overlay + lock icon when `privacySetting === 'blurred'`)
  - Real compatibility score pill (for logged-in users with preferences)
  - Verified / Premium badge (only when actually verified/premium in DB)
  - Key facts: Age, Height, Division, Occupation, Education
  - Working Quick Actions: Shortlist toggle & View Profile.
- **Biodata Detail (`/biodatas/[id]`):** Two-column layout: sticky left portrait & primary actions (Send Interest, Shortlist, Request Contact / View Contact, Report/Block menu); right structured tabs/sections (Overview, Family & Background, Education & Career, Partner Expectations, Contact Access card).

### 4.2 Member Dashboard (`/dashboard/*`)
- **Shell:** Collapsible left sidebar (`w-64`), crisp top bar with real-time Notification popover & user menu, bottom mobile navigation or accessible drawer.
- **Overview (`/dashboard`):** Dynamic profile completion checklist (computed from real biodata fields), 4 real KPI cards (Profile Views, Mutual Matches, Pending Interests, Shortlisted), Recommended Matches strip, and Membership status card.
- **Messaging (`/dashboard/messages`):** Responsive two-pane chat (conversation list -> thread view with back button on mobile), online presence dot, live typing indicator, double-check read receipts, and safety/report menu.

### 4.3 Admin Operations Console (`/admin/*`)
- **Design:** Clean, high-density operational UI using shadcn `DataTable` (`@tanstack/react-table` or structured sortable/filterable tables), status filter tabs, search bar, slide-over detail drawers for reviewing biodatas/verifications/reports, and Recharts visualizations with accurate non-overlapping series (Bar/Donut for Male vs Female, Line/Area for Monthly Revenue & Signups).

---

## 5. Accessibility (WCAG 2.1 AA) & UX Standards

- All interactive controls use native `<button>` / `<a>` or Radix/shadcn primitives with full keyboard support (`Tab`, `Enter`, `Space`, `Escape`), visible focus rings (`focus-visible:ring-2 focus-visible:ring-primary`), and descriptive `aria-label` on icon-only buttons.
- Every form field has an explicit `<label htmlFor>`, `aria-invalid`, and `aria-describedby` error message.
- Single unified feedback system: `sonner` for non-blocking toasts + shadcn `AlertDialog` for destructive confirmations (retiring `sweetalert2`, `react-toastify`, and `react-hot-toast`).
- Full skeleton loading states and informative empty states with clear next actions on every list and detail view.
