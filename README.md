# Nexus Meet

**Connect. Meet. Collaborate.**

A production-ready video meeting platform with real-time WebRTC video, Socket.IO chat, and instant invite codes + links.

---

## Features

- ✅ Create meeting rooms (public / private / password-protected)
- ✅ Unique 9-character meeting code (e.g. `ABC-DEF-GHI`)
- ✅ Shareable invite link (`https://yourapp.onrender.com/join/ABC-DEF-GHI`)
- ✅ Auto-join from URL — share a link and guests land directly in the room
- ✅ WebRTC HD video & audio (peer-to-peer)
- ✅ Real-time chat via Socket.IO
- ✅ Screen sharing
- ✅ Mic / camera toggle
- ✅ Raise hand
- ✅ Meeting timer
- ✅ Responsive UI (light dashboard, dark meeting room)
- ✅ Landing page, Auth, Dashboard, Meeting Room

---

## Deploy to Render

### Option A — One-click via render.yaml

1. Push this folder to a GitHub repo
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect your repo — Render auto-detects `render.yaml`
4. Click **Deploy**

### Option B — Manual

1. Push to GitHub
2. Render → New Web Service → connect repo
3. Set:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Environment:** Node
4. Deploy

Your app will be live at `https://nexus-meet-xxxx.onrender.com`

---

## Run Locally

```bash
cd nexus-meet
npm install
npm start
# Open http://localhost:3000
```

---

## How the Code/Link System Works

1. User clicks **New Meeting** → fills in settings → hits **Create Meeting**
2. Server generates a unique 9-char code (`ABC-DEF-GHI`) and returns:
   ```json
   { "code": "ABC-DEF-GHI", "link": "/join/ABC-DEF-GHI" }
   ```
3. The UI displays:
   - The **code** (copy button)
   - The **full invite link** with your domain (copy button)
4. Guest visits `https://yourapp.onrender.com/join/ABC-DEF-GHI`
   → prompted to sign in → **auto-joined** into the room immediately
5. Or guest enters the code manually via **Join Meeting**

---

## Project Structure

```
nexus-meet/
├── server.js          # Express + Socket.IO + WebRTC signaling
├── package.json
├── render.yaml        # Render deployment config
└── public/
    └── index.html     # Full SPA (landing, auth, dashboard, room)
```

---

## Connecting Nexus Hub Auth (Later)

The auth layer in `public/index.html` is designed as an adapter. To connect `nexushub.onhercules.app`:

1. Replace the `doLogin()` / `doSignup()` functions in `index.html` with API calls to Nexus Hub endpoints
2. Store the returned JWT/session token in memory (already structured for this)
3. Pass the token in socket handshake headers for server-side verification

Example swap in `doLogin()`:
```javascript
async function doLogin() {
  const res = await fetch('https://nexushub.onhercules.app/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const { user, token } = await res.json();
  // store token, set user, proceed...
}
```

---

## WebRTC Notes

- Uses Google STUN servers (free, no setup needed)
- For production with firewalled users, add a TURN server (Twilio, Metered, or self-hosted coturn)
- Peer connections are mesh (everyone connects to everyone) — suitable for up to ~8 participants

---

## License

MIT
