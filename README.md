# Games Hub

Installable static PWA (plain HTML/JS, no build) listing all my games.

## Add or update a game
Edit `games.json` and push. Fields:

| field | meaning |
|---|---|
| `id` | unique, stable id (a new id => **NEW** badge) |
| `title`, `desc`, `icon`, `tags` | display |
| `source` | `github`, `ltp` (ltp.ovh) or `local` (`games/<id>/index.html` in this repo) |
| `repo` | GitHub repo name (github source) |
| `play` | optional full play URL; defaults: GitHub Pages / `ltp.ovh/<path or id>/` / `games/<id>/` |
| `status` | `released`, `beta`, `wip`, `prototype`, `archived` |
| `version` | bump it => **UPDATED** badge |
| `updated` | `YYYY-MM-DD`; for GitHub games the live push date is used if newer |

Badges are per-device (localStorage); opening a game or "Mark all as seen" clears them. The first visit is a silent baseline.

## Deploy
Serve the folder over HTTPS (GitHub Pages or ltp.ovh). Run locally: `python3 -m http.server`.

## Notifications
In-app: the hub re-checks `games.json` every 10 min and whenever you return to it, showing a toast. "🔔 Notify me" enables system notifications; on an installed Chromium PWA (Android/desktop) it also checks in the background (browser decides frequency, roughly every 12h+). iOS/Safari can't check while closed.
Set `"added": "YYYY-MM-DD"` on new games so a fresh install still flags them for 14 days.
