# SWSS Shamshabad — Annual Day Live Portal

A separate Annual Day live display and admin remote inspired by the UDAANOVA Sports Day portal.

## Included features
- Live current performance display and next programme item
- Shared countdown timer
- Admin login using a server-side password
- Start, pause, previous, next and reset controls
- Add, edit, delete, reorder and select programme items
- Upload performance images
- Optional category/grade display
- YouTube Live embed
- Real-time updates through Socket.IO
- JSON-based event/settings storage

## Run locally
1. Install Node.js 20 or later.
2. Copy `.env.example` to `.env` and set a strong `ADMIN_PASSWORD`.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000` for the public display and `http://localhost:3000/admin.html` for the admin page.

## Deploy
This project is a full-stack Node/Express application. Deploy it to a Node-capable host such as Render, Railway or a VPS. Do not publish only the `public` folder to GitHub Pages: the admin API, uploads and Socket.IO server need the Node server.

Set these environment variables on the host:
- `ADMIN_PASSWORD`: a unique strong password
- `DATA_DIR`: a persistent disk directory (recommended, e.g. `/var/data`)
- `UPLOAD_DIR`: a persistent disk directory (recommended, e.g. `/var/data/uploads`)
- `PORT`: usually supplied automatically by the host

Attach persistent storage to preserve programme data and uploaded images across redeploys. If your host provides an ephemeral filesystem, data/uploads may be lost on redeploy.

## Before the event
- Replace the sample programme items in Admin.
- Add the official Annual Day date/theme to the title and tagline.
- Upload the correct performance images.
- Add the YouTube Live URL only when the stream is ready.
- Test on the actual auditorium display and a separate admin device.
- Keep the admin password private; do not commit `.env` or real credentials.

## Routes
- `/` — public live display
- `/admin.html` — admin control panel
- `/health` — health check
