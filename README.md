# NEXRAM — private rooms for friends

A Telegram-style private messenger built as a Progressive Web App. No signup, no
passwords, no accounts: you pick a name, a room code, and you are chatting. Rooms
are joined by invite link, messages arrive in realtime through Supabase, and
photos are compressed in the browser before they are uploaded.

Everything is plain HTML, CSS and ES modules — no bundler, no npm install, no
build step. Drop the folder on any static host.

```
index.html            App shell (sidebar, chat, modals)
styles.css            Telegram-inspired light/dark themes
app.js                Chat logic, identity, realtime, presence, image compression
config.js             Supabase URL + anon key (the only file you must edit)
manifest.json         PWA manifest (standalone, icons)
service-worker.js     Offline app-shell cache
supabase-setup.sql    Paste-ready database, realtime and storage setup
icons/                SVG + PNG app icons
```

---

## 1. Create the Supabase backend

1. Sign up at [supabase.com](https://supabase.com) and create a new project
   (the free tier is enough).
2. Open **SQL Editor → New query**, paste the entire contents of
   `supabase-setup.sql`, and press **Run**.
3. Check the result table at the bottom of the editor: it should report the
   `rooms` and `messages` counts and `bucket_is_public = true`.

The script creates:

| Object | Purpose |
| --- | --- |
| `public.rooms` | one row per room code, with the shared room name |
| `public.messages` | text, photos, replies and read-receipt data |
| Realtime publication | `messages` INSERT events |
| `chat-images` bucket | public storage for compressed photos (5 MB cap) |

It is idempotent, so running it again to fix a policy is safe.

## 2. Configure the app

Open **Project Settings → API** and copy:

- **Project URL** → `SUPABASE_URL` in `config.js`
- **anon / public** key → `SUPABASE_ANON_KEY` in `config.js`

```js
window.CHAT_CONFIG = {
  SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  STORAGE_BUCKET: 'chat-images',
  MAX_IMAGE_DIMENSION: 1280,
  IMAGE_QUALITY: 0.8
};
```

The anon key is meant to be public — Row Level Security decides what it can do.
**Never** put the `service_role` key in a static site.

Newer projects label this key **publishable** (`sb_publishable_…`) instead of
`anon`. It is the same role and is what `SUPABASE_ANON_KEY` expects.

If the placeholders are still in place, the app shows a setup screen instead of
failing silently.

## 3. Run it locally

Service workers need `http://localhost` (not `file://`), so serve the folder:

```bash
# any one of these
python -m http.server 8080
npx serve .
php -S localhost:8080
```

Then open <http://localhost:8080>. Enter a name and a room code, then open the
same URL in a second tab or on your phone to see realtime messaging and
presence working.

## 4. Deploy

### GitHub Pages

1. Push the folder to a repository.
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch `main`, folder `/ (root)`.
3. Open `https://<user>.github.io/<repo>/`.

All asset paths are relative, so the app works from a subpath. If you use a
custom domain, no changes are needed either.

### Cloudflare Pages

1. **Workers & Pages → Create → Pages → Connect to Git** (or drag-and-drop the
   folder with **Direct Upload**).
2. Framework preset: **None**. Build command: empty. Output directory: `/`.
3. Deploy.

To avoid committing real keys, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as
environment variables and use this build command, writing `config.js` at build
time:

```bash
echo "window.CHAT_CONFIG={SUPABASE_URL:'$SUPABASE_URL',SUPABASE_ANON_KEY:'$SUPABASE_ANON_KEY'};" > config.js
```

`config.js` is served network-first by the service worker, so a changed key
applies on the next reload.

## 5. How it works

**Identity.** The first visit opens a Telegram-style welcome card asking for a
display name, an avatar colour and a room code. The app generates a UUID, stores
`{ user_id, display_name, avatar_color }` in `localStorage`, and keeps the list
of joined rooms next to it. There is no server-side account: clearing site data
means starting over with a new identity.

**Rooms.** A room is just a row in `rooms` keyed by its code. Opening
`?room=SECRET_CODE` prefills the code on first visit and joins instantly on later
visits. The invite button copies
`location.origin + location.pathname + '?room=' + code`.

**Realtime.** Each joined room gets one Supabase channel that handles three
things:

- `postgres_changes` INSERT events filtered by `room_code` → new messages,
  sidebar previews and unread badges.
- **Presence** → the online member count in the header, the green badges in the
  sidebar, and the member list in the room info sheet.
- **Broadcast** `read` events → the `✓` / `✓✓` ticks on your own messages. A
  single tick means the row is stored; two ticks mean another member reported
  reading up to that message.

**Photos.** Selecting, dropping or pasting an image decodes it, draws it into a
`<canvas>` scaled to at most 1280 px on the long side, and encodes WebP (or JPEG
where WebP is unavailable) at quality 0.8. Only then is it uploaded to the
`chat-images` bucket. A 4 MB phone photo typically becomes 150–400 KB.

**Offline.** The service worker caches the app shell and shows it when the
network is gone; the last 120 messages of each opened room are cached in
`localStorage`. Sending while offline leaves the bubble marked failed — tap the
red badge to retry. There is no background sync queue by design.

**Search.** The sidebar box filters room names, codes and last messages. While a
room is open it also filters that room's messages, with a match counter and a
clear button.

**Languages.** English and Arabic interfaces, switchable with the `ع` / `EN`
button. The layout uses logical CSS properties, so the whole UI mirrors for RTL,
while every input and bubble carries `dir="auto"` so Arabic and English text mix
correctly.

## 6. Privacy & limits (read this)

NEXRAM is designed for small groups of friends, and its security model is
deliberately simple:

- **The room code is the only secret.** There are no accounts and no auth, so
  isolation between rooms is enforced by the client querying one `room_code`.
  The SQL policies allow the anon role to read chat rows; someone who knows your
  project URL *and* writes custom queries could read other room codes. For a
  group of friends this is usually fine. For stronger isolation, enable Supabase
  Auth and change the policies to `using (auth.uid() is not null)` plus a
  membership table.
- **Photos live in a public bucket.** Anyone with a file URL can open it. The
  URLs contain a random path but are not secret in any strong sense.
- **No end-to-end encryption.** Messages are stored in your Supabase database in
  plain text; Supabase (and anyone with your anon key who queries it) can read
  them.
- **Names are self-declared.** A friend can type any display name.
- **Use long room codes** (for example `sunny-otter-42` or a random string) and
  share the invite link privately.

If you need real privacy, add Supabase Auth and per-room membership policies
before inviting people.

## 7. Customising

- **Colours** live in the `:root` palette at the top of `styles.css`:
  `--bg-app`, `--bg-sidebar`, `--bg-chat`, `--bg-surface`, `--bg-surface-hover`,
  `--text-primary`, `--text-secondary`, `--neon-purple`, `--neon-magenta`. The
  `[data-theme="dark"]` and `[data-theme="light"]` blocks map those onto the
  semantic tokens the components use. The neon dark theme is the default; the
  toggle still offers the light companion.
- **Compression** is controlled by `MAX_IMAGE_DIMENSION` and `IMAGE_QUALITY` in
  `config.js`.
- **History depth** is `HISTORY_LIMIT` in `app.js` (messages fetched per room)
  and `CACHE_LIMIT` (messages kept offline).
- **App name and icons**: edit `manifest.json`, `index.html` and the files in
  `icons/`. `tools/make-icons.mjs` regenerates the PNGs
  (`node tools/make-icons.mjs`) if you change the SVG design.

After editing any cached asset, bump `VERSION` at the top of
`service-worker.js` so returning visitors get the new files.

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Setup screen stays visible | `config.js` still has placeholders, or the URL/key is wrong. Reload after editing. |
| "The database is not set up yet" | Run `supabase-setup.sql` in the SQL Editor. |
| "permission denied for table `rooms` / `messages`" (code `42501`) | The `anon` role lacks table grants. Re-run `supabase-setup.sql` — section 2b grants `select`/`insert` on both tables. |
| Messages send but nothing arrives live | Confirm `messages` is in the realtime publication: **Database → Publications → `supabase_realtime`**. |
| Header never shows anyone online | Presence needs the realtime socket; check the browser console for blocked WebSocket connections or an ad-blocker. |
| Photo upload fails | Re-run the storage section of `supabase-setup.sql`; the bucket must be named `chat-images` and the policies present. |
| Ticks stay single | Read receipts are broadcast events; the other member must have the room open. |
| Old version after deploying | Bump `VERSION` in `service-worker.js`, or hard-reload once. |
| Icons show a default globe when installing | PNG icons must be reachable — check `icons/icon-192.png` and `icons/icon-512.png` paths. |
| Changing identity | Clear site data for the origin (this also removes room history in the browser). |

## 9. Browser support

Modern evergreen browsers: Chrome/Edge 90+, Safari 15+, Firefox 90+. The app
uses `createImageBitmap` when available (with an `<img>` fallback), WebP with a
JPEG fallback, `dvh` units with a `vh` fallback, and standard Supabase Realtime
WebSockets. Installation as a PWA requires HTTPS (or localhost).
