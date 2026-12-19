# H-MAX fee billing workspace

Astro server application for the H-MAX fee billing workspace. The public marketing site remains at the repository root.

## Local development

Use Node.js and npm with the committed `package-lock.json`:

```sh
npm ci
```

The Wix Astro integration needs the app's Wix environment variables. In an authenticated local Wix CLI session, run `npx wix env pull` to populate the ignored local environment file. Do not commit that file or copy its values into source control.

```sh
npm run dev
npm test
npm run typecheck
npm run build
```

`npm run build` is a local build only. Publishing requires the separate Wix release command and production approval.

## Checks

- `npm test` runs the request-boundary and staff-role unit tests using Node's built-in test runner.
- `npm run typecheck` checks the TypeScript source.
- `npm run build` runs the Wix Astro build. It needs the Wix environment values above, even when no live content is changed.
