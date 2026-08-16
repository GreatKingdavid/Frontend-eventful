# Eventful — Simple Frontend

Plain HTML/CSS/JS (no build step, no framework) that talks directly to your
Eventful backend API.

## Files
- `index.html` — page structure (auth, eventee dashboard, creator dashboard)
- `style.css` — styling
- `app.js` — all logic: auth, fetch calls to the API, rendering

## Run it
The backend already has CORS enabled, but browsers block `fetch` from
`file://` pages in some cases, so serve this folder with any static server:

```bash
# from inside eventful-frontend/
npx serve .
# or
python3 -m http.server 5500
```

Then open the printed URL (e.g. `http://localhost:5500`).

Make sure your Eventful backend is running (default `http://localhost:4000`).
If it's running somewhere else, use the "API base URL" field at the top of
the page to point the frontend at it — it's saved in localStorage.

## What it covers
- Register / log in (stores JWT in localStorage)
- **Eventee**: browse events, share an event, buy a ticket (opens Paystack
  checkout in a new tab), view tickets with their QR code once paid, set/cancel
  flexible reminders
- **Creator**: create events (with an optional default reminder), view own
  events and attendees, scan/verify a ticket's QR code, view global +
  per-event analytics, view payments received

## Notes
- After paying on Paystack's hosted checkout page, come back and hit
  "Refresh" under My tickets — the webhook (or a manual `verify` call) needs
  to land first for the ticket to flip to PAID and get its QR code.
- The "Scan ticket" tab expects the raw `qrCodeData` string (not the image).
  You can copy it out of your ticket's `GET /api/tickets/mine` JSON response
  for testing, since scanning an actual QR image isn't wired up here — this
  is a webcam-scanning feature you could add later with a library like
  `html5-qrcode`.
