# SnapDoodle Vue Admin

Vue 3 + Vite + TypeScript admin console inspired by art-design-pro. The existing static `admin/` console is kept as a fallback; this app builds static deploy files into `../admin-build`.

## Commands

```powershell
cd C:\Users\qiyue\Desktop\snap-doodle\admin-vue
npm install
npm test
npm run typecheck
npm run build
```

## Deploy

```powershell
cd C:\Users\qiyue\Desktop\snap-doodle
tcb hosting deploy admin-build snapdoodle-admin -e cloud1-d0ga0f2se408e0548
```

The CloudBase HTTP redirect is controlled by `cloudfunctions/api/index.js` `ADMIN_PAGE_URL`. Bump its query version when deploying a new admin build.
