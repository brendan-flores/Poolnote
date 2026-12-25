# Poolnote — Full Application Specification (`spec.md`)

Version 1.0  
Last Updated December 2026  
Target Autonomous AI code editor implementation from a blank workspace  
Deployment Unified Next.js (App Router) + Supabase (PostgreSQL, Auth, RLS, RPC) on Vercel

---

## 1. Product Overview & Scope

Poolnote is a multi-user, responsive web application for managing shared group outing funds. Any authenticated organizer can create separate outing workspaces, manage a dynamic roster of friends (no accounts required for friends), track central-pot contributions and hybrid expenses (shared pot + out-of-pocket reimbursements), and share a unique read-only URL (`s[share_token]`) that anyone can open directly from mobile chat apps (Messenger, Viber, Telegram, iMessage) or desktop browsers without signing up or logging in.

### User Roles
1. Organizer (Authenticated Owner) Signs in via Google OAuth or EmailPassword. Full CRUD over only the outings they own (`owner_id = auth.uid()`), plus sharing, archiving, and regenerating share links.
2. Public Viewer (Anonymous  Zero-Login) Opens `s[share_token]`. Strictly read-only access to that single outing's live snapshot via a scoped PostgreSQL RPC. No login wall, no token enumeration, no edit controls in the DOM or API.

### In-Scope (v1)
 Landing page (``) with product overview and flat live-preview card
 Authentication (`login` with Sign in, Create account, and Forgot password flows; `authcallback`; `authupdate-password`)
 Multi-outing organizer dashboard (`dashboard`) with `Active`  `Archived` tabs, search, `Settled` badge, outing cards, clipboard share copy, editarchivedelete actions
 `+ New Outing` creation flow (`title`, optional `description`, `currency` defaulting to `PHP  ₱`, optional starting members)
 Organizer outing workspace (`outings[id]`) with `Overview` and `Ledger` views (combined into 2-column layout on desktop), inline member addrenameguarded delete, contribution CRUD, hybrid expense CRUD (`Central Pot` vs. `Out-of-Pocket`; `Equal`, `Selected`, `Custom` splits), net standings, two-phase suggested settlements, share-link bar, link regeneration
 Public read-only shared view (`s[token]`) with `Overview` and `Ledger` tabs, manual refresh, tap-to-filter member standings, dynamic Open Graph metadata, and clean invalidexpired link screen
 Full responsive support mobile-first (`390px` baseline from Stitch prototypes) stretching gracefully to tabletdesktop (`1024px–1440px`)

### Out-of-Scope (v1 Non-Goals)
 Co-editors  multi-admin permissions per outing (strictly single owner per outing in v1)
 Receipt photofile uploads
 Native mobile apps or offline-first local write queues
 Automated payment gateway integrations (GCashMayabank links are manual method tags only)
 Terms of Service  Privacy Policy  marketing newsletters  fake testimonials or user counts
 CSVPDF exports (optional future enhancement)

---

## 2. Prototype Reconciliation & Autonomous Build Rules

When reading this spec alongside exported Google Stitch prototypes, apply these precedence rules

1. Visual Authority (Stitch) Follow the Stitch prototypes for layout proportions, masthead geometry, spacing, card grouping, iconography, and visual hierarchy on mobile (`390px`).
2. Engineering Authority (`spec.md`) Follow this spec for database schema, RLS security, RPC contracts, integer minor-unit math, roundingsettlement algorithms, authentication, form validation, accessibility, desktop breakpoints, and dynamic states.
3. No Hardcoded Sample Math Stitch screens use `Moalboal Weekend` as design mock data. Do not hardcode Moalboal numbers into application routes; use it solely in unit tests (`testsledger.test.ts`) and as a clearly separated static preview snippet on the public landing page (``).
4. Known Prototype Quirks to Fix in Code
    Inline source dots Never let colored indicator dots wrap onto their own line above metadata labels. Place every dot inside `inline-flex items-center gap-1.5 whitespace-nowrap`.
    No bottom-bar overlap On mobile views with a sticky bottom `+ Contribution`  `+ Expense` bar, add sufficient bottom scroll padding (`pb-24` or equivalent plus `env(safe-area-inset-bottom)`) so no row, legend, or card is covered when scrolled to the bottom.
    One-liner table integrity All data tables must remain strictly single-line per row (`whitespace-nowrap`, ellipsis truncation on overflow, `overflow-x-auto` wrapper with sticky first column on narrow screens if a row exceeds viewport width).
    Placeholder contrast Use muted placeholder color (`#788696`  `#8A928C`) so empty fields are clearly distinguishable from filled values.
    No single-word orphan wraps Use `text-balance` on hero headings and concise micro-copy in helper strips, payment-method chips (`Bank` if needed to keep 5 chips cleanly on one row at `390px`), and status bars.
    Brand name consistency Use Poolnote everywhere (even if an older Stitch frame says `Outing Ledger` or `Outing Fund`).
    No mock OS chrome Do not render fake iPhone status bars, Dynamic Islands, browser bars, or native OS bottom tab bars.
    Logo mark Use the geometric split-ticket SVG mark (two slightly overlapping rounded horizontal rectangles with subtle center notch), not three hamburger lines.
    Unified `Overview`  `Ledger`  `Public` styling If any older Stitch frame still carries the earlier forest-green palette (`#0D631B`  `#F9FAF7`) or flat white header bar, upgrade it to the Poolnote Glacier Pass cool palette (`#112233`  `#F1F4F8`) and Ticket-Pass Masthead defined in Section 4.
    Sample copy note An earlier Expense sheet prototype titled a `₱2,000.00` Kevin custom split `Day 2 Lunch & Drinks`, whereas the Ledger shows `Seafood Dinner`. Use `Seafood Dinner` in unit test fixtures.
    Conditional UI controls Show `Fill owed` in Add Contribution only when the selected member has `netBalanceCents  0`. Show `Split evenly` only in `Custom` split mode, `Select all  Clear` only in `Selected` mode, and neither in `Equal (All)` mode. On `Create account`, hide `Forgot password`.
    New Outing sheet height Let drawerssheets hug content cleanly (`h-auto max-h-[90dvh]`) with internal body scrolling and a pinned footer rather than leaving a tall blank gap above buttons.
5. External Manual Credentials Do not claim live OAuth or hosted database verification succeeded if `.env.local` or Supabase credentials are absent. Guard local builds safely when env vars are missing, run all local checks (`tsc`, `vitest`, `lint`, `build`), and list the exact Supabase manual setup steps at the end.

---

## 3. Tech Stack & Repository Layout

### Stack
 Layer  Technology  Notes 
 ---  ---  --- 
 Framework  Next.js (App Router) + TypeScript  Server Components for fast SSR on `s[token]` inside mobile chat browsers; Server Actions (`use server`) for authenticated mutations. Adapt session middleware file name to installed Next.js version (`srcmiddleware.ts` on Next 15, `srcproxy.ts` on Next 16+). Use `await cookies()` from `nextheaders`. 
 Styling & UI  Tailwind CSS + shadcnui + Lucide Icons  Responsive utilities; `sheet` on mobile (` md`), `dialog` on desktop (`= md`); `sonner` for toasts. 
 Fonts  `nextfontgoogle`  `Space_Grotesk`, `Inter`, `Red_Hat_Mono` attached as CSS variables in root layout. 
 Backend & DB  Supabase (PostgreSQL)  Relational tables, integer minor-unit columns (`bigint`), owner-scoped RLS, `SECURITY INVOKER` atomic write RPCs, `SECURITY DEFINER` scoped public read RPC. 
 Auth  Supabase Auth (`@supabasessr`)  Google OAuth + EmailPassword + password reset. 
 Testing  Vitest  Unit tests for `srclibcurrency.ts`, `srclibledger.ts`, and datevalidation helpers (`test vitest run`). 
 Hosting  Vercel  Single unified deployment; no separate backend server or CORS config needed. 

### Unified Folder Structure
```text
poolnote
├── supabase
│   └── migrations
│       └── 0001_initial_schema.sql      # Tables, constraints, triggers, RLS, RPCs
├── src
│   ├── app
│   │   ├── layout.tsx                   # Fonts, metadata, Toaster
│   │   ├── globals.css                  # Glacier Pass tokens & utility classes
│   │   ├── page.tsx                     # Public Landing ()
│   │   ├── login
│   │   │   └── page.tsx                 # Sign in  Create account  Forgot password
│   │   ├── auth
│   │   │   ├── callbackroute.ts        # OAuth  email verification  reset code exchange
│   │   │   └── update-passwordpage.tsx # Post-reset new password screen
│   │   ├── dashboard
│   │   │   ├── page.tsx                 # Authenticated multi-outing dashboard
│   │   │   └── actions.ts               # Createeditarchivedelete outing actions
│   │   ├── outings
│   │   │   └── [id]
│   │   │       ├── page.tsx             # Admin outing workspace (Overview + Ledger)
│   │   │       └── actions.ts           # Members, contributions, expenses, regenerate token
│   │   └── s
│   │       └── [token]
│   │           ├── page.tsx             # Public read-only SSR view (zero write imports)
│   │           └── not-found.tsx        # Invalidexpiredregenerated link screen
│   ├── components
│   │   ├── brand
│   │   │   └── PoolnoteLogo.tsx         # Geometric split-ticket SVG + wordmark
│   │   ├── ui                          # shadcnui primitives
│   │   ├── auth                        # AuthForm, AccountMenu
│   │   ├── dashboard                   # DashboardClient, OutingCard, OutingFormModal
│   │   └── outing
│   │       ├── TicketMasthead.tsx       # Sculpted Midnight Slate header (adminpubliccompact)
│   │       ├── TripCostCard.tsx         # Proportional CobaltIndigo cost bar card
│   │       ├── FundLocationsCard.tsx   # Donut of pooled contributions by destination
│   │       ├── AccountCombobox.tsx     # Searchable bank/e-wallet/custom account picker
│   │       ├── MemberStandingsTable.tsx # Strict one-liner 5-col table + inline addedit
│   │       ├── SettlementsTable.tsx     # Collapsible one-liner Direct + Pot Refund table
│   │       ├── LedgerView.tsx           # Search, filters, date groups, expandable split table
│   │       ├── ContributionModal.tsx    # Responsive SheetDialog + quick-fill + live preview
│   │       ├── ExpenseModal.tsx         # Responsive SheetDialog + hybrid split calculator
│   │       ├── OutingSettingsModal.tsx  # Edit outing details  archive  regenerate  delete
│   │       ├── OutingWorkspace.tsx      # Interactive admin shell (tabs mobile, 2-col desktop)
│   │       └── PublicOutingView.tsx     # Strict read-only shell (zero mutation controls)
│   ├── lib
│   │   ├── supabase
│   │   │   ├── client.ts                # createBrowserClient
│   │   │   ├── server.ts                # createServerClient (await cookies())
│   │   │   └── anon.ts                  # Stateless anon client for public RPC SSR calls
│   │   ├── currency.ts                  # Currency presets, decimals, parseformat helpers
│   │   ├── dates.ts                     # Timezone-safe YYYY-MM-DD parsing & display helpers
│   │   ├── ledger.ts                    # Pure split calculator, standings, settlements
│   │   ├── validation.ts                # Input guards (names, amounts, notes, split rules)
│   │   ├── avatars.ts                   # Deterministic cool-pastel monogram helper
│   │   └── utils.ts                     # cn() helper
│   ├── types
│   │   └── database.ts                  # Table types, RPC payloads, UI view models
│   └── middleware.ts                    # (or srcproxy.ts on Next 16+) session refresh
├── tests
│   └── ledger.test.ts                   # Vitest unit tests incl. Moalboal fixture
├── .env.example
├── package.json
└── spec.md
```

### Environment Variables (`.env.example`)
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SITE_URL=httplocalhost3000
```
Only the 3 `NEXT_PUBLIC_*` vars above are required by the active app (direct Supabase Auth signup). The deferred-signup server vars (`SUPABASE_SERVICE_ROLE_KEY`, `OTP_HMAC_SECRET`, `SIGNUP_EMAIL_API_KEY`, `SIGNUP_EMAIL_FROM`, `SIGNUP_EMAIL_API_URL`, `PENDING_SIGNUP_ENCRYPTION_KEY`) are unused/inactive unless the `/api/auth/signup/*` routes are re-enabled. Public read-only access goes strictly through the `SECURITY DEFINER` RPC.

---

## 4. Design System — Poolnote (Glacier Pass)

Cool, architectural, modern mineralslate palette—deliberately avoiding warm sand, terracotta, tropical teal, generic banking green, and neon-purple SaaS clichés.

### Color Tokens
 Token  Role  Name  Hex  Soft Tint  Pair  Usage 
 ---  ---  ---  ---  --- 
 `--canvas`  Frost Slate  `#F1F4F8`  —  Global page background 
 `--surface`  Ice White  `#FFFFFF`  Border `#D5DCE6`  Cards, tables, inputs, sheets 
 `--table-header`  Mist Header  `#F4F7FA`  Divider `#E6ECF2`  Table headers & footer strips 
 `--table-alt`  Pale Ice  `#F8FAFC`  —  Alternating table rows & expanded drawers 
 `--well`  Glacier Gray  `#E4EAF2`  Dashed `#B9C4D4`  Tab switcher tracks, metric wells, dashed receipt rules 
 `--brand`  Midnight Slate  `#112233`  Subtle border `rgba(255,255,255,0.14)`  Sculpted mastheads, primary buttons, brand container 
 `--pot`  Steel Cobalt  `#1E5C8A`  Tint `#E6EFF7`  Active links, active filter pills, Pot pie chart slice, focus rings 
 `--oop`  Storm Indigo  `#4A5A8E` (dotbar)  `#364473` (text)  Tint `#ECEFF7`  Out-of-Pocket indicator dots & helper text (e.g. ExpenseModal); Total Trip Cost pie chart Out-of-Pocket slice/dot uses `#8C3048` per locked Stitch prototype 
 `--positive`  Deep Eucalyptus  `#166858`  Tint `#E2F0EC`  Contributions, positive net standing (`Refund`), balanced splits 
 `--owes`  Slate Berry  `#8C3048`  Tint `#F7E8EC`  Negative net standing (`Owes`), direct-transfer rows; also Total Trip Cost pie chart Out-of-Pocket slice/dot (Stitch prototype) 
 `--destructive`  Crimson Rose  `#B42336`  Tint `#FDECEE`  Delete actions (menusconfirmations) & validation errors 
 `--ink`  Slate Ink  `#121C26`  —  Primary headings, body, numeric amounts 
 `--muted`  Cool Pewter  `#526070`  Placeholder `#788696`  Secondary labels, table headers, helper text 
 `--masthead-text`  Ice Text  `#F4F8FC`  Muted `rgba(220,232,244,0.75)`  Text over `#112233` mastheads; dashed line `rgba(215,230,245,0.22)` 

(Maintain text contrast at WCAG AA or stronger across light surfaces, tinted badges, and dark mastheads. Always pair semantic color with an explicit text label—e.g. `Refund`, `Owes`, `Pot`, `Out-of-Pocket`, `In`—for colorblind accessibility.)

### Typography
 Headings, Outing Titles & `POOLNOTE`  `Poolnote` Wordmark `Space Grotesk` (weights 500, 600, 700; tight tracking `-0.02em`).
 Body, Labels, Buttons, Table Cells & ALL Currency Values (including `₱`) `Inter` (weights 400, 500, 600, 700) with `font-variant-numeric tabular-nums`.
 Share Slugs (`sa94f…e21c`), Dates in Subheaders & Micro Codes `Red Hat Mono` (weights 400, 500).
 Minimum font size `12px` (`text-xs`) across all labels, column headers, badges, hints, and footers. Nothing below `12px`.

### Signature Brand & Header Components
1. Geometric Split-Ticket Logo (`PoolnoteLogo`)
    Square rounded container (`rounded-lg`, `32px` in compact bars, `40px` on AuthLanding) filled with `#112233` (or subtle `#1E5C8A` accent overlay inside dark mastheads).
    Inside minimal monochrome vector showing two slightly overlapping offset rounded horizontal tickets with a small center cutout notch (clean, crisp stroke or solidoutline pair—never hamburger lines).
2. Unified Ticket-Pass Masthead (`TicketMasthead`)
    Replaces generic flat white top bars on `outings[id]` and `s[token]`, and provides a compact matching header band on `dashboard`.
    Edge-to-edge `#112233` background on mobile (`rounded-b-[20px]`), constrainedrounded cleanly inside `max-w-[1280px]` or full-bleed inner container on desktop.
    Subtle ~6% opacity architectural dot-grid CSS background pattern (`radial-gradient`).
    Circular frosted utility buttons (`36px`, `bg-white[0.08] border border-white[0.14]`).
    Horizontal dashed perforation divider (`border-dashed border-[#D7E6F5]22`) with small `12px` semicircular edge cutouts matching `#F1F4F8` canvas color on leftright edges.
    On `outings[id]` Overview integrates outing title, currencymember frosted pills, hero Pot Cash Remaining balance (`Total Pooled` + `Spent from Pot`), and docked dark-glass Share Read-Only Strip (`sa94f…e21c`, white `Copy` button, external-link preview button).
    On `outings[id]` Ledger compact masthead variant with single-line balance summary (`Pot remaining ₱X · Total cost ₱Y`) so entries appear immediately above the fold.
    On `s[token]` integrates subtle top view-only bar (`Eye` icon + `View-only shared outing · Live` + `Refresh` button + optional `Archived` pill if archived), outing title, metadata pills, updated date, and hero balance—zero back arrow, zero overflow menu, zero copy-admin bar.
3. Cool Pastel Member Avatars (`srclibavatars.ts`)
    Deterministic rotation by member index  `sort_order` (mod 5) so colors remain stable across screens
     1. Cobalt `bg-[#DCE8F5] text-[#19446B]`
     2. Eucalyptus `bg-[#DAEBE8] text-[#135045]`
     3. Indigo `bg-[#E5E7F5] text-[#343C75]`
     4. Slate `bg-[#DCE7ED] text-[#224859]`
     5. Berry `bg-[#F1E3E8] text-[#75283C]`
    Initials 2 uppercase letters (first two letters of single word, e.g. `Carla - CA`, or first letters of first two words, e.g. `Carla Reyes - CR`).

### Strict One-Liner Table System
Applied to Members & Standings, Suggested Settlements, Unified Ledger, and Expanded Expense Splits
 Every row sits strictly on ONE horizontal line (`whitespace-nowrap`, `align-middle`, fixed `44px` height for primary rows, `34px` for mini split rows, `34px` column header row in `#F4F7FA`).
 Alternating row backgrounds (`#FFFFFF`  `#F8FAFC`) with crisp `1px solid #E6ECF2` horizontal dividers; `1px dashed #B9C4D4` separates `Direct` transfers from `Pot` refunds and summary footers where receipt emphasis helps.
 Left-align text columns; right-align numeric currency columns (`tabular-nums`).
 Most tables truncate long entry or member names with `truncate`  ellipsis (`…`) rather than wrapping; the Unified Ledger `ENTRY`/`SOURCE`/`TYPE` cells are the exception and wrap so payment methods and destinations stay readable.
 Compact whole-unit formatting in dense mobile tables In the 5-column mobile Members table (`MEMBER  IN  OUT  SHARE  NET`), strip `.00` for whole units (e.g., `₱3,000`, `+₱2,500`) so all columns fit cleanly across `~358px`; keep full decimals if fractional (e.g., `₱333.34`) and always show full decimals on hero totals, Total Trip Cost, Suggested Settlements, and expanded detail rows. Wrap tables in `overflow-x-auto` (with sticky left `MEMBER` column on mobile) as a safety valve for long names or large numbers.
 Inline semantic dots (`6px` circle) inside `inline-flex items-center gap-1.5 whitespace-nowrap`
   `#1E5C8A` = From Pot
   `#4A5A8E` = Out-of-Pocket
   `#166858` = Contribution

### Responsive Mobile → Desktop Mapping
 Mobile (` 768px`)
   Single column (`390px` baseline, generous `16px` page gutters).
   `outings[id]` and `s[token]` use a Glacier Gray (`#E4EAF2`) pill-docked 2-tab switcher (`Overview`  `Ledger N`).
   `outings[id]` renders a sticky bottom bar (`+ Contribution` outlined cobalt  `+ Expense` solid slate) with `pb-24` spacer below main content.
   Forms open in bottom `Sheet` drawers (`rounded-t-2xl`, drag handle, `max-h-[90dvh]`, sticky footer).
 Desktop (`= 1024px`)
   Centered `max-w-[1280px]` container with `24px–32px` padding.
   `dashboard` 2-column (`md`) to 3-column (`lg`) grid of outing cards; `+ New outing` in page header opens centered `Dialog`.
   `outings[id]` and `s[token]` unified 2-column workspace (`400px–420px` left column for SummaryTrip CostMembersSettlements; flexible right column for Ledger table with `Date  Entry  SourceMethod  Split  Amount  Actions` columns—zero tab switching needed on desktop; `+ Contribution` and `+ Expense` sit in the Ledger card header on admin view).
   Forms open in centered `Dialog` modals (`max-w-[520px]`).

---

## 5. Routes, Access Control & User Flows

 Route  Auth Required  Purpose 
 ---  ---  --- 
 ``  Public  Landing page. If already logged in, CTA reads `Go to dashboard` linking to `dashboard`; otherwise `Get started`  `Sign in` linking to `login`. Flat static Moalboal preview card (marked `Preview`). 
 `login`  Public  Supports `tab=signup` or `tab=forgot`. Redirects authenticated users to `dashboard`. Sign in Google OAuth + EmailPassword. Create account Google OAuth + Full name, Email, Password (min 8 chars), Confirm password. Forgot password Email input calling `resetPasswordForEmail`. Zero-login viewer info card at bottom (`s…`). 
 `authcallback`  Public  Exchanges Supabase OAuthemailrecovery `code` for session cookies via `exchangeCodeForSession`, validating `next` is a safe relative path (default `dashboard`) to prevent open redirects. 
 `authupdate-password`  Session (from recovery link)  Form to set a new password (`supabase.auth.updateUser({ password })`), then redirects to `dashboard`. 
 `dashboard`  Protected (redirect to `login`)  Compact Midnight Slate header (`PoolnoteLogo`, account avatar menu with email + Sign Out). `My Activities` + `+ New outing`, `Active (N)`  `Archived (N)` tabs, search input, outing card grid (Pot Remaining, Total Trip Cost, optional `Settled` badge, `s…` + Copy, `Open →`, `⋯` menu for Edit  Archive or Unarchive  Delete). Archive helper link at bottom of Active view. 
 `outings[id]`  Protected + Owner Check (non-owner or missing ID - `notFound()`)  Full organizer workspace. Masthead share strip (`Copy`, `Preview` - `s[token]` in new tab), overflow menu (`Edit Outing`, `Regenerate Share Link`, `ArchiveUnarchive`, `Delete Outing`), inline member addrenamedelete, contributions CRUD, hybrid expenses CRUD, live standings & settlements, searchablefilterable ledger. 
 `s[token]`  Public (No Login)  Fetches strictly via `get_public_outing_by_token(token)` using anonymous Supabase client. Renders `PublicOutingView` with zero mutation buttons or server action imports. Tapping a member row in Standings switches to `Ledger` tab filtered to that member (mobile) or applies member filter in-place (desktop). Manual `Refresh` button re-fetches fresh data via `router.refresh()`. `generateMetadata` sets Open Graph tags (`title` `Outing Title — Poolnote`, `description` generic safe summary e.g. `Live shared outing tracker · View-only link`). 
 `s[invalid]`  Public  Friendly `not-found.tsx` screen `Outing link not found or expired` with explanation that the organizer may have regenerated or deleted it, plus link back to ``. 

### Guarded Confirmation Dialogs
 Delete Outing Confirmation dialog explaining all members, contributions, and expenses will be permanently removed; requires explicit confirm click.
 Regenerate Share Link Warning dialog stating the old `s…` URL will immediately stop working for anyone who has it; on confirm, updates `share_token` to a new random 16-byte hex string.
 Remove Member If the member has zero transactions (no contributions, no paid-by expenses, no expense splits), allow direct removal (with toast confirmation). If the member has linked records, block deletion and show a clear warning listing the count of linked contributionsexpenses so the organizer can edit or remove those records first. (Enforced both in UI and DB via `ON DELETE RESTRICT`.)
 Delete Contribution  Expense Confirmation dialog (or crisp inline confirm) before deleting, immediately recomputing standings and settlements.

---

## 6. Database Schema, Security (RLS) & RPCs

Create `supabasemigrations0001_initial_schema.sql`. Use `extensions.gen_random_bytes` (with `pgcrypto` enabled in `extensions` schema as Supabase defaults to; include `create extension if not exists pgcrypto;` safely).

### Tables & Constraints

1. `public.outings`
    `id uuid primary key default gen_random_uuid()`
    `owner_id uuid not null references auth.users(id) on delete cascade`
    `title text not null check (char_length(btrim(title)) between 1 and 80)`
    `description text check (description is null or char_length(description) = 300)`
    `currency_code text not null default 'PHP' check (currency_code in ('PHP','USD','EUR','JPY','SGD','KRW','AUD'))`
    `currency_symbol text not null default '₱'`
    `share_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex')`
    `is_archived boolean not null default false`
    `created_at timestamptz not null default now()`
    `updated_at timestamptz not null default now()`

2. `public.outing_members`
    `id uuid primary key default gen_random_uuid()`
    `outing_id uuid not null references public.outings(id) on delete cascade`
    `name text not null check (char_length(btrim(name)) between 1 and 50)`
    `sort_order integer not null default 0`
    `created_at timestamptz not null default now()`
    `unique (id, outing_id)` (enables cross-table same-outing composite foreign keys)

3. `public.contributions`
    `id uuid primary key default gen_random_uuid()`
    `outing_id uuid not null references public.outings(id) on delete cascade`
    `member_id uuid not null`
    `amount_cents bigint not null check (amount_cents  0)`
    `payment_method text not null check (char_length(btrim(payment_method)) between 1 and 80)` (legacy 5-value enum relaxed by `0005_add_contribution_destination.sql`)
    `destination text check (destination is null or char_length(btrim(destination)) between 1 and 80)`
    `note text check (note is null or char_length(note) = 200)`
    `contributed_at date not null default current_date`
    `created_at timestamptz not null default now()`
    `foreign key (member_id, outing_id) references public.outing_members(id, outing_id) on delete restrict`

4. `public.expenses`
    `id uuid primary key default gen_random_uuid()`
    `outing_id uuid not null references public.outings(id) on delete cascade`
    `title text not null check (char_length(btrim(title)) between 1 and 80)`
    `category text not null default 'General' check (category in ('Food & Drinks','Transport','Accommodation','Activities','Supplies','General','Other'))`
    `amount_cents bigint not null check (amount_cents  0)`
    `paid_by_member_id uuid null` (`NULL` = Central Shared Pot; non-`NULL` = Out-of-Pocket by that member)
    `split_type text not null check (split_type in ('equal','selected','custom'))`
    `note text check (note is null or char_length(note) = 200)`
    `spent_at date not null default current_date`
    `created_at timestamptz not null default now()`
    `unique (id, outing_id)`
    `foreign key (paid_by_member_id, outing_id) references public.outing_members(id, outing_id) on delete restrict` (in PostgreSQL default `MATCH SIMPLE`, `NULL` `paid_by_member_id` is allowed; non-`NULL` must belong to the same `outing_id` and blocks member deletion while referenced)

5. `public.expense_splits`
    `id uuid primary key default gen_random_uuid()`
    `outing_id uuid not null references public.outings(id) on delete cascade`
    `expense_id uuid not null`
    `member_id uuid not null`
    `share_cents bigint not null check (share_cents = 0)`
    `unique (expense_id, member_id)`
    `foreign key (expense_id, outing_id) references public.expenses(id, outing_id) on delete cascade`
    `foreign key (member_id, outing_id) references public.outing_members(id, outing_id) on delete restrict`

(Note verify `on delete cascade` behavior when deleting an entire `outings` row! Because `contributions`, `expenses`, `expense_splits`, and `outing_members` all cascade from `outings(id)`, verify deletion ordering in Postgres or test deleting an outing that has linked membersexpenses. If PostgreSQL throws an FK restrict error during parent `outings` cascade due to check ordering, use a `SECURITY INVOKER` trigger or a `delete_outing_cascade(p_outing_id uuid)` helper that deletes `expense_splits`, `expenses`, `contributions`, `outing_members`, then `outings` inside one transaction! Document and test this in migration verification.)

### Indexes & Triggers
 Indexes `outings(owner_id, is_archived, updated_at desc)`, `outing_members(outing_id, sort_order)`, `contributions(outing_id, contributed_at desc)`, `contributions(member_id)`, `expenses(outing_id, spent_at desc)`, `expenses(paid_by_member_id)`, `expense_splits(expense_id)`, `expense_splits(member_id)`. (`share_token` already has a unique index.)
 `touch_outing_updated_at` trigger updates `outings.updated_at = now()` on any `UPDATE` to `outings` and on any `INSERT`  `UPDATE`  `DELETE` to `outing_members`, `contributions`, `expenses`, or `expense_splits`.

### Row-Level Security (RLS)
 Enable RLS on all 5 tables.
 No `anon` policies on any of the 5 tables (prevents table scraping or token enumeration).
 `outings` `authenticated` users can `SELECT`, `INSERT`, `UPDATE`, `DELETE` only where `auth.uid() = owner_id`.
 `outing_members`, `contributions`, `expenses`, `expense_splits` `authenticated` users can `SELECT`, `INSERT`, `UPDATE`, `DELETE` only where `exists (select 1 from public.outings o where o.id = outing_id and o.owner_id = auth.uid())` (checked in both `USING` and `WITH CHECK`).

### Database RPC Functions
1. `public.get_public_outing_by_token(p_share_token text) returns jsonb`
    `LANGUAGE plpgsql`, `SECURITY DEFINER`, `SET search_path = public, pg_temp`.
    Reject empty or short tokens (`p_share_token is null or char_length(p_share_token)  16`) by returning `null`.
    Looks up `public.outings` where `share_token = p_share_token`. If none found, returns `null`.
    Returns JSONB snapshot (explicitly omitting `owner_id` so organizer user UUID is not exposed publicly)
     ```json
     {
       outing { id, title, description, currency_code, currency_symbol, share_token, is_archived, created_at, updated_at },
       members [ ...ordered by sort_order, created_at, id ],
       contributions [ ...ordered by contributed_at desc, created_at desc ],
       expenses [ ...ordered by spent_at desc, created_at desc ],
       expense_splits [ ... ]
     }
     ```
    `REVOKE ALL ON FUNCTION public.get_public_outing_by_token(text) FROM PUBLIC;`
    `GRANT EXECUTE ON FUNCTION public.get_public_outing_by_token(text) TO anon, authenticated;`

2. `public.create_outing_with_members(...) returns uuid` (`SECURITY INVOKER`, `SET search_path = public, pg_temp`)
    Inserts row in `public.outings` owned by `auth.uid()` and optionally inserts trimmed non-empty `member_names text[]` with sequential `sort_order` in one atomic transaction. Returns new `outing_id`.

3. `public.save_expense_with_splits(...) returns uuid` (`SECURITY INVOKER`, `SET search_path = public, pg_temp`)
    Parameters `p_outing_id uuid`, `p_expense_id uuid default null`, `p_title text`, `p_category text`, `p_amount_cents bigint`, `p_paid_by_member_id uuid`, `p_split_type text`, `p_note text`, `p_spent_at date`, `p_splits jsonb` (array of `{member_id uuid, share_cents bigint}`).
    Verifies `p_splits` is non-empty, contains unique `member_id` values, has no negative `share_cents`, and `sum(share_cents) = p_amount_cents` (raises exception on mismatch).
    Inserts (when `p_expense_id is null`) or updates (when non-null, checking `outing_id = p_outing_id`), deletes prior `expense_splits` for that expense, and inserts the new `expense_splits` atomically. RLS enforces owner check automatically.

4. `public.delete_outing_safe(p_outing_id uuid) returns void` (`SECURITY INVOKER`, `SET search_path = public, pg_temp`)
    Verifies caller owns `p_outing_id` (via RLS), deletes child rows in safe order (`expense_splits`, `expenses`, `contributions`, `outing_members`), then deletes the `outings` row.

5. `public.regenerate_outing_share_token(p_outing_id uuid) returns text` (`SECURITY INVOKER`, `SET search_path = public, pg_temp`)
    Updates `share_token = encode(extensions.gen_random_bytes(16), 'hex')` for caller-owned `p_outing_id` and returns the new token.

---

## 7. Accounting, Currency & Split Engine

Implement as pure, framework-agnostic TypeScript modules (`srclibcurrency.ts`, `srclibdates.ts`, `srclibledger.ts`).

### Currency Presets (`srclibcurrency.ts`)
 Code  Symbol  Name  Decimals  Storage Scale Factor 
 ---  ---  ---  ---  --- 
 `PHP` (default)  `₱`  Philippine Peso  `2`  `100` (centavos) 
 `USD`  `$`  US Dollar  `2`  `100` 
 `EUR`  `€`  Euro  `2`  `100` 
 `SGD`  `S$`  Singapore Dollar  `2`  `100` 
 `AUD`  `A$`  Australian Dollar  `2`  `100` 
 `JPY`  `¥`  Japanese Yen  `0`  `1` (whole yen) 
 `KRW`  `₩`  South Korean Won  `0`  `1` (whole won) 

 `parseMajorToMinor(input string  number, currencyCode CurrencyCode) number` Strips commasspaces, parses purely with string splitting (no floating-point multiplication like `parseFloat(x)  100`), rejects non-numericnegativeexcess-decimal inputs, and returns a safe integer.
 `formatMinor(minor number, currencyCode CurrencyCode, options { signed boolean; compactWhole boolean }) string`
   Formats with thousands separators and proper currency symbol, using typographic minus `−` (`u2212`) for negative values and `+` when `signed true` and `minor  0`.
   When `compactWhole true` (dense mobile Members table), drops `.00` only if `decimals === 2 && minor % 100 === 0`.

### Timezone-Safe Dates (`srclibdates.ts`)
 Never pass raw `YYYY-MM-DD` strings to `new Date(str)` for display formatting (prevents UTC offset shifting by 1 day in UTC+8PST or US timezones).
 Parse `year`, `month`, `day` via string split and format labels (`Sun, Dec 20, 2026`, `Dec 20, 2026`, `Today``currentLocalDateISO()`).

### Deterministic Split Calculator (`calculateExpenseSplits`)
Inputs `totalMinor`, `splitType` (`'equal'  'selected'  'custom'`), `members` (`Array{ id, sort_order }`), `selectedMemberIds`, `customShares`.
 Sort participating members deterministically by `(sort_order asc, id asc)`.
 `'equal'` All outing members participate (must have = 1 member).
 `'selected'` Only unique valid IDs in `selectedMemberIds` (must have = 1 member).
 Remainder distribution for `'equal'`  `'selected'`
   `base = Math.floor(totalMinor  n)`
   `remainder = totalMinor - base  n`
   First `remainder` sorted members receive `base + 1`; remaining receive `base`.
   Invariant `sum(share_cents) === totalMinor`.
 `'custom'` Validate every included value is a non-negative safe integer, all member IDs exist in the outing, and `sum(customShares) === totalMinor`. Throw descriptive error on mismatch. Filter out zero shares or store zero shares consistently (recommended store only ` 0` OR store all entered rows with `= 0`; keeping ` 0` keeps split tables clean, or keeping all outing members in `custom` explicitly—pick one convention and enforce in both RPC and UI; recommended store only rows with `share_cents  0` for SelectedCustom so `excl. Paolo` and expanded split tables stay clean, while validating `sum === totalMinor`).

### Ledger Formulas & Accounting Invariant (`computeOutingLedger`)
For every outing snapshot
 `totalPooledCents = sum(contributions.amount_cents)`
 `totalSpentFromPotCents = sum(expenses where paid_by_member_id === null)`
 `totalOutOfPocketCents = sum(expenses where paid_by_member_id !== null)`
 `totalTripCostCents = totalSpentFromPotCents + totalOutOfPocketCents`
 `potCashRemainingCents = totalPooledCents - totalSpentFromPotCents`
 Per member `m`
   `contributedCents = sum(contributions for m)`
   `outOfPocketPaidCents = sum(expenses where paid_by_member_id === m)`
   `totalShareCents = sum(expense_splits for m)`
   `netBalanceCents = (contributedCents + outOfPocketPaidCents) - totalShareCents`
 Global Accounting Invariant
  $$sum_{m} text{netBalanceCents}_m = text{potCashRemainingCents}$$
  (Holds whenever every expense has `sum(expense_splits) === expense.amount_cents`.)
 `isSettled` badge rule (Dashboard) `true` only when `(contributions.length  0  expenses.length  0) && potCashRemainingCents === 0 && memberStandings.every(m = m.netBalanceCents === 0)`.

### Two-Phase Minimum-Transfer Settlement Algorithm
1. Split members into
    `debtors` `netBalanceCents  0`, sorted descending by `abs(netBalanceCents)`, tie-broken by `(sort_order, id)`.
    `creditors` `netBalanceCents  0`, sorted descending by `netBalanceCents`, tie-broken by `(sort_order, id)`.
2. Phase 1 — Direct Transfers (`type 'direct'`) Greedily match largest remaining debtor to largest remaining creditor for `min(debt, credit)` until either list is exhausted.
3. Phase 2 — Pot Reconciliation (`type 'refund'` or `'repay_pot'`)
    If `potCashRemainingCents  0` remaining `creditors` receive `Pot → Member` refunds (`type 'refund'`), summing to `potCashRemainingCents`.
    If `potCashRemainingCents  0` (pot overspent) remaining `debtors` pay `Member → Pot` (`type 'repay_pot'`), summing to `abs(potCashRemainingCents)`.
    Edge case check if `potCashRemainingCents === 0`, both lists drain to `0` in Phase 1.

### Canonical Unit Test Fixture (`Moalboal Weekend`, PHP)
 Members (sort order 0–4) Carla, Kevin, Bea, Marco, Paolo
 Contributions (5)
   `2026-12-17` Carla · GCash · `₱3,000.00`
   `2026-12-17` Kevin · GCash · `₱3,000.00`
   `2026-12-18` Bea · Bank Transfer · `₱3,000.00`
   `2026-12-18` Marco · Cash · `₱3,000.00`
   `2026-12-19` Paolo · Maya · `₱2,000.00`
 Expenses (4)
   `2026-12-19` Beachfront Resort · Pot · Equal (5) · `₱6,500.00` (`₱1,300` each)
   `2026-12-19` Van Rental (Round-trip) · Carla (OOP) · Equal (5) · `₱2,000.00` (`₱400` each)
   `2026-12-20` Sardine Run & Gear · Pot · Selected (Carla, Kevin, Bea, Marco) · `₱2,000.00` (`₱500` each)
   `2026-12-20` Seafood Dinner · Kevin (OOP) · Custom (`Carla 300`, `Kevin 500`, `Bea 300`, `Marco 400`, `Paolo 500`) · `₱2,000.00`
 Expected Totals Pooled `1400000` · Spent from Pot `850000` · Out-of-Pocket `400000` · Total Trip Cost `1250000` · Pot Cash Remaining `550000`
 Expected Standings
   Carla In `3000`, Out `2000`, Share `2500`, Net `+2500`
   Kevin In `3000`, Out `2000`, Share `2700`, Net `+2300`
   Bea In `3000`, Out `0`, Share `2500`, Net `+500`
   Marco In `3000`, Out `0`, Share `2600`, Net `+400`
   Paolo In `2000`, Out `0`, Share `2200`, Net `-200`
 Expected Settlements
   Direct `Paolo → Carla` `₱200.00`
   Refunds `Pot → Carla` `₱2,300.00`, `Pot → Kevin` `₱2,300.00`, `Pot → Bea` `₱500.00`, `Pot → Marco` `₱400.00` (sum `₱5,500.00`)

---

## 8. Key Interactive UI Requirements

 Dynamic Member Roster Inline input (`Add friend's name…` + `Add` button or Enter). Clicking a member row on admin Overview opens a small inline renameremove popoverdialog (or `Edit`  `Remove`). Changes immediately revalidate and update Contribution selectors, Expense payer selectors, Split checklists, and Standings tables.
 AddEdit Contribution (`ContributionModal`)
   Member dropdown (with current standing helper line e.g., `In ₱2,000.00 · Share ₱2,200.00 · Owes ₱200.00` or green `Refund ₱500.00`  `Settled`).
   Conditional `Fill owed (₱X.XX)` action shown only when the selected member has `netBalanceCents  0`.
   Hero amount input (`inputMode=decimal`, currency symbol prefix).
   `AccountCombobox` payment method (`src/lib/account-catalog.ts` searchable Philippine account catalog with custom `Use "…"` fallback; `Bank Transfer` displays as `Bank` in summaries) and required `Destination` `AccountCombobox` (`Where funds are held`).
   Date input (default today local `YYYY-MM-DD`) and optional Note.
   Live Impact Preview Strip showing `Pot cash after save ₱A → ₱B`, updated member standing (`Settled`, `Refund ₱X`, or `Owes ₱X`), and flow summary (`Via GCash → Held in BPI` or `Via GCash` when destination is empty). In Edit mode, subtract the previous contribution's amount from the baseline before adding the edited amount.
 AddEdit Expense (`ExpenseModal`)
   Requires = 1 member in the outing; if empty, show friendly prompt directing user to add a member first.
   Hero amount input (`inputMode=decimal`), Title, Category select, Date input.
   Paid by toggle `Central Pot` (`paid_by_member_id = null`) vs. `Member (Out-of-Pocket)` with member dropdown + inline Storm Indigo helper (`Name will be credited for reimbursement.`).
   Split rule 3-way segmented control
     `Equal (All)` — live per-person preview (handles odd centavos deterministically).
     `Selected` — checkboxes with `Select all  Clear` + live per-person share preview; disables Save if 0 checked.
     `Custom` — compact single-line rows with `inputMode=decimal` numeric input per member + `Split evenly` helper button + live Validation Summary Bar (`#E2F0EC` green check when remaining `=== 0`; `#F7E8EC` Berry warning showing `₱X.XX left` or `Over by ₱X.XX` when `!== 0`). Disables `Save Expense` until remaining `=== 0`.
   Optional Note field. Saves atomically via `save_expense_with_splits`.
 Unified Ledger (`LedgerView`)
   Search (case-insensitive across title, member name, payment method, contribution destination/bank, category, note; placeholder `Search entries or banks...`).
   Member filter dropdown (`All members` or specific member — matches contributions by that member, expenses paid out-of-pocket by that member, or expenses where that member has a split share).
   Type pills (`All (N)`, `Expenses (N)`, `In (N)` — or `Contributions (N)` on desktop).
   Single-line micro summary showing filtered count, filtered `in`, and filtered `spent`.
   Date-grouped subheaders (`SUN, DEC 20, 2026`), `44px`-min rows with wrapping `ENTRY`/`SOURCE`/`TYPE` cells (`ENTRY  SOURCE  AMOUNT + chevron` on mobile `26/21/25/28%`; `Date  Entry  Source  Type  Split  Amount  Actions` on desktop). Contribution `SOURCE` renders a compact two-line stack (`GCash` over `→ BPI`).
   Tap row to expand flush `#F8FAFC` detail drawer
     For Expense categorysplit metadata, optional note, crisp 2-column `MEMBER  SHARE` mini table (`34px` single-line rows), dashed receipt divider with `Split sum`, and (admin only) `Edit`  `Delete` text buttons.
     For Contribution a bordered detail card (`Payment method (How it was sent)`, `Destination (Held in)` with `Unspecified` fallback, `Date`, `Note`), dashed footer flow summary (`Via GCash → Held in BPI`), and (admin mobile drawer) `Edit`  `Delete` text buttons.
 Clipboard Copy Use `navigator.clipboard.writeText(url)` with a silent textarea fallback for restricted chat-app WebViews, plus `sonner` toast feedback (`Share link copied`).
 Empty States Clean, concise guidance (no giant cartoon illustrations)
   Empty Dashboard `No outings yet` + `+ New outing` button.
   Empty Outing (0 members) inline add-member prompt above cards; disable `+ Contribution`  `+ Expense` or explain `Add at least one friend first`.
   Empty Ledger  0 search hits `No matching entries` + `Clear filters`.
 Error Handling Surface server-action errors clearly via inline form errors or `sonner` toasts; avoid silent zero-balance fallbacks when a database query fails.

---

## 9. Security, Privacy & Edge-Case Checklist

 Zero Admin Leaks on `s[token]` `srcapps[token]page.tsx` and `PublicOutingView.tsx` must not import `outings[id]actions.ts`, `dashboardactions.ts`, or render `Edit`  `Delete`  `Add`  `Regenerate`  `Archive` controls.
 No `owner_id` Exposure `get_public_outing_by_token` strips `owner_id` from the returned JSON.
 Unguessable Tokens `share_token` uses 16 cryptographically random bytes encoded as 32-char lowercase hex (128 bits of entropy). Truncated display shows `sa94f…e21c` while Copy copies the full URL (`${origin}s${share_token}`).
 Server-Action Auth Verification Every Server Action calls `supabase.auth.getUser()` (never trust client-supplied `owner_id` or `getSession()` alone for mutations), requires `user.email_confirmed_at` via `isConfirmedUser()` (`srclibauthrequireConfirmedUser.ts`), and validates inputs server-side via `srclibvalidation.ts` in addition to PostgreSQL constraintsRLS. Confirmation enforcement is app-level by design: RLS in `0001_initial_schema.sql` gates on `auth.uid()`/ownership only and never checks `email_confirmed_at`, so `isConfirmedUser()` is the sole barrier for unconfirmed sessions.
 Email/Password Signup (Supabase Auth OTP) `/signup` collects full name, email, password, and confirmation, then calls `supabase.auth.signUp()` directly with `options.data.full_name` when a name is provided; Supabase Auth creates the `auth.users` row immediately (unconfirmed) and emails a 6-digit OTP via Supabase Custom SMTP. `/auth/verify-email-otp` verifies with `supabase.auth.verifyOtp({ email, token, type: "signup" })` and resends with `supabase.auth.resend({ type: "signup", email })`. Trade-off: unlike the previous deferred flow, an unconfirmed `auth.users` row exists before OTP entry — acceptable because `isConfirmedUser()` blocks all mutations/pages until `email_confirmed_at` is set. Required Supabase Dashboard settings: `Confirm email` enabled, `Email OTP length` = `6`, and `{{ .Token }}` templates configured for both `Confirm signup` and `Reset password`. Inactive deferred-signup artifacts retained pending optional post-E2E cleanup: `/api/auth/signup/*` routes, `src/lib/supabase/admin.ts`, `src/lib/auth/signupCrypto.ts`, `src/lib/auth/signupEmail.ts`, `isDeferredSignupConfigured`, their route/crypto tests, and untracked migrations `0002_pending_signups.sql` / `0003_single_form_deferred_signup.sql`. Unconfirmed sessions are redirected from protected pages to `login?error=email_not_confirmed`.
 Open-Redirect Protection `authcallback` accepts `next` only if it starts with `` and not ``.
 Safe Minor-Unit Parsing Handle huge numbers gracefully without JS `Number` overflow; cap per-entry amount at a sensible ceiling (e.g., `999_999_999` minor units for `JPY``KRW` or `999_999_999_99` cents).
 Revalidation Every mutation calls `revalidatePath('dashboard')`, `revalidatePath('outings[id]')`, and `revalidatePath('s[token]')` so public viewers see updated figures immediately on refreshload. Set `export const dynamic = 'force-dynamic'` (or `revalidate = 0`) on `s[token]page.tsx` so Next.js does not serve stale cached trip balances.

---

## 10. Verification Plan

### Automated Unit Tests (`testsledger.test.ts` — run via `npm test`)
1. `parseMajorToMinor` & `formatMinor` whole pesos, centavos (`1250.50 - 125050`), commas, invalid inputs, signed formatting, `compactWhole`, zero-decimal `JPY``KRW`.
2. Odd-centavo equal split (`₱100.00` split 3 ways - `3334`, `3333`, `3333` deterministically sorted).
3. Selected-member split excluding non-participants.
4. Custom split validation (valid sum, under-allocated error, over-allocated error, negative value error).
5. Full Moalboal Weekend fixture verifying every single total, standing, and settlement transfer.
6. Edge cases `potCashRemaining === 0` (`isSettled` true only when all net balances are 0), empty outing (`isSettled` false), overspent pot (`potCashRemaining  0` generating `repay_pot` transfers), accounting invariant `sum(netBalanceCents) === potCashRemainingCents` across all cases.

### Static & Build Gates
 `npx tsc --noEmit` (exit 0)
 `npm test` (all pass)
 `npm run lint` (0 errors)
 `npm run build` (exit 0)

### Manual E2E  Browser Verification Checklist (Post-Supabase Setup)
1. Sign up with EmailPassword and sign in with Google OAuth; confirm redirect to `dashboard`.
2. Create an outing in `PHP` with starting members and one in `SGD` with no starting members.
3. Add contributions and hybrid expenses (`Equal`, `Selected`, `Custom`; `Pot` and `Out-of-Pocket`); confirm Overview, Ledger, and Suggested Settlements match hand-calculated totals.
4. Attempt to delete a member who has transactions; verify warning blocks deletion.
5. Delete an outing that contains members, contributions, and expenses; verify clean cascade via `delete_outing_safe`.
6. Open `s[share_token]` in an Incognito  Private browser (no cookies) on both `390px` mobile and `1440px` desktop confirm live data renders, zero edit controls appear, tapping a member filters the Ledger, and NetworkDevTools shows only the RPC read call.
7. Regenerate the share link and reload the old URL in Incognito confirm `not-found` screen appears while the new URL loads cleanly.
8. Check horizontal alignment of every table at `390px` — zero wrapped lines, zero orphaned indicator dots, zero obscured rows beneath the sticky mobile action bar.

---

## 11. Recommended Autonomous Execution Order

Build sequentially and verify `npx tsc --noEmit` after each phase (plus `npm test` from Phase 3 onward)

1. Phase 1 — Foundation Scaffold Next.js + Tailwind + shadcnui + Supabase clients + `srcmiddleware.ts` (or `srcproxy.ts`) + Glacier Pass tokens + fonts + `PoolnoteLogo`.
2. Phase 2 — Schema & Types Write `supabasemigrations0001_initial_schema.sql` and `srctypesdatabase.ts`.
3. Phase 3 — Pure Logic & Tests Implement `srclibcurrency.ts`, `srclibdates.ts`, `srclibavatars.ts`, `srclibvalidation.ts`, `srclibledger.ts`, and `testsledger.test.ts`. Run `npm test`.
4. Phase 4 — Public Entry, Auth & Dashboard Build ``, `login`, `authcallback`, `authupdate-password`, `dashboard`, and `OutingFormModal`.
5. Phase 5 — Admin Outing Workspace Build `outings[id]` with `TicketMasthead`, `TripCostCard`, `FundLocationsCard`, `AccountCombobox`, `MemberStandingsTable`, `SettlementsTable`, `LedgerView`, `ContributionModal`, `ExpenseModal`, and `OutingSettingsModal` (mobile Sheet + tabs, desktop Dialog + 2-column).
6. Phase 6 — Public Read-Only View & Final Audit Build `s[token]` + `not-found.tsx` + `generateMetadata`. Audit for zero mutation imports in `s[token]`. Run `npx tsc --noEmit`, `npm test`, `npm run lint`, and `npm run build`, then report exact results plus the manual Supabase setup checklist (run migration SQL, enable Google OAuth & configure callback URL `SITE_URLauthcallback`, fill `.env.local`, deploy to Vercel).