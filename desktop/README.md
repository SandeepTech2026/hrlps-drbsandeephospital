# HRLPS desktop app (Windows)

An installable Windows program for HRLPS. It gives every hospital computer a
desktop icon and its own window (no browser address bar or tabs) that opens the
hospital's HRLPS screens from the server.

The app stores no patient or billing data. Everything stays on the HRLPS
server, exactly as when the screens are opened in a browser. Updating the
screens on the server updates every computer at once; nothing needs to be
reinstalled.

This folder is self-contained. It is not part of the `apps/*` workspaces, so
it does not change how the API or the web apps are installed, built or run.

## What a hospital computer needs

- Windows 10 or 11, 64-bit
- An internet connection to the HRLPS server

## How it behaves

- **First start:** asks "Which desk is this computer?" (Reception, Doctor,
  Pharmacy, Laboratory, Owner / Admin). The choice is remembered. Change it
  later from the menu: HRLPS > Change desk (Ctrl+Shift+D).
- **Sign-in:** the normal HRLPS login screen of that desk. Staff stay signed in
  between restarts, the same as in a browser.
- **Receipts and prescriptions (PDF):** open in a preview window with Print and
  Save buttons. The temporary copy is deleted when the app closes.
- **Bills printed from the screen:** open the Windows print dialog.
- **No connection:** a clear "Cannot reach HRLPS" screen that retries by itself.
- **Safety rules:** only the hospital's own HRLPS addresses load inside the
  window. Any other link opens in the computer's normal browser. Files on the
  computer cannot be opened. Camera, microphone and location requests are
  refused. Server addresses must be `https://` (plain `http://` is accepted
  only for `localhost` while testing). Certificate errors are never skipped.

## Server addresses: `hospital.config.json`

```json
{
  "hospitalName": "City Hospital",
  "desks": [
    { "id": "reception", "name": "Reception", "description": "Patient registration, OP billing and queue", "url": "https://reception.example.in" },
    { "id": "doctor",    "name": "Doctor",    "description": "Consultations and prescriptions",            "url": "https://doctor.example.in" }
  ]
}
```

- One entry per desk. `id` is lowercase letters, digits or hyphens.
- The file is packed inside the installer on purpose, so nobody at a desk can
  redirect the app to another server. A different server means a new installer.
- When the single unified HRLPS app is ready, list one desk only. The desk
  chooser then disappears and the app opens that address directly.
- The file in this folder points to `localhost` (ports 3006, 3011, 3012, 3013,
  3014) so the app can be tried on the development computer.

## Build the installer

Needs Node.js 22.12 or newer (`node -v`). Run in this folder:

```
npm install
npm test
npm run dist
```

Result: `release\HRLPS-Setup-<version>.exe`.

- `npm run dist` prints the addresses being packed and warns if any is
  `localhost` (a test build that only works on the development computer).
- `npm run dist:production` refuses to build while any address is `localhost`.
  Use this one for installers that go to a hospital.
- To release a new version, change `"version"` in `package.json` first.
- To try the app without building an installer: `npm start`.

## Before giving an installer to a hospital

1. The HRLPS web apps and API must be hosted on `https://` addresses.
2. Put those addresses in `hospital.config.json`, then `npm run dist:production`.
3. Sign the installer with a code-signing certificate. Without one, Windows
   shows a blue "Windows protected your PC" warning when staff run it.
4. Replace `build/icon.ico` (and `build/icon.png`, `src/assets/icon.png`) if
   the product gets its own logo.

## Not included yet

- Code signing (needs a purchased certificate).
- Automatic update of the desktop program itself. It rarely needs one because
  the screens come from the server; a new installer is only needed when the
  server addresses or this shell change.
- Working without internet. Data lives on the server by design.

## Files

| Path | Purpose |
| --- | --- |
| `hospital.config.json` | Hospital name and desk addresses |
| `src/main.js` | Window, menu, downloads, safety rules |
| `src/config.js` | Reads and validates `hospital.config.json` |
| `src/navigation.js` | Rules for what may load, open or be permitted |
| `src/preload.js` | Small bridge used only by the app's own screens |
| `src/pages/` | Desk chooser, "Opening...", "Cannot reach HRLPS", setup problem |
| `scripts/check-config.js` | Checks the addresses before every build |
| `tests/` | Rule tests (`npm test`) |
| `electron-builder.yml` | Installer settings |
| `build/` | Icons |
