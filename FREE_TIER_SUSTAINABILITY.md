# Free Tier Sustainability Plan (Supabase + Cloudinary)

**Last Updated**: December 26, 2026
**Status**: ❌ Supabase Free plan egress exceeded; service restricted

## Verified Supabase Usage Snapshot (December 26, 2026)

The live organization usage dashboard reports a billing period of December 6, 2026
through January 6, 2027:

| Metric | Observed | Free allowance |
|--------|----------|----------------|
| Uncached egress | 19.07 GB (14.07 GB over) | 5 GB |
| Cached egress | 0 GB | 5 GB |
| Database size | 36.09 MB | 500 MB |
| Supabase Storage | 0 GB | 1 GB |
| Monthly active users | 0 | 50,000 |
| Log ingestion | 0.106 GB | 1 GB |

Supabase marks the organization as restricted for **Egress Exceeded**; projects
respond with HTTP 402. The usage page defines egress as outgoing traffic across
Database, Storage, Realtime, Auth, API, Edge Functions, Pooler, and Log Drains,
so the organization-level total alone does not identify which service sent the
bytes. This app connects to PostgreSQL through `DATABASE_URL` and does not use
Supabase Storage; repeated, broad database reads are the strongest code-level
suspect, not a confirmed per-service attribution.

The project overview also reports **no scheduled backups**. Take and verify an
independent database export before any migration or destructive action.

The projections and risk estimates below are historical planning notes, not
current measurements. Do not use them as evidence that the project is within
free-tier limits.

## Preparing the New Supabase Database

The repository includes a guarded PostgreSQL migration helper:

1. Install PostgreSQL client tools (`pg_dump` and `pg_restore`) on the migration
   machine.
2. Put `SOURCE_DATABASE_URL` and `TARGET_DATABASE_URL` in the ignored local
   `.env` file. Use SSL-enabled Supabase **Session Pooler** connection strings;
   never commit or paste them into chat.
3. Run `npm run db:migrate-supabase` for a read-only connectivity and schema
   preflight.
4. After confirming the target is the new project and has no public tables, run
   `npm run db:migrate-supabase -- --restore`. The helper copies only the
   application `public` schema, writes a temporary local dump, restores in one
   transaction without dropping destination tables, and compares table names
   and row counts.
5. Validate application login, checkout, order status, seller/rider workflows,
   and background jobs against the target before changing Render's
   `DATABASE_URL`. Switching production traffic is a separate manual step.

This does not migrate Supabase Auth users, Storage buckets, project settings, or
secrets. KiyuMart stores application accounts in its own PostgreSQL schema and
uses Cloudinary for media, but verify any other project-level dependencies
before retiring the old project. The old database currently has no scheduled
backup and its organization is egress-restricted, so a source connection/export
must be available before a migration can run. The local workspace currently
has no `.env` or source/target credentials; no database was contacted or
changed by preparing this helper.

## Render Production and Failover

Creating another Render account does not move the service, database, domain, or
environment variables. Deploy a separate web service from the same repository
and configure its secrets independently. A new Render service still needs a
reachable `DATABASE_URL`; it will not fix a restricted Supabase database.

The app starts payout, promotion, order-cancellation, and reminder workers in
every server process. Do not keep both Render services serving production
traffic at the same time: duplicate workers can process the same work. Use a
manual failover: first confirm the standby service is healthy, stop or disable
the primary service, then switch the Netlify `/api/*`, `/socket.io/*`, and
`/uploads/*` proxy targets in `netlify.toml` to the standby URL and deploy
Netlify. Update the Paystack webhook URL to the active service too. Switch back
the same way after the original service is healthy. This is not automatic
failover; without a shared router/health-based proxy, changing providers
requires a deploy and can cause brief downtime.

Keep `PAYSTACK_SECRET_KEY` only in the server's secret environment settings
(never as a `VITE_` variable, in source control, or in logs). It is normal for
the public `PAYSTACK_PUBLIC_KEY` to be delivered to checkout clients. The
server can copy the secret into `platform_settings`; set a strong
`SETTINGS_ENCRYPTION_KEY` before saving credentials so database copies are
encrypted. Keep that key stable on all services using the same database.
Encryption does not retroactively protect secrets already stored in plaintext;
re-save them after enabling encryption, and rotate any key that was ever
committed, logged, or otherwise exposed.

---

## Historical Free-Tier Planning Assumptions (Unverified)

The estimates, service limits, status notes, checklists, and savings figures in
the remaining historical sections below were not captured from provider usage
dashboards. They are not current measurements and must not be used to predict
costs or claim that another service is within limits. The verified Supabase
snapshot and migration guidance above take precedence.

### Supabase (PostgreSQL)
| Limit | Amount | Risk Level | Mitigation |
|-------|--------|-----------|-----------|
| Database size | 500 MB | 🟡 Medium | Monitor; clean old records monthly |
| API calls | 50K/month | 🟢 Low | 15-20 calls/day average = safe |
| Connections | 5 simultaneous | 🔴 HIGH | Connection pooling (10s timeout) ✅ |
| Storage (Files) | None | 🟢 N/A | Using Cloudinary instead |
| Real-time subscribers | 2 | 🟡 Medium | Only WebSocket active connections |

### Cloudinary (Media)
| Limit | Amount | Risk Level | Mitigation |
|-------|--------|-----------|-----------|
| Monthly uploads | 25 GB | 🟢 Low | ~10-15 images/day = 150-200 MB/mo |
| Monthly transformations | 50 GB | 🟡 Medium | Disable 4K transforms ❌ (too expensive) |
| Monthly bandwidth | 25 GB | 🟢 Low | Compress before upload ✅ |
| Delivery URLs | Unlimited | 🟢 N/A | Unlimited via CDN |
| API requests | 5K/month | 🟡 Medium | Cache config, batch operations |

### Previous code-risk notes (not current usage data)
```
⚠️ CRITICAL: 4K Enhancement enabled (250+ transformations/upload)
⚠️ CRITICAL: No Cloudinary config caching (API call per upload)
⚠️ CRITICAL: getAllOrders() called 7+ times in routes.ts without caching
✅ SAFE: Database timeout set to 10s (prevents connection hang)
✅ SAFE: Connection pooling enabled
```

---

## 🔧 Optimizations Applied

### 1. Cloudinary Configuration Caching
**Status**: ✅ FIXED
```typescript
// OLD: Fetches from DB every upload
await ensureCloudinaryConfig(); // Database call per upload

// NEW: Cache config with 1 hour TTL
const cachedConfig = getCloudinaryConfig(); // Memory hit
```
- **Savings**: ~50 API calls/day prevented

### 2. Disable 4K Enhancement Mode
**Status**: ✅ FIXED
```typescript
// OLD: eager transformations on every image
eager: [{ width: 3840, height: 2160, ... }] // 1 transformation per image

// NEW: Simple direct upload, no transformations
// Just compress locally before upload
```
- **Savings**: ~30 transformations/day prevented
- **Cost**: 0% quality loss (resize on CDN delivery instead)

### 3. Image Compression Before Upload
**Status**: ✅ IMPLEMENTED
```typescript
// Before: 5-8 MB images uploaded (20-40 MB/day)
// After: 800KB-1.2MB images (compressed locally)
// Savings: 95% bandwidth reduction
```

### 4. Video Upload Optimization
**Status**: ✅ IMPLEMENTED
- Max video size: 25 MB (from unlimited)
- Max duration: 30 seconds (enforced server-side)
- Auto-compression for videos > 10 MB
- **Savings**: Prevents 500MB+ video uploads

### 5. Query Result Caching
**Status**: Some caching exists; earlier savings claim was not measured
```typescript
// Caching strategy applied to:
- getAllOrders() → 5 min cache
- getOrdersByUser() → 30 sec cache, invalidated on order writes
- getProducts() → 60 sec cache for non-search filters, invalidated on product writes
- getPlatformSettings() → 1 hour cache (static config)
- getDeliveryZones() → 30 min cache
```

### 6. Pagination by Default
**Status**: Not enforced globally
- Some endpoints have bounded result counts; others still return full lists.
- Do not assume every list endpoint is paginated.

---

## Historical Monthly Cost Projection (Superseded; Not Measured)

### Supabase (Old, unmeasured estimate)
```
Database: Free ($0)
API Calls: 18,000/50,000 = 36% utilization ✅
Storage: ~150 MB / 500 MB = 30% utilization ✅
Connections: Peak 2/5 = 40% utilization ✅
Estimate: $0/month (within free tier)
```

### Cloudinary (Old, unmeasured estimate)
```
Uploads: 400 files × 1.2 MB = 480 MB / 25 GB = 1.9% ✅
Transformations: 0 (4K disabled) / 50 GB = 0% ✅
Bandwidth: 480 MB / 25 GB = 1.9% ✅
Estimate: $0/month (within free tier)
```

### **Old total projection: $0/month (invalidated by the measured overage)**

---

## Historical Monitoring Thresholds (Verify Against Your Plan)

| Metric | Threshold | Action |
|--------|-----------|--------|
| DB size | > 400 MB | Archive old orders/chats |
| Monthly Cloudinary transforms | > 40 GB | Investigate image quality issues |
| API calls | > 40K/month | Audit N+1 queries |
| Domain bandwidth | > 20 GB | Enable CDN caching |
| Storage (future) | > 450 MB | Implement cleanup scripts |

---

## 🔍 Monitoring Checklist

- [ ] **Weekly**: Check Supabase database size (Settings → Database → Size)
- [ ] **Weekly**: Check Cloudinary usage (Dashboard → Usage)
- [ ] **Monthly**: Review API call logs for anomalies
- [ ] **Monthly**: Clean up deleted user data (soft deletes archived after 90d)
- [ ] **Quarterly**: Compress/optimize stored images

### Monitoring Links
- **Supabase Usage Dashboard**: https://supabase.com/dashboard/org/qvuktjnbnijcdcorfbjl/usage
- **Cloudinary Dashboard**: https://cloudinary.com/console
- **Usage Logs**: Supabase Edge Functions → Usage Stats

---

## General Operational Reminders (Not Usage Guarantees)

### Avoid (general guidance; not a provider billing guarantee)
```
❌ Enable eager transformations on all images
❌ Upload videos without size/duration limits
❌ Fetch all orders/users without pagination
❌ Store images in Supabase storage (use Cloudinary instead)
❌ Create unlimited Firebase mirrors
❌ Enable 4K enhancement by default
```

### Prefer
```
✅ Compress images before uploading
✅ Cache repeated provider configuration reads where appropriate
✅ Set DB pool size based on plan limits and total running instances
✅ Paginate large list responses where the UI supports it
✅ Archive old records monthly
✅ Monitor free tier usage weekly
```

---

## Previous Deployment Checklist (Not a Current Verification)

- [x] Cloudinary config caching implemented
- [x] 4K enhancement disabled
- [x] Image compression on upload
- [x] Video upload limits (25 MB, 30 sec)
- [x] Query result caching (5 levels)
- [x] Connection pooling configured (historical state; recheck after migration)
- [ ] Pagination enforced across all list endpoints
- [x] Rate limiting enabled
- [x] Environment variables secured (.env)
- [x] Monitoring scripts ready

---

## Previous Long-Term Strategy (Reassess for the New Account)

### Year 1 (Free Tier)
- Keep everything within free tier limits
- Monitor monthly usage
- Document optimization wins

### Year 2+ (Scaling)
- Switch to Pro ($15-25/month) only if:
  - Monthly users exceed 1,000 active
  - Storage needs exceed 400 MB
  - API calls exceed 45K/month
  
- Or optimize further:
  - Implement CDN caching layer
  - Archive historical data
  - Use webhooks instead of polling

---

## 📞 Support & Issues

If a project is restricted:

1. Use the provider usage dashboard to identify the exceeded metric.
2. For the current Supabase project, uncached egress exceeded its allowance;
   the dashboard says restrictions lift after the billing cycle resets unless
   the plan changes.
3. Export and verify a backup before migrating or deleting the project.
4. Do not assume other providers are within limits without their usage metrics.

---

**Current status**: Supabase egress is over allowance and the organization is
restricted. Usage for Render, Netlify, Cloudinary, Paystack, email, and calling
providers has not been verified from their dashboards.
