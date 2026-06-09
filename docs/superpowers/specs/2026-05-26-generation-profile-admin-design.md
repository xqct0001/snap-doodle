# Generation Profile Admin Design

## Purpose

Move image-generation call details out of hard-coded cloud-function logic and into an admin-managed runtime configuration. The mini program must keep a safe, simple creation UI; API keys, base URLs, and raw request templates must remain server-side.

## Current System

- `miniprogram/pages/index/index.js` shows creation modes, style cards, model picker, aspect ratio, quality, image control, and image detail controls.
- `miniprogram/utils/api.js` calls the `api` event cloud function with actions such as `getStyles`, `getImageModels`, `prepareUpload`, and `generate`.
- `cloudfunctions/api/handlers/generate.js` owns job lifecycle, upload ticket validation, credit charging/refund, content review, prompt/style resolution, AI call, result upload, and job persistence.
- `cloudfunctions/api/modelRouter.js` currently owns the OpenAI-compatible image request shape and response parsing.
- `cloudfunctions/api/handlers/modelProviderStore.js` already stores provider URL, encrypted key, default image model, analysis model, available models, and active provider state.
- `admin/` already has a static admin "models" view for provider management.

## Design Specification

### Purpose Statement

Operators need to change image-generation providers and request protocols without editing and redeploying core generation code for every parameter tweak. End users should only see safe choices such as model, aspect ratio, and quality; they should never receive secrets or raw provider templates.

### Aesthetic Direction

Industrial/utilitarian. The current admin UI is a dense operational tool, so the new controls should extend the existing panel, table, and inline status language instead of adding a separate design system.

### Color Palette

- Existing warm page background from `admin/styles.css`.
- Existing red/orange primary action color.
- Existing neutral ink and muted text colors.
- Existing line and soft-surface colors for grouped controls.

### Typography

Use the admin page's existing typography stack. This is a project consistency override: do not introduce a new font dependency for one admin section.

### Layout Strategy

Extend `view-models` with a third operational area for "Generation Profiles". Keep the top runtime/provider grid, then add a full-width profile editor and a profile table below it. The layout should favor scanability: protocol, endpoint, image input field, response parser, default params, and test/publish actions should be visible without modal navigation.

## Runtime Model

Keep `modelProviders` for "who calls the API" and add `generationProfiles` for "how the API is called".

`generationProfiles` fields:

- `profileId`: stable slug, e.g. `openai-images-json`.
- `name`: operator label.
- `protocol`: adapter key. Initial value: `openai-images-json`.
- `endpointPath`: default `/images/generations`.
- `imageInputMode`: `dataUrlField`, `none`, or `unsupported`.
- `imageField`: default `image`.
- `responseParser`: `autoImage`, `dataB64Json`, `dataUrl`, or `responsesImageCall`.
- `defaultParams`: safe defaults such as `size`, `quality`, `background`, `imageDetail`, `outputFormat`, `responseFormat`.
- `supportedModes`: `{ image: true, text: true }`.
- `isActive`: only one active non-archived profile should drive runtime generation.
- `status`: `active` or `archived`.
- `sortOrder`, `notes`, timestamps.

Compatibility rule: if no profile exists or the collection is missing, runtime uses the current hard-coded behavior as the default profile. Existing provider settings and generated jobs must continue to work.

## Backend Boundary

New backend units:

- `cloudfunctions/api/handlers/generationProfileStore.js`: validates, stores, lists, activates, and resolves generation profiles.
- `cloudfunctions/api/generationAdapters.js`: converts `(style, provider, profile, inputImage, options)` into provider HTTP requests and parses image results.
- `cloudfunctions/api/handlers/getCreationConfig.js`: returns safe UI configuration to the mini program. It may include active provider name, active profile name, model choices, and allowed UI params. It must not include API keys, raw base URLs, or full request bodies.

Updated backend units:

- `modelRouter.js`: delegates request shaping to adapters after resolving provider and profile.
- `admin.js`: exposes admin actions for profile list/save/activate/archive/test.
- `index.js` and `handlers/index.js`: expose `getCreationConfig`.
- `validate.js`: allow the new admin payload fields and `getCreationConfig`.
- `initDB/index.js`: create/index/placeholder the `generationProfiles` collection.

## Admin UI

Add to the existing "models" view:

- Runtime box shows active provider and active generation profile.
- Profile editor fields: Profile ID, name, protocol, endpoint path, image input mode, image field, response parser, default size, quality, background, image detail, output format, supported modes, sort order, status, notes.
- Actions: Save profile, test current provider/profile, set current, archive.
- Table: profile name, protocol, endpoint, parser, default params, status, actions.

Testing first version can verify the provider/profile connection by fetching models or sending a very small text-only dry-run payload only if the operator clicks a test action. Do not auto-generate images on page load.

## Mini Program UI

Keep the existing controls but load defaults from `getCreationConfig`:

- models from `getImageModels` remain supported for compatibility.
- `getCreationConfig` can return model choices plus `uiParams`.
- If the new call fails, fall back to the existing local options.

## Error Handling

- Missing collection: use default profile and continue.
- Invalid profile: reject save/activate with a clear admin error.
- Runtime profile failure: mark job failed, refund credits through existing generate error path.
- Unsupported image mode: fail before provider request with a clear message.

## Verification

- Unit-style Node tests cover profile normalization, default fallback, request payload shaping, parser variants, and safe creation-config redaction.
- `node --check` covers changed cloud-function and admin JavaScript.
- `git diff --check` covers whitespace.
- If credentials permit, deploy `api` and admin hosting, then invoke `getCreationConfig` and `getImageModels`.
