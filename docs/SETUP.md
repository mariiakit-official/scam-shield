# Setup guide (Windows, SQL Server, AI)

Detailed instructions. The short version is in the main [README](../README.md#quick-start).

## Run it on Windows (localhost)

### 1. Prerequisites
1. **Node.js 22 LTS** (22.13 or newer): https://nodejs.org. Check with `node -v`.
2. **SQL Server** running on your PC (Express or Developer edition). If you can connect in **SSMS** with *Windows Authentication*, you're set.
3. **ODBC Driver 17 or 18 for SQL Server** (usually already installed with SQL Server).
   To check: Windows search → "ODBC Data Sources (64-bit)" → **Drivers** tab.

### 2. Install
```powershell
cd C:\Users\<you>\Documents\Applications\scam-shield
npm install
copy .env.example .env
```

### 3. Point it at your SQL Server
Open `.env` and set `DB_SERVER` to **exactly** the "Server name" you use in SSMS, for example:
```
DB_SERVER=localhost\SQLEXPRESS
DB_AUTH=windows
DB_ODBC_DRIVER=ODBC Driver 17 for SQL Server
```

### 4. Create the database and tables
```powershell
npm run db:setup
```
This creates the `ScamShield` database and every table. Refresh **Databases** in SSMS to see them.
`npm run db:check` compares the live tables with the code at any time.

### 5. Start
```powershell
npm run dev
```
Open **http://localhost:5173**. Create an account: no real email is sent locally, so the 6-digit code appears
**in the server window** and at **http://localhost:5173/dev/outbox**. Invitation and password-reset links show up there too.

### Three ways to run it
| Command | When | Opens |
|---|---|---|
| `npm run dev` | You're changing the code. Changes show up right away. | http://localhost:5173 |
| `npm run app` | You want to **use** it, like a program (also what the desktop shortcut does). Builds if the code changed, starts in production mode, opens its own window. | http://localhost:3000 |
| `npm run prod` | On a real server. Builds, then runs in production mode. | http://localhost:3000 or your domain |

### Desktop shortcut (Windows)
Double-click **`windows\Create Desktop Shortcut.bat`** once. A **Scam Shield AI** icon appears on your desktop:
double-click it to start the app in its own window. A small window stays open (minimized) while the app runs —
closing it stops the app. Details in [windows/README.txt](../windows/README.txt).

You can also install it from the browser: open the app in Edge or Chrome and choose **Install Scam Shield**
(the install icon in the address bar, or the **⋯** menu → *Apps* → *Install*). The server still has to be running.

### Open it on your phone (same Wi-Fi)
In `.env` set `HOST=0.0.0.0`, restart, and type the **On your phone** address the server prints
(for example `http://192.168.1.20:5173`). Windows may ask to allow Node.js through the firewall: allow it for
*private* networks only. The `/dev/outbox` page is switched off in this mode, so read sign-up codes in the server window.

### 6. Turn on AI (optional)
**Claude:** in `.env` set `AI_PROVIDER=claude` and `ANTHROPIC_API_KEY=sk-ant-…`. The key stays in `.env` on your PC.
`ANTHROPIC_MODEL` defaults to `claude-haiku-5-5` (fast and inexpensive for classification).

**Ollama (free, runs locally):** install Ollama, run `ollama pull llama3.2`, then set `AI_PROVIDER=ollama`.
The server checks at startup that Ollama is running and the model is installed.

Restart `npm run dev` after changing `.env`. `http://localhost:3000/api/health` shows the active database and AI provider.

### Troubleshooting
| Message | Fix |
|---|---|
| `Data source name not found` / driver error | Install *ODBC Driver 17 (or 18) for SQL Server*, or set `DB_ODBC_DRIVER` to the one you have. |
| `msnodesqlv8` missing | `npm install msnodesqlv8`. If that fails, use a SQL login: enable *SQL Server and Windows Authentication mode*, create a login, set `DB_AUTH=sql`, `DB_USER`, `DB_PASSWORD`. |
| `Login failed` | Use the same Windows user that can sign in with SSMS. |
| `Cannot open database` | Run `npm run db:setup`. |
| No SQL Server at hand | `DB_CLIENT=sqlite` uses a local file with the same schema. |

---


## Going live on a server (later)
1. Server with Node.js 22, this folder, `npm install`.
2. `.env`: `HOST=0.0.0.0`, `APP_URL=https://your-domain`, your database, and `SMTP_URL` + `MAIL_FROM` from an email
   provider so people receive their sign-up codes.
3. Put HTTPS in front (for example Caddy or nginx, or the hosting company's HTTPS option) and run `npm run prod`.
4. The server prints a ⚠ line for anything unsafe it notices (no email, no https, dev outbox requested).

---


See also [DEPLOYMENT-PLAN.md](DEPLOYMENT-PLAN.md).
