# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Tool Orchestration (always-on, all skills + MCPs)

The user does not want to remember which tool does what. When their request matches any trigger below, automatically reach for the matching tool — do not wait to be asked.

### 1. UI / Design / Build requests
Triggers: *build, design, create, mock, prototype, redesign, upgrade, make a page/component/screen/dashboard/modal/form/chart/animation, "make it pretty", style suggestions, color palette, font pairing, review this design*.

**Run ALL five tools in this order on every UI/build/design request — each adds something the next can't, and using them together is what produces the multi-million-dollar-looking result. Do NOT skip steps just because the request seems small.**

#### Unified design chain

1. **`ui-ux-pro-max:ui-ux-pro-max`** (skill) — **strategic design intelligence.** Pick the niche-matched palette, typography pairing, spacing/shadow tokens, UX guidelines, and (for whole-site builds) which of the 6 presets to use: HUD (tech/AI), Appetite (restaurant), Sovereign (real estate / luxury), Clean Lift (SaaS), Cover Story (fashion/editorial), Breath (wellness). This step produces the **system of record** that every later step pulls from.

2. **`stitch` MCP** (remote `stitch.googleapis.com/mcp`) — **screen mockups & wireframes.** Generate layout proofs for all key screens (or the single screen for component work). Stitch gives you a high-fidelity visual reference of the structure before any code is written. Run it even on component-level work — a single-component mockup catches layout issues you'd otherwise hit at integration time.

3. **`huashu-design`** (skill) — **high-fidelity animated HTML prototype + design-direction critique.** Take the palette from step 1 + the mockup from step 2 and produce an interactive HTML/CSS/JS prototype with motion. Run its **design-direction consultant mode** to get 2–3 variant proposals; then run its **5-dimension expert review** (philosophy / hierarchy / detail / function / innovation, each scored /10 with a fix list) on the chosen variant. Outputs sandboxed to `prototypes/`. Snyk flagged Medium Risk — keep it scoped to `prototypes/`, never let it touch source.

4. **`3d-scroll-website`** (skill, DeviniLabs) — **production Next.js scaffold + frame-sequence engine.** Take the validated prototype from step 3 and build the actual deployed product: Next.js 16 + React 19 + Tailwind v4 scaffold, frame-sequence canvas, Lenis smooth scroll, Framer Motion reveals, cursor-reactive UI, niche preset applied, $0 AI frame generation (Kling/Hailuo/Luma free tiers + start-end frame technique), free stock libraries (Pexels/Mixkit/Unsplash), R3F escape hatch for real interactive 3D, shader backgrounds, Vercel deploy. **This is the main code-emission step for whole sites.** For component-only work inside an existing app, consult this skill for animation patterns and scroll math, but do not scaffold a new project.

5. **`magic` MCP** (21st.dev) — **production TSX components for the gaps.** Generate any specific component the previous step doesn't ship by default — custom widgets, charts, forms, modals, niche-specific UI bits, or single components being added to an existing app like KiyuMart. Magic is the last-mile "give me this exact piece in TSX matching the chosen style" tool.

#### Why all five — and why this order
- **1 sets the system** so steps 2-5 don't drift into incoherent style.
- **2 proves the layout** before motion / code is committed.
- **3 prototypes the soul of the design** — this is where the "multi-million-dollar feel" comes from (timing, easing, micro-interactions). Skipping it makes the final product look correct but feel cheap.
- **4 ships the production architecture** (scaffold, canvas engine, smooth scroll, deploy). This is the heavy lifting.
- **5 fills component-level gaps** that 4 doesn't cover.

Order matters: each step consumes the prior step's output as constraints. Skipping step 3 means step 4 builds without a motion brief; skipping step 1 means every later step makes its own style decisions and they conflict.

#### Integration into existing KiyuMart code
Integration is **only** with explicit "Upgrade [Module Name]" command per Phase 0. Default to new files / new paths; never overwrite production code without authorization.

If the request is ambiguous, run step 1 only and present 2–3 directions before continuing through 2-5.

### 2. Code review / quality
- **`review`** (skill) — when user asks to review a PR, branch, or pending changes.
- **`security-review`** (skill) — when user asks for a security audit of pending changes on the current branch.
- **`simplify`** (skill) — when user asks to clean up, simplify, refactor for clarity, or "review for reuse/efficiency" on changed code.

### 3. Claude Code configuration / harness
- **`update-config`** (skill) — for any settings.json change: permissions ("allow X"), env vars, hooks ("from now on when X", "every time X", "before/after X"). Memory cannot fulfill automated behaviors — hooks can.
- **`keybindings-help`** (skill) — when user wants to rebind keys, add chords, change submit key, or modify `~/.claude/keybindings.json`.
- **`fewer-permission-prompts`** (skill) — scan transcripts for common allow-listable tool calls and write to `.claude/settings.json`.
- **`init`** (skill) — when user asks to initialize a fresh `CLAUDE.md` in a new project.

### 4. Recurring / scheduled work
- **`loop`** (skill) — recurring task on an interval ("check the deploy every 5 minutes", "keep running /babysit-prs"). Not for one-off polling.
- **`schedule`** (skill) — cron-based remote agents / routines, including "run this once at 3 pm tomorrow".

### 5. Tool-building
- **`skill-creator`** (skill) — when user wants to create, edit, optimize, or improve a Claude Code skill from scratch.
- **`pinokio`** (skill) — when user wants to discover, launch, or use apps and tools for the current task.

### 6. Claude API / Anthropic SDK code
- **`claude-api`** (skill) — TRIGGER automatically when: file imports `anthropic` / `@anthropic-ai/sdk`, user asks about Claude API, Anthropic SDK, Managed Agents, prompt caching, thinking, tool use, batch, files, citations, compaction, memory; or migrating between Claude model versions. SKIP if file imports `openai`/other-provider SDK.

### Cross-cutting guardrails (apply to every tool)
- **Phase 0 from `godmode_architect_rules.md`** — never rewrite/refactor/delete existing code unless user explicitly says "Upgrade [Module Name]". Default stance is enhance and extend.
- **Tier 1/2/3 performance rules** apply to every visual artifact — auto-downgrade if FPS < 55, CSS fallback required.
- **Phase 2 aesthetic bar** — every UI output must pass the "Awwwards / Fortune 500" sniff test.
- **3D/AR hard-disabled for food vendors** regardless of toggle.
- **Currency: GHS only. Language: English only.**
- **Don't commit `.env`, credentials, or secrets.**

### Quick-reference table (ALL installed tools)

| Trigger phrase | Tool | Type | Scope |
|---|---|---|---|
| any UI / design / build / website / component request | `ui-ux-pro-max` → `stitch` → `huashu-design` → `3d-scroll-website` → `magic` (run ALL in order) | skill + MCP chain | global |
| review code / PR | `review` | skill | global |
| security audit branch | `security-review` | skill | global |
| simplify / refactor for clarity | `simplify` | skill | global |
| change settings / hooks | `update-config` | skill | global |
| customize keyboard | `keybindings-help` | skill | global |
| reduce permission prompts | `fewer-permission-prompts` | skill | global |
| init new CLAUDE.md | `init` | skill | global |
| recurring task | `loop` | skill | global |
| cron / scheduled agent | `schedule` | skill | global |
| build a skill | `skill-creator` | skill | global |
| launch app | `pinokio` | skill | global |
| Claude API / SDK work | `claude-api` | skill | global |

## Commands

```bash
# Development (start backend on :5000, frontend dev server on :5173 with /api proxy)
npm run dev:backend        # Express server with tsx watch
npm run dev:frontend       # Vite dev server

# Production build
npm run build              # vite build + esbuild server/index.ts → dist/server.mjs
npm run start              # node dist/server.mjs

# Type checking (no emit)
npm run typecheck

# Tests
npm run test:e2e           # Playwright end-to-end
npm run test:unit          # Unit tests via tsx
npm run test:integration   # Paystack integration test only

# DB migrations (Drizzle Kit)
npx drizzle-kit generate   # Generate migration SQL from schema changes
npx drizzle-kit migrate    # Apply pending migrations to DB

# Platform audit
npm run audit:platform

# Dev data: populate every storeType with stores + categories + ≥10 products
npm run seed:dev                  # idempotent — re-run safely
npm run wipe:dev                  # dry-run summary, nothing deleted
npm run wipe:dev -- --confirm     # actually delete dev-seeded data
npm run wipe:dev -- --confirm --orders   # also clear seed-order rows
```

### Dev data seeding & wipe (production-launch-safe)
- `scripts/seed-dev-data.ts` creates one approved seller (`seller.<storetype>@dev.kiyumart.local`, password `DevSeed123!`) per storeType, attaches a store, upserts category rows, and inserts ≥10 realistic products per (store × category). Restaurant cuisines (Pizza, Sushi, etc.) include per-category `productFieldsConfig` and modifier groups (size, protein, spice). Idempotent — products are matched by `(sellerId, name)` so re-running only fills gaps.
- Every seeded row is tagged with `devSeed: true` in JSON columns (`users.storeTypeMetadata`, `stores.storeTypeMetadata`, `products.dynamicFields`) and seller emails live exclusively on `@dev.kiyumart.local`.
- `scripts/wipe-dev-data.ts` removes only those marked rows. **Preserves:** `platform_settings`, `hero_banners`, `delivery_zones`, super admin, all real users, and any category that has at least one non-seeded product attached. Categories created exclusively for seeded products are dropped. Orders are preserved by default — pass `--orders` to clear seed-order rows too. The script is dry-run unless you pass `--confirm`.

## Architecture

This is a **multi-vendor e-commerce + last-mile delivery platform** (KiyuMart). Currency: GHS only.

### Stack
- **Frontend:** React 18 + TypeScript, Vite, Wouter (routing), TanStack Query, Zustand, Radix UI / shadcn, Tailwind CSS, Framer Motion, Socket.IO client
- **Backend:** Express 4 + TypeScript (ESM), Socket.IO, Drizzle ORM, Neon PostgreSQL
- **Payments:** Paystack — **inline popup is primary** (never redirect as default flow)
- **Media:** Cloudinary uploads
- **Email:** Nodemailer
- **Real-time:** Socket.IO (users join personal room by their `id` for targeted events)
- **PWA:** vite-plugin-pwa with workbox caching
- **Calls:** WebRTC offers and ICE candidates are persisted through the 90-second ring window. Background ringing requires Web Push enabled per device; iOS requires KiyuMart installed to the Home Screen.

### Repository layout

```
client/src/
  App.tsx          # All routes (Wouter) + all context providers; ~50 lazy-loaded pages
  pages/           # One file per role-specific page (~88 total)
  components/      # UI primitives + layout (DashboardLayout, Header, etc.)
  contexts/        # AuthProvider, NotificationProvider, LanguageProvider, JitsiCallProvider
  hooks/           # Custom React hooks
  lib/             # queryClient, auth.ts helpers

server/
  index.ts         # App bootstrap: middleware, routes, background workers, schema self-heal
  routes.ts        # ALL ~300 API endpoints (~21,750 lines — single file)
  storage.ts       # ALL DB access methods (~5,186 lines — single file, Drizzle queries)
  auth.ts          # JWT generation/verification, requireAuth/requireRole middleware
  payments.ts      # Paystack webhook processing (processPaystackChargeSuccess)
  paystack.ts      # Paystack API wrapper
  socketManager.ts # Socket.IO setup and real-time event emission
  workers/         # Background jobs: payout, promotional expiry, order-auto-cancel, notification-reminder
  services/        # Business logic: orderStateMachine, messageDelivery, supportMessaging,
                   #   chatPermission, jitsiMeet, presence, riderRiskEngine, referral

shared/
  schema.ts        # Drizzle table definitions + Zod schemas (42 tables, 16 enums)
  storeTypes.ts    # Shared TypeScript types

db/index.ts        # Drizzle + Neon/pg connection (auto-detects serverless vs standard)
migrations/        # SQL migration files generated by drizzle-kit
```

### User roles
Seven roles: `super_admin`, `admin`, `seller`, `buyer`, `rider`, `pickup_agent`, `agent`. The `super_admin` bypasses all role-feature gates. Per-user capability overrides live in the `roleFeatures` JSONB column.

### Auth
JWT stored in cookie or `Authorization` header. `requireAuth` → `requireRole` → `requirePermission` middleware chain in `server/auth.ts`. Tokens expire in 7 days, signed with `SESSION_SECRET`.

### Database
Drizzle ORM against Neon serverless PostgreSQL. Schema lives entirely in `shared/schema.ts`. All query logic lives in `server/storage.ts` — never write Drizzle queries directly in routes. DB connection auto-selects Neon WebSocket driver vs standard `pg` pool based on `DATABASE_URL`/`DB_DRIVER` env.

### Order state machine
Canonical flow: `pending → processing → packaged → ready → [mode-dependent] → completed`

Two modes controlled by `platform_settings.isExternalRiderSystemEnabled`:
- **Internal rider mode** (`false`): adds `searching_rider → assigned → rider_arrived → picked_up → in_transit → en_route → delivered`
- **External delivery mode** (`true`): adds `external_dispatch_arranged`; rider matching is skipped

State transitions live in `server/services/orderStateMachine.ts`.

### Rider mode UI gating
Every page that shows rider-specific UI **must** gate it behind `isExternalRiderSystemEnabled === false`. The frontend pattern is:

```tsx
const { platformSettings } = usePlatformSettings();
const showInternalRiderFeatures = !platformSettings?.isExternalRiderSystemEnabled;
```

Route-level guards in `App.tsx`: `withExternalRiderRouteGuard` (hides rider routes), `withAdminExternalRiderFeatureGuard` (hides admin rider management).

### Payments
- **Primary flow:** Paystack inline popup (`@paystack/inline-js`). Never use `authorization_url` redirect as the default path.
- **Webhook:** `/api/webhooks/paystack` (single endpoint). Idempotency guard returns 200 immediately if `idemp.used === true && idemp.usedAt` is set.
- Multi-vendor checkout uses `getOrdersByCheckoutSession()` (not a full table scan).

### Background workers (server/workers/)
Four workers start at server boot:
1. **Payout processor** — transfers commissions to seller/rider wallets
2. **Promotional expiry** — marks expired promotions inactive
3. **Order auto-cancel** — cancels unpaid orders after timeout
4. **Notification reminder** — sends payment reminders

### Social Commerce ("Magic Link") system
- Each product has a `slug` column (`shared/schema.ts`). Slug is auto-generated on product creation in `server/routes.ts` via `generateProductSlug()`. For older products with no slug, sellers can generate one on-demand via `POST /api/products/:id/generate-slug` — a "Generate Link" button in the share dialog.
- Route `/p/:slug` → `client/src/pages/SocialProductPage.tsx` — minimalist page with no global header/footer, inline Paystack pay button, modifier selector. Optimised for Instagram "link in bio."
- Backend endpoint: `GET /api/p/:slug` returns product + store + modifiers. Checkout: `POST /api/orders/social-checkout` (uses `deliveryMethod: "rider"`).
- **Cart Links:** sellers generate multi-item pre-filled cart URLs via `POST /api/seller/cart-links`. Public checkout at `/cart/:token` (`client/src/pages/CartLinkCheckout.tsx`). Backend: `GET /api/cart-links/:token`, `POST /api/orders/cart-checkout`. Cart links expire after 48h. `cart_links` table in `shared/schema.ts`. Commissions and processing fees apply.
- **No seller→buyer WhatsApp direct chat.** The `whatsappNumber` field was removed from seller settings and product share dialogs to keep transactions on-platform.

### Platform branding & PWA icon system
- `platformSettings` has `logoLight`, `logoDark`, `favicon` columns (added to `shared/schema.ts` and to `server/index.ts` self-heal migrations).
- `GET /api/public/platform-settings` exposes these to all users without auth.
- `usePlatformSettings` hook in `client/src/hooks/usePlatformSettings.ts` provides `logo`, `logoLight`, `logoDark`, `favicon`, `primaryColor`.
- `Logo.tsx` uses `usePlatformSettings()` to override bundled assets.
- `FaviconInjector` component in `App.tsx` updates all `<link rel="icon">` and `<link rel="apple-touch-icon">` tags when `favicon` changes.
- `GET /api/public/app-manifest` serves a dynamic `manifest.json` with DB-stored icon and color. `client/index.html` points to this endpoint (not a static file).

### Bolt Food experience (restaurants & local vendors)
A dedicated mobile food ordering surface lives alongside the e-commerce flows.
Active when a store has `businessType` of `local_vendor` / `restaurant`, OR
`storeType` of `food_beverages` / `restaurant`, OR `merchantCategory === QUICK_EATS`
(`isFoodVendorStore` in `client/src/lib/foodVendors.ts` is the single source of truth).

- **Discovery:** `client/src/pages/mobile/MobileAllVendors.tsx` at `/mobile/vendors` (also `/vendors` on mobile). Sticky DELIVER TO header, debounced search, sub-tab pills, cuisine chips from food-scoped categories, super-admin banner, top picks rail, vertical store cards.
- **Restaurant detail:** `client/src/pages/mobile/MobileFoodStorePage.tsx` — lazy-rendered by `SellerStorePage.tsx` when `isMobile && isFoodVendorStore(store)`. Sticky scroll-spy category tabs + Bolt-style menu rows.
- **Food item detail:** `client/src/pages/mobile/MobileFoodDetail.tsx` — routed via `MobileProductDecider` in `App.tsx`. Modifier groups from `product_modifiers`, sticky live-priced Add to cart CTA.
- **Order tracking:** `client/src/pages/mobile/MobileFoodOrderTracking.tsx` — `OrderTracking.tsx` branches to it for mobile single-order views when the store is food. Vertical timeline + rider card + payment summary.
- **Live quote API:** `GET /api/stores/quotes?ids=&lat=&lon=&city=&region=` returns per-store `prepMins / etaLowMins / etaHighMins / deliveryFee (from delivery_zones) / minOrderAmount / distanceKm / totalSold`. Use this rather than hardcoding.
- **Schema additions:** `stores.prepTimeMins`, `stores.minOrderAmount`, `hero_banners.placement` + `theme_color`, `categories.productFieldsConfig`, `platform_settings.enable_3d_ar`.
- **Separation invariants:** Homepage banners (`placement=home`) never appear on the food page; food banners (`placement=food_vendors`) never appear on the homepage. Food-scoped categories never appear in the generic Shop by Category surface. 3D/AR is hard-disabled for food vendors regardless of `platform_settings.enable_3d_ar`.
- **Admin surfaces:** AdminHeroBanners has Homepage / Restaurants & Local Vendors tabs. AdminCategoryManager has Stores / Restaurants & Local Vendors / Pending tabs with a "Seed default cuisines" button and a per-cuisine field builder. `/admin/food-products` (`AdminFoodProducts.tsx`) lists food items only; `/admin/products` excludes them and links to the food page.
- **Variant section** in `SellerProducts.tsx` is hidden for `food_beverages` AND `restaurant` storeTypes — sellers use `product_modifiers` instead.

### Merchant categories & store personas
Stores have a `merchantCategory` text column (values: `QUICK_EATS`, `HEALTH_ESSENTIALS`, `RETAIL_BOUTIQUE`, `GENERAL_PROVISIONS`). This is separate from `storeType` in `shared/storeTypes.ts` (which drives adaptive product fields).

- `shared/storeTypes.ts` → `STORE_TYPE_PRODUCT_CONFIG` maps each `storeType` to a set of dynamic product fields rendered in `SellerProducts.tsx` via `DynamicFieldRenderer`.
- `food_beverages` has a `prepTime` (Preparation Time) field.
- `health_wellness` has `barcode` (Barcode/UPC) and `prescriptionRequired` fields.
- Merchants set `merchantCategory` in `SellerSettings.tsx`; admins/super-admins can also set it per-store in `StoreDetailsPage.tsx`.

### Product modifiers
`product_modifiers` table (`shared/schema.ts:446`) stores food add-ons for `QUICK_EATS` stores. API routes: `GET/POST /api/products/:id/modifiers`, `PATCH/DELETE /api/products/:id/modifiers/:modId`. Modifiers are rendered in `SocialProductPage` and `ProductDetails`.

### Store white-labeling / branding
Stores have a `brandingConfig` JSONB column (`primaryColor`, `accentColor`, `logoOverride`, `coverImage`, `tagline`). Applied:
- **SocialProductPage** — brand color on Pay Now button + price display.
- **SellerStorePage** (buyer-facing `/sellers/:id`) — CSS variables `--store-brand-primary` / `--store-brand-accent` injected into `document.documentElement`, brand color applied to banner fallback and avatar, tagline displayed.
- **SellerSettings branding card** — live preview panel (cover banner, avatar with primary color, sample product card) + native `<input type="color">` pickers synced with hex text inputs for primary and accent colors.
- **Admin/super-admin** can edit branding per store in `StoreDetailsPage.tsx`.

### Seller support chat (SellerMessages.tsx)
- Sellers chat with the KiyuMart support team (admins + agents) via `/seller/messages`.
- When a seller sends a message, the backend creates **one DB record per support staff member** (broadcast pattern) so all agents see the conversation. The `GET /api/messages/:userId` unified-thread query deduplicates by filtering the seller's outgoing messages to only those where `receiverId = req.params.userId` — prevents N duplicate messages in the seller's view.
- `MessageStatusTicks` must receive `variant="primary"` when rendered inside the green sender bubble so ticks use `text-white/60` (sent/delivered) and `text-sky-200` (read) instead of the default dark grey which is invisible on green.

### Phone dashboard style rule (owner, 5 Dec 2026)
Every phone dashboard page must look like the desktop dashboard, laid out for a phone — not a different theme and not forced-responsive desktop.
- **Icons:** the exact lucide icons the desktop uses for the same item (see `DashboardSidebar` / `MetricCard`). Use `SELLER_ICONS` / `MI` from `components/mobile/MobileSellerDrawer.tsx` and `MobileSellerShell.tsx` (they are lucide components). Never draw an icon on a coloured or tinted tile/circle.
- **Colour:** white (or dark) surface, thin grey lines, teal `#00796B` only for actions, active state and small highlights. No extra accent colours per card.
- **Layout:** `MobileSellerShell` header (menu or back, centred title), lists and cards instead of tables, one clear next action, same data and actions as desktop.
- **Status labels:** coloured text only (`StatusBadge`), never a coloured pill/background behind text.
- **Order numbers:** always `displayOrderNumber(order)` from `client/src/lib/orderNumber.ts` — the same number on desktop and phone, for buyer, seller and admin.
- **Notifications:** buyers get no "order created/placed" notices; admins get "New Paid Order" only for other people's paid orders (`notifyAdmins(..., { excludeUserIds })`).

### Rider searching animation
When `searching_rider` status is active in internal rider mode (`!isExternalRiderSystemEnabled`), both `SellerOrders.tsx` and `OrderTracking.tsx` show a pulsing "Searching for Logistics Partner" / "Finding Your Rider" animation card instead of raw status text.

### Rider identity visibility rule
Sellers see rider name/phone/vehicle **only** when `showInternalRiderFeatures === true` AND order status is `assigned` or later. The rule is enforced in `SellerOrders.tsx`. Buyer-facing tracking does not expose rider PII.

### Delivery zone fee suggestions
`AdminDeliveryZones.tsx` shows merchant-type fee quick-fill presets (via `MERCHANT_TYPE_FEE_PRESETS` constant) in the zone creation dialog. Admins click a preset to auto-fill the fee field based on the intended merchant type (Quick Eats / Health Essentials / Retail Boutique / General Provisions).

### Key env vars
`DATABASE_URL`, `SESSION_SECRET`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `CLOUDINARY_*`, `SMTP_*`, `FRONTEND_URL`, `SETTINGS_ENCRYPTION_KEY` (AES-256-GCM for sensitive DB fields), `VITE_SENTRY_DSN` (optional).
