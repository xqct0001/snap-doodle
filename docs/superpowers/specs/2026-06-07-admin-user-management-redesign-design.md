# Admin User Management Redesign Design

## Goal

Redesign the SnapDoodle admin system around a usable operations workflow while preserving the inspiration-card catalog. The user-management area must be rebuilt in UI and logic rather than restyled from the current `UsersView.vue`, and obsolete admin code must be removed only after the replacement is verified.

## Scope

In scope:
- Replace the current user-management page with a user operations workspace.
- Add missing backend user-admin actions for status, remarks, and paged related records.
- Improve non-catalog admin navigation and overview language so the admin system no longer reads like the old static console.
- Delete verified legacy admin code and stale prototypes after build/test verification.

Out of scope:
- Do not redesign the inspiration-card catalog page or its mini-program card preview.
- Do not add real WeChat Pay fulfillment. Payment actions remain scaffolded unless merchant config and callbacks are added in a later change.
- Do not change mini-program user identity semantics.

## Current Architecture

The active admin source is `admin-vue/`: Vue 3, Vite, TypeScript, Pinia, Vue Router, and Element Plus. It posts CloudBase admin requests through `store.call()` to `cloudfunctions/api/handlers/admin.js`.

`admin-build/` is generated deploy output. `archive/legacy-admin-static-20260607/` is the old single-page static admin. `ui-system/` is a standalone prototype and is not wired to the live backend contract.

## External References

The redesign should borrow patterns, not dependencies:
- Vue Vben Admin: route-based admin shell, permission-minded structure, modern Vue/Vite/TS stack.
- vue-element-plus-admin: Element Plus admin composition and reusable table/form idioms.
- Ant Design list-page spec: search/filter first, browse from general list to specific detail.
- Element Plus Table/Pagination/Drawer: table filtering, pagination, and detail drawer interactions.

## User Management Model

The user workspace is organized around four operator questions:

1. Who is this user?
   - userKey, masked OpenID/UnionID, nickname/avatar, status, remark, first/last activity.
2. What is their account state?
   - credit balance, granted/used totals, regen metadata, job success/failure counts.
3. What happened recently?
   - paged jobs, credit logs, and payment orders scoped to the selected user.
4. What can an admin safely do?
   - freeze/unfreeze, edit remark, adjust credits, and open related job/credit/order filters.

## Backend Contract

Add or extend these admin actions:

- `listUsers`: support keyword, status, page, pageSize, sortBy, and sortOrder. Preserve existing keyword behavior for exact `userKey`, `openId`, or `unionId`.
- `getUserDetail`: keep the existing summary payload, but accept related page sizes and return enough metadata for the detail drawer.
- `listUserJobs`: paged job rows for one user, with status filter.
- `updateUserStatus`: write `status`, `isFrozen`, `remark`, and audit log. Allowed statuses: `active`, `frozen`.
- `updateUserRemark`: write remark and audit log.
- `adjustUserCredits`: keep the existing invariant that credit changes update `users` and append `creditLogs`.

Backend invariants:
- Mini-program actions continue to trust `getWXContext().OPENID`, not client-supplied identity.
- User-owned job actions remain scoped by `openId`.
- Credit mutations never update `users` without an append-only `creditLogs` row.
- Admin audit rows continue to be best-effort and must not break the admin operation when the audit collection is missing.

## Frontend Design

Replace `UsersView.vue` with:

- A compact filter bar: keyword, status, sort, refresh.
- A metric strip for loaded rows: total users, active, frozen, selected user balance.
- A full-width user table with stable columns and no nested card layout.
- A right-side drawer for details and actions.
- Detail tabs for overview, jobs, credits, and orders.
- Dedicated action forms for status/remark and credit adjustment.

Non-catalog admin pages should keep the shared shell but receive clearer operations labels. Shared CSS additions must be scoped to user-management selectors where possible to avoid catalog regressions.

## Legacy Deletion

Delete only after `admin-vue` tests, typecheck, and build pass:

- `archive/legacy-admin-static-20260607/`
- `ui-system/`
- stale `admin-build/` contents before rebuilding
- `style-tech-showcase.html` if still unreferenced

Do not delete:

- `admin-vue/`
- `cloudfunctions/api/handlers/admin*.js` and current admin stores
- catalog/style sync code
- style cover output sources without a separate asset audit

## Verification

Required local gates:

- `cd admin-vue; npm test`
- `cd admin-vue; npm run typecheck`
- `cd admin-vue; npm run build`
- `node cloudfunctions/api/tests/adminSystemStore.test.js`
- `rg -n "legacy-admin-static|ui-system|style-tech-showcase" -g "!admin-build/**" -g "!output/**" .`

If deployment credentials are available, also verify the hosted admin redirect and `getOverview` CloudBase admin API.
