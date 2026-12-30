# Zemi on GitHub Pages

Open the [seminar](https://shirasakaren.github.io/zemi/) or [Studio](https://shirasakaren.github.io/zemi/admin/). Use the switch in the lower right to move between them. Select **Preview** to restore the sample data. The default visitor has full demo access. After signing out use the demo passphrase `preview` or try `zemi-viewer-dev` to see a limited workspace.

## What runs in the browser

The `static-preview` branch contains the source. Pages serves only the built `dist` tree on `gh-pages`. Railway's branches are independent. Vite bundles Zemi's page and layout components with a small router, the API controllers and service classes with local request handling, and the existing shared schemas. The first visit downloads a database snapshot and WebAssembly. Subsequent visits use IndexedDB. A PGlite worker coordinates tabs, with live updates over BroadcastChannel. Use a current browser with storage enabled.

This is a public demonstration. Enter made-up information only. The sample roles, identifiers and tokens have no security value. Edits, new tickets, attendance and discussions are local to one browser profile and origin. Tickets created here cannot be scanned on another device. Restoring the sample switches to a fresh database. Clear site data to remove all local copies. A separate browser profile starts from the original sample.

The stream uses the bundled four-minute session video converted to HLS. Studio can start and end playback, and the event player accepts reactions. OBS ingest, remote OBS devices, server video processing, external controllers, real mail delivery, authentication, background jobs and abuse protection require the original services. The preview logs mail locally and can render the templates. Third-party links and DOI lookups may require network access. Reports, QR codes and spreadsheets are generated locally.

## Build and verify

Use Node 24, pnpm 11 and FFmpeg on PATH. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm --filter @zemi/preview build
pnpm --filter @zemi/preview preview
```

In another terminal run

```sh
pnpm exec playwright install chromium
pnpm --filter @zemi/preview smoke
```

The smoke test uses an isolated browser and checks registration, attendance, exports, stream control and persistence after a reload. Set `PREVIEW_URL` to the public Pages URL with a trailing slash to test a release.

The seed imports the original fixtures and media, adds guest speakers and crew, and runs the migrations in a temporary PGlite instance. The additional portraits come from [Random User](https://randomuser.me/photos) with group and number preserved in the filenames. Each build creates new IDs. If deploying a new snapshot with incompatible data, bump the database generation in `database.ts`. Existing visitors can also use **Restore sample data**.

## Publish

Publish the contents of `apps/preview/dist` at the root of the `gh-pages` branch, including `.nojekyll` and `404.html`. Retain a configured CNAME on subsequent releases. The generated HTML chooses the project bundle under `/zemi/` and the root bundle on the custom domain. Permanent catalog links have their own HTML files. New local records use the Pages fallback on refresh.

For the custom hostname set `zemi.creations.ren` in [Pages settings](https://github.com/shirasakaren/zemi/settings/pages) and add the DNS CNAME `zemi` in the `creations.ren` zone pointing to `shirasakaren.github.io`. Enable HTTPS once the certificate is available. The host change gives each browser a fresh demo database.
