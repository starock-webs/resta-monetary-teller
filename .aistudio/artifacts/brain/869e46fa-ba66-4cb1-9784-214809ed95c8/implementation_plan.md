# Resta Monetary Teller (RMT) — Multi-User Platform Upgrade Plan

This plan upgrades Resta Monetary Teller from a single-browser client demo into a secure, multi-user web platform backed by PostgreSQL, role-based access control, persistent simulated ledgers, and full account lifecycle management—while preserving the existing Currency Converter, Remittance Desk, Settlement Rails, and Paper Trading Desk intact.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> Confirm the architectural decisions below before proceeding to implementation. When implementation begins, the platform will prompt you to confirm Cloud SQL (PostgreSQL) provisioning for your chosen region/project before creating tables or installing database dependencies.

- **Confirmed Authentication Strategy**: Dual authentication supporting **Email & Password** registration/login (with per-user salted `scrypt` password hashing on the server) alongside **Google Sign-In** (Firebase Authentication verified by Firebase Admin on the backend).
- **Confirmed Access Model**: **Guest access for the live Currency & Asset Converter** (including Market Pulse, HD Trend Chart, Instrument Inspector, and Quote Board), with **sign-in required** to persist data and access the **Remittance Desk, Settlement Rails, Paper Trading Desk, User Dashboard, and Admin Console**.
- **Confirmed Admin Provisioning**: The workspace owner email (`mavikageofrey@gmail.com`) is automatically elevated to `ADMIN` on first sign-in/registration, paired with a **first-run admin bootstrap guard** if no admin account exists yet—without hardcoded boot passwords.
- **Simulation Integrity Policy**: Every remittance dispatch, settlement deposit, virtual card, and paper trade remains explicitly labeled as a **simulated / paper operation** across the UI, receipts, and database records, ensuring simulated transfers are never presented as real-money movement.

---

## 1. Overview & Core Concept

- **What It Does**: Transforms RMT into a multi-tenant monetary workspace where each registered user has private, server-persisted simulated trading desks, saved beneficiaries, linked payment methods, remittance dispatches, and settlement receipts stored in PostgreSQL, governed by server-enforced authentication, RBAC (`USER` / `ADMIN`), and auditable lifecycle controls.
- **Target Audience & Personas**:
  - **Guest Visitor**: Uses the real-time 122-instrument Currency Converter, Trend Chart, and Market Pulse immediately with zero login friction.
  - **Authenticated User (`USER`)**: Manages personal remittance corridors, virtual settlement rails, paper trading accounts, transaction history, and profile/security settings.
  - **Platform Administrator (`ADMIN`)**: Oversees registered users, inspects cross-platform simulated transaction ledgers and security audit logs, manages roles, suspends/deactivates/reactivates accounts, and exports backup snapshots.
- **Key Value**: Eliminates browser-only `localStorage` data loss, isolates every user's financial simulations behind authenticated API boundaries, and introduces enterprise-grade accountability via immutable audit logs and account status enforcement.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Guest-to-Member Transition**:
   - Visitors land directly on the **Converter** view with live multi-feed rates (`LIVE · 4/4 feeds`).
   - Selecting **Remittance**, **Settlement**, **Trading Desk**, **Account**, or clicking **Sign In** in the header presents a clean, focused Sign-In / Registration view (Email + Password tabs and Google Sign-In button) without losing the guest's current converter pair.
   - Upon first sign-in, if existing guest `localStorage` RMT records exist in the browser, the user is offered a one-click option to import their local simulation state into their new PostgreSQL account or start fresh with the 3 seeded trading desks.

2. **Authenticated Navigation & Preservation of All Existing Tools**:
   - **Top Header Contract**: Retains the strict 3-zone single-row structure:
     - *Zone 1*: `Resta Monetary Teller` wordmark.
     - *Zone 2*: Concise single-line navigation links (`Converter`, `Remittance`, `Settlement`, `Trading Desk`, `Account`, plus `Admin` rendered strictly when the authenticated user holds the `ADMIN` role).
     - *Zone 3*: Single primary contextual action (`Sign In` for guests; `Account` / `Sign Out` menu or `Sync Quotes` moved cleanly into the workspace toolbar so the 3-zone header remains uncluttered).
   - **Zero Feature Loss**: All existing Currency Converter, 20-corridor + 106-fiat Remittance Desk, Virtual Card & Settlement Rails, and Paper Trading Desk (`10% / 25% / 50% / MAX` order ticket, Bid/Ask spreads, custom desk creation) operate identically visually, now backed by atomic PostgreSQL API calls instead of `localStorage`.

3. **User Dashboard & Account Management (`Account` View)**:
   - Profile summary (full name, email, role indicator, account status, member-since timestamp).
   - Security panel: Update password (verifies current password before rehashing), view active sessions with timestamp/device metadata, and revoke individual or all other sessions.
   - Personal Transaction History: Unified searchable/filterable table combining simulated remittances, settlement deposits, and paper trades, with CSV/JSON export.
   - Account Lifecycle control: Self-service **Deactivate Account** workflow requiring explicit confirmation (immediately revokes sessions and locks login until reactivated by an administrator).

4. **Admin Console (`Admin` View — `ADMIN` Role Only)**:
   - **User Directory**: Search and filter users by status (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`) and role (`USER`, `ADMIN`).
   - **Lifecycle & Role Controls**: One-click actions with mandatory reason prompt to **Suspend**, **Deactivate**, **Reactivate**, or change role (`USER` ↔ `ADMIN`), with self-demotion/self-lockout protection so the last active admin cannot lock out the platform.
   - **Global Transaction & Audit Ledger**: Filterable feed of platform-wide simulated transactions and security/admin audit events (sign-ins, failed logins, password changes, status transitions, large paper trades).
   - **Backup & Recovery Panel**: Trigger on-demand full PostgreSQL logical JSON snapshot export (scoped to non-secret operational records) and verify schema/table row counts.

5. **Suspended / Deactivated Experience**:
   - If an active user is suspended or deactivated while signed in, their active database sessions are immediately revoked; the next API request returns `403 ACCOUNT_SUSPENDED` or `403 ACCOUNT_DEACTIVATED` and transitions the UI cleanly to an informational notice displaying the status and reason (never a crash or blank screen).

### Visual Identity & Theme

- **Aesthetic Direction**: Institutional financial terminal—calm, high-density tabular clarity with crisp hairline borders (`1px`), zero decorative pills, and single-elevation surface cards.
- **Color Palette & Dual-Theme Posture**: Existing `--background` slate canvas (`#F8FAFC` light / `#020617` dark), white/slate structural cards (`#FFFFFF` / `#0F172A`), and deep teal primary accent (`#0F766E`) paired with semantic emerald/amber/crimson only for live status text, Bid/Ask boxes, and lifecycle states (always paired with explicit text labels).
- **Typography & Tabular Discipline**: Preserves `Plus Jakarta Sans` for headings, `DM Sans` for UI copy, and `JetBrains Mono` (`tabular-nums`) for all FX quotes, balances, P&L figures, and audit timestamps.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Cloud SQL PostgreSQL + Drizzle ORM**
  - *Chosen Approach*: Provision managed Cloud SQL (PostgreSQL) accessed exclusively via `pg` Pool (Object Method using `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) and Drizzle ORM (`drizzle-orm/node-postgres` + `drizzle-kit` for schema migrations).
  - *Why*: Satisfies strict relational integrity for multi-user ledgers, foreign-key isolation (`userId`), and atomic SQL transactions (`db.transaction`) so paper trading balances and remittance debits can never drift or race into negative balances.
  - *Alternatives Considered*: Keeping `localStorage` (cannot support multi-user auth, admin governance, or server-side security) or raw SQL strings (prone to injection and schema drift).

- **Decision 2: Hybrid Dual Auth (Salted `scrypt` Passwords + Firebase Google Sign-In)**
  - *Chosen Approach*: Store email/password credentials in PostgreSQL using Node's native `crypto.scrypt` with unique 16-byte random salts per user and timing-safe comparison (`crypto.timingSafeEqual`), while verifying Google Sign-In ID tokens via `firebase-admin`. Both flows issue a server-managed session record in PostgreSQL.
  - *Why*: Ensures zero plaintext passwords, protects against credential leaks, supports standard email/password registration alongside seamless Google Sign-In, and allows instant server-side session revocation on logout, suspension, or deactivation.
  - *Alternatives Considered*: Stateless JWT-only sessions without a `sessions` table (cannot immediately revoke a suspended user's token before expiration) or storing tokens in `localStorage` (vulnerable to XSS).

- **Decision 3: In-Memory Session Bearer Token + Revocable DB Session Store**
  - *Chosen Approach*: Store the active session token in React/JS memory and send it via `Authorization: Bearer <token>`, backed by a hashed token (`SHA-256`) in a PostgreSQL `user_sessions` table with expiry and revocation timestamps; optionally support short-lived session restoration for Google Auth via Firebase's in-memory token refresh while keeping email/password tokens strictly out of `localStorage`.
  - *Why*: Follows iframe-safe and XSS-resilient session security without cookie `SameSite` breakage inside embedded preview frames, while keeping server-side revocation instant.

- **Decision 4: Two-Layer Backup & Recovery Strategy**
  - *Chosen Approach*: Pair Cloud SQL managed automated daily backups + Point-in-Time Recovery (PITR) at the infrastructure layer with an application-level Admin Snapshot Export (JSON/CSV) and idempotent ledger reconciliation check.
  - *Why*: Protects against accidental admin deletions, schema migration mistakes, and disaster recovery scenarios without exposing raw database credentials to the browser.

---

## 4. Technical Architecture & Data Strategy

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        Browser Client (React SPA)                           │
│  ┌──────────────┐  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐  │
│  │  Converter   │  │ Remittance &  │  │ Trading Desk  │  │ User & Admin  │  │
│  │ (Guest + All)│  │  Settlement   │  │ (Auth Guard)  │  │  Dashboards   │  │
│  └──────┬───────┘  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘  │
│         │                  └──────────────────┴──────────────────┘          │
│         │ Public Market Fetch                 │ Bearer Auth Token (Memory)  │
└─────────┼─────────────────────────────────────┼─────────────────────────────┘
          ▼                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                   Express Backend Server (server.ts)                        │
│  ┌──────────────────────┐    ┌───────────────────────────────────────────┐  │
│  │ Public Market Proxy  │    │ Auth & RBAC Middleware Pipeline           │  │
│  │ /api/market/snapshot │    │ 1. Verify Bearer Session / Firebase Token │  │
│  │ /api/market/history  │    │ 2. Check User Status == ACTIVE            │  │
│  └──────────┬───────────┘    │ 3. Enforce Role (USER vs ADMIN)           │  │
│             │                └────────────────────┬──────────────────────┘  │
│             │                                     ▼                         │
│             │                ┌───────────────────────────────────────────┐  │
│             │                │ Validated Domain Controllers              │  │
│             │                │ • /api/auth/* (register, login, google)   │  │
│             │                │ • /api/me/* (profile, sessions, export)   │  │
│             │                │ • /api/rmt/* (desks, orders, remittances) │  │
│             │                │ • /api/admin/* (users, status, logs, bkp) │  │
│             │                └────────────────────┬──────────────────────┘  │
└─────────────┼─────────────────────────────────────┼─────────────────────────┘
              ▼                                     ▼
┌───────────────────────────┐    ┌────────────────────────────────────────────┐
│ 4 External Market Feeds   │    │ Cloud SQL (PostgreSQL via Drizzle + Pool)  │
│ Fawaz · ECB · CB · CG     │    │ users · user_sessions · trading_accounts   │
│ (Public, Zero Key Leak)   │    │ positions · trade_orders · beneficiaries   │
└───────────────────────────┘    │ payment_methods · remittances · audit_logs │
                                 └────────────────────────────────────────────┘
```

### PostgreSQL Database Architecture (10 Core Tables)

1. **`users`**: `id` (UUID/serial PK), `email` (unique, lowercase), `firebase_uid` (nullable unique), `password_hash` (nullable `salt:scryptHash`, never plaintext), `full_name`, `role` (`USER` | `ADMIN`), `status` (`ACTIVE` | `SUSPENDED` | `DEACTIVATED`), `status_reason`, `status_updated_at`, `status_updated_by`, `failed_login_attempts`, `locked_until`, `last_login_at`, `created_at`.
2. **`user_sessions`**: `id` (PK), `user_id` (FK → `users.id`), `token_hash` (SHA-256 of opaque bearer token, unique), `auth_provider` (`PASSWORD` | `GOOGLE`), `user_agent`, `ip_address`, `expires_at`, `revoked_at`, `created_at`.
3. **`user_preferences`**: `user_id` (PK/FK → `users.id`), `pinned_quotes` (JSONB array), `auto_save_beneficiary` (boolean), `active_trading_account_id` (nullable FK), `updated_at`.
4. **`trading_accounts`**: `id` (PK), `user_id` (FK → `users.id`), `name`, `desk_type` (`FX_SPOT` | `BULLION_VAULT` | `CRYPTO_DESK`), `starting_equity_usd` (numeric), `cash_balance_usd` (numeric), `realized_pnl_usd` (numeric), `is_simulated` (boolean default `true`), `created_at`.
5. **`trading_positions`**: `id` (PK), `account_id` (FK → `trading_accounts.id`), `user_id` (FK → `users.id`), `instrument_code`, `units` (numeric), `avg_entry_usd` (numeric), `updated_at` (unique composite `(account_id, instrument_code)`).
6. **`trade_orders`**: `id` (PK), `account_id` (FK → `trading_accounts.id`), `user_id` (FK → `users.id`), `side` (`BUY` | `SELL`), `instrument_code`, `units` (numeric), `execution_price_usd` (numeric), `total_usd` (numeric), `realized_pnl_usd` (nullable numeric), `created_at`.
7. **`beneficiaries`**: `id` (PK), `user_id` (FK → `users.id`), `name`, `country`, `currency`, `rail`, `account_ref`, `created_at`.
8. **`payment_methods`**: `id` (PK), `user_id` (FK → `users.id`), `method_type`, `label`, `holder_name`, `masked_identifier`, `expiry`, `currency`, `is_default`, `created_at`.
9. **`remittance_transfers`**: `id` (PK), `user_id` (FK → `users.id`), `reference_code` (unique), `beneficiary_name`, `beneficiary_ref`, `destination_currency`, `source_amount_usd` (numeric), `fee_usd` (numeric), `fx_rate` (numeric), `net_recipient_payout` (numeric), `rail`, `purpose`, `funding_source_label`, `funding_trading_account_id` (nullable FK), `step` (`1 | 2 | 3`), `is_simulated` (boolean default `true`), `created_at`, `updated_at`.
10. **`settlement_receipts`**: `id` (PK), `user_id` (FK → `users.id`), `reference_code` (unique), `payment_method_id` (nullable FK), `payment_method_label`, `trading_account_id` (FK → `trading_accounts.id`), `amount_usd` (numeric), `rail_type`, `is_simulated` (boolean default `true`), `created_at`.
11. **`audit_logs`** (Append-Only): `id` (PK), `actor_user_id` (nullable FK → `users.id`), `target_user_id` (nullable FK → `users.id`), `event_type` (e.g., `AUTH_REGISTER`, `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `SESSION_REVOKED`, `ROLE_CHANGED`, `ACCOUNT_SUSPENDED`, `ACCOUNT_DEACTIVATED`, `ACCOUNT_REACTIVATED`, `SIMULATED_REMITTANCE`, `SIMULATED_DEPOSIT`, `PAPER_ORDER_FILLED`, `ADMIN_BACKUP_EXPORT`), `severity` (`INFO` | `WARN` | `CRITICAL`), `summary`, `metadata` (JSONB), `ip_address`, `created_at`.

### Security, Validation & Lifecycle Architecture

- **Password & Secret Hygiene**:
  - Passwords require minimum length/complexity validation server-side and are hashed with `crypto.scrypt` using a unique 16-byte random salt (`salt:derivedKey`), verified with `crypto.timingSafeEqual`. Plaintext passwords are never stored or logged.
  - Database credentials (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) remain strictly in server-side `process.env`; no secrets or private keys ever reach client bundles.
- **Session & RBAC Middleware**:
  - `requireAuth` extracts `Authorization: Bearer <token>`, hashes the token with SHA-256, looks up a non-expired, non-revoked session in `user_sessions`, joins `users`, and verifies `user.status === 'ACTIVE'`.
  - Suspended (`SUSPENDED`) or deactivated (`DEACTIVATED`) users are blocked immediately with `403` and an explicit status payload; changing a user's status to `SUSPENDED` or `DEACTIVATED` atomically sets `revoked_at = NOW()` on all their active `user_sessions`.
  - `requireAdmin` wraps `requireAuth` and verifies `req.authUser.role === 'ADMIN'`.
- **Server-Side Financial & Input Validation**:
  - Every mutation (`POST`, `PATCH`, `DELETE`) validates field types, positive finite bounds, allowed enums (corridors, rails, desk types, purposes), and resource ownership (`WHERE id = $1 AND user_id = $2`).
  - All FX rates, rail fees, Bid/Ask execution spreads, cash debits, and position updates are **recomputed on the server** from the live market snapshot inside a PostgreSQL transaction (`db.transaction`) using row-level locking (`FOR UPDATE`) so client tampering cannot alter prices or overdraw balances.
  - Auth endpoints enforce per-IP / per-email brute-force throttling (`failed_login_attempts` + temporary lockout window) and sanitized error responses (never exposing stack traces or SQL internals).

### Backup & Recovery Strategy

- **Automated Database Backups (Infrastructure Layer)**:
  - Configure Cloud SQL automated daily backups (7–30 day retention) and transaction-log **Point-in-Time Recovery (PITR)** so PostgreSQL can be restored to any second prior to accidental corruption.
- **Schema Migration Discipline**:
  - Manage schema changes exclusively via `drizzle-kit` migrations (`SQL_ADMIN_USER`) with non-destructive additive updates and automated column verification against `information_schema.columns`.
- **Application-Level Export & Recovery Verification**:
  - Admin Console provides an audited **Export Platform Snapshot** action generating a timestamped JSON archive of operational tables (explicitly excluding `password_hash` and `token_hash`), plus a **User Export** in the User Dashboard for personal transaction history (CSV/JSON).
  - Include a read-only Admin **Ledger Integrity Check** endpoint verifying that every user's trading cash + realized P&L + deposits reconcile with their order and remittance history.

### Interactive Component & State Mapping

- **Auth & Session Context**: Holds authenticated `user` profile, `role`, `status`, and in-memory bearer token; intercepts `401`/`403` responses globally to prompt re-login or show account suspension/deactivation notices.
- **Existing Desks (`ConverterView`, `RemittanceView`, `SettlementView`, `TradingDeskView`)**: Retain exact UI workflows and controls; `ConverterView` operates freely for guests, while mutating actions in `RemittanceView`, `SettlementView`, and `TradingDeskView` call authenticated `/api/rmt/*` endpoints and synchronize server state cleanly.
- **User Dashboard (`AccountView`)**: Connects profile updates, password rotation, active session list/revocation, personal unified transaction history filters, and self-deactivation modal to `/api/me/*` routes.
- **Admin Console (`AdminView`)**: Connects user search/filtering, role assignment, suspension/deactivation/reactivation modals, global transaction & audit log inspection, and backup snapshot export to `/api/admin/*` routes.
