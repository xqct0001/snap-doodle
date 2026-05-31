# Generation Profile Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make image-generation provider call protocols configurable from the existing admin backend while preserving current mini-program behavior.

**Architecture:** Keep provider secrets in `modelProviders`, add `generationProfiles` for request/response protocol configuration, route generation through a small adapter layer, and expose only safe creation defaults to the mini program. The current OpenAI-compatible `/images/generations` behavior remains the fallback.

**Tech Stack:** WeChat Mini Program, CloudBase event cloud functions, CommonJS Node.js, CloudBase document database, static HTML/CSS/JS admin page.

---

## Files

- Create: `cloudfunctions/api/handlers/generationProfileStore.js`
- Create: `cloudfunctions/api/generationAdapters.js`
- Create: `cloudfunctions/api/handlers/getCreationConfig.js`
- Create: `cloudfunctions/api/tests/generationProfileStore.test.js`
- Create: `cloudfunctions/api/tests/generationAdapters.test.js`
- Modify: `cloudfunctions/api/modelRouter.js`
- Modify: `cloudfunctions/api/handlers/admin.js`
- Modify: `cloudfunctions/api/handlers/index.js`
- Modify: `cloudfunctions/api/index.js`
- Modify: `cloudfunctions/api/middleware/validate.js`
- Modify: `cloudfunctions/initDB/index.js`
- Modify: `admin/index.html`
- Modify: `admin/app.js`
- Modify: `admin/styles.css`
- Modify: `miniprogram/utils/api.js`
- Modify: `miniprogram/pages/index/index.js`

## Tasks

### Task 1: Profile Store and Tests

- [ ] Add tests for default fallback profile, normalized profile input, public profile redaction, and active profile resolution.
- [ ] Run the tests and confirm they fail because `generationProfileStore.js` does not exist.
- [ ] Implement `generationProfileStore.js` with collection fallback, validation, list/save/activate/archive, and public/runtime profile shaping.
- [ ] Run the tests and confirm they pass.

### Task 2: Adapter Layer and Tests

- [ ] Add tests for OpenAI-compatible JSON image-generation payloads with and without input images.
- [ ] Add tests for image parser variants: `data[0].b64_json`, `data[0].url`, and Responses `image_generation_call`.
- [ ] Run the tests and confirm they fail because `generationAdapters.js` does not exist.
- [ ] Implement `generationAdapters.js` and migrate request-building helpers from `modelRouter.js` without changing current default behavior.
- [ ] Run the tests and confirm they pass.

### Task 3: Runtime Integration

- [ ] Update `modelRouter.js` to resolve active provider and active profile, then call `generationAdapters.generateImage`.
- [ ] Add `getCreationConfig` handler and route it through `handlers/index.js`, `index.js`, and `validate.js`.
- [ ] Ensure `getImageModels` remains backward-compatible.
- [ ] Run targeted Node checks and tests.

### Task 4: Admin Profile UI

- [ ] Extend the model runtime panel to show active generation profile.
- [ ] Add a generation profile editor form to `admin/index.html`.
- [ ] Add profile state, load/save/activate/archive/test handlers to `admin/app.js`.
- [ ] Add minimal CSS using existing `panel`, `form`, `table`, and grid patterns.
- [ ] Run `node --check admin/app.js`.

### Task 5: Mini Program Safe Config

- [ ] Add `api.getCreationConfig()`.
- [ ] Update the creation page to load safe defaults from `getCreationConfig` while preserving local fallback options.
- [ ] Keep `getImageModels` fallback for compatibility.
- [ ] Run syntax checks on touched mini-program JS.

### Task 6: InitDB, Verification, Deployment

- [ ] Add `generationProfiles` collection constants, indexes, and placeholder seed to `initDB`.
- [ ] Run `node --check` on changed cloud-function files and admin JS.
- [ ] Run the new tests.
- [ ] Run `git diff --check`.
- [ ] Attempt `tcb fn deploy api --force -e cloud1-d0ga0f2se408e0548`.
- [ ] Attempt `tcb hosting deploy admin snapdoodle-admin -e cloud1-d0ga0f2se408e0548`.
- [ ] If deploy succeeds, invoke `getCreationConfig` and `getImageModels` against the deployed function.
