# Admin User Management Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the SnapDoodle admin user-management workflow, preserve the inspiration-card catalog, and remove verified legacy admin code.

**Architecture:** Keep the current Vue 3 + Vite + TypeScript + Element Plus admin app and CloudBase admin action router. Add focused backend user-admin actions in `adminSystemStore.js`, then replace `UsersView.vue` with a table-plus-drawer user operations workspace.

**Tech Stack:** Vue 3, TypeScript, Pinia, Vue Router, Element Plus, CloudBase `wx-server-sdk`, Node `assert` tests, Vitest.

---

### Task 1: Document Boundaries

**Files:**
- Create: `docs/superpowers/specs/2026-06-07-admin-user-management-redesign-design.md`
- Create: `docs/superpowers/plans/2026-06-07-admin-user-management-redesign.md`

- [x] **Step 1: Write the design spec**

Capture the preserved catalog boundary, user-management backend contract, frontend model, deletion policy, and verification gates.

- [x] **Step 2: Write this implementation plan**

Break the change into backend, frontend, deletion, and verification tasks.

### Task 2: Add Contract Tests

**Files:**
- Create: `cloudfunctions/api/tests/adminSystemStore.test.js`
- Create: `admin-vue/src/tests/userManagement.test.ts`
- Modify: `admin-vue/src/tests/adminPageStructure.test.ts`
- Modify: `admin-vue/src/tests/adminResponsiveLayout.test.ts`

- [ ] **Step 1: Write backend tests**

Cover user status normalization, public admin user projection, and credit/status mutation payload intent through exported pure helpers.

- [ ] **Step 2: Write frontend tests**

Cover user filter payload serialization, status labels, detail-tab names, and presence of the new user workspace instead of the old two-column page.

- [ ] **Step 3: Run tests and confirm they fail for missing helpers/UI**

Run:

```powershell
node cloudfunctions/api/tests/adminSystemStore.test.js
cd admin-vue; npm test -- src/tests/userManagement.test.ts src/tests/adminPageStructure.test.ts src/tests/adminResponsiveLayout.test.ts
```

Expected: failures from missing exported helpers/new UI strings before implementation.

### Task 3: Implement Backend User Admin Actions

**Files:**
- Modify: `cloudfunctions/api/handlers/adminSystemStore.js`
- Modify: `cloudfunctions/api/handlers/admin.js`

- [ ] **Step 1: Add pure helpers**

Add `normalizeUserStatus`, `normalizeUserRemark`, `buildUserListQuery`, and export them for tests.

- [ ] **Step 2: Extend `listUsers`**

Accept `page`, `pageSize`, `status`, `sortBy`, and `sortOrder`, returning `page`, `pageSize`, `total`, and projected users.

- [ ] **Step 3: Add user mutation actions**

Implement `updateUserStatus` and `updateUserRemark`, writing audit logs and returning fresh `getUserDetail`.

- [ ] **Step 4: Add paged related-record action**

Implement `listUserJobs` for one user with status filter and pagination.

- [ ] **Step 5: Register actions**

Add the new admin actions to `cloudfunctions/api/handlers/admin.js`.

### Task 4: Replace User Management Frontend

**Files:**
- Create: `admin-vue/src/views/userManagement.ts`
- Modify: `admin-vue/src/views/UsersView.vue`
- Modify: `admin-vue/src/types.ts`
- Modify: `admin-vue/src/assets/main.scss`

- [ ] **Step 1: Add frontend helpers**

Create helper functions for payload serialization, user display, and operation labels.

- [ ] **Step 2: Replace page layout**

Rewrite `UsersView.vue` as a full-width operations table with a detail drawer and detail tabs.

- [ ] **Step 3: Wire actions**

Call `listUsers`, `getUserDetail`, `listUserJobs`, `updateUserStatus`, `updateUserRemark`, and `adjustUserCredits`.

- [ ] **Step 4: Add scoped styles**

Add `.user-ops-*` styles without altering `.catalog-*` or `.mini-style-*` selectors.

### Task 5: Refresh Non-Catalog Admin Shell

**Files:**
- Modify: `admin-vue/src/components/AdminLayout.vue`
- Modify: `admin-vue/src/router/index.ts`
- Modify: `admin-vue/src/views/OverviewView.vue`

- [ ] **Step 1: Rename non-catalog navigation labels**

Use clearer operations labels while keeping route paths stable.

- [ ] **Step 2: Update overview copy**

Make overview summarize operations health and user/account state. Do not change catalog code.

### Task 6: Delete Verified Legacy Code

**Files:**
- Delete after verification: `archive/legacy-admin-static-20260607/`
- Delete after verification: `ui-system/`
- Delete after verification: `style-tech-showcase.html`
- Rebuild: `admin-build/`

- [ ] **Step 1: Search references**

Run:

```powershell
rg -n "legacy-admin-static|ui-system|style-tech-showcase|admin/index\\.html|admin/app\\.js|admin/styles\\.css" -g "!archive/**" -g "!admin-build/**" -g "!output/**" .
```

- [ ] **Step 2: Delete only unreferenced legacy/prototype files**

Use PowerShell native deletion after reference search and after tests/build are green.

- [ ] **Step 3: Rebuild admin output**

Run `npm run build` in `admin-vue` to regenerate `admin-build/`.

### Task 7: Verify

**Files:**
- Review all changed files and generated output.

- [ ] **Step 1: Backend tests**

Run:

```powershell
node cloudfunctions/api/tests/adminSystemStore.test.js
```

- [ ] **Step 2: Frontend tests**

Run:

```powershell
cd admin-vue; npm test
```

- [ ] **Step 3: Typecheck and build**

Run:

```powershell
cd admin-vue; npm run typecheck; npm run build
```

- [ ] **Step 4: Deletion audit**

Run:

```powershell
rg -n "legacy-admin-static|ui-system|style-tech-showcase" -g "!admin-build/**" -g "!output/**" .
```

Expected: no live references except documentation or git history.
