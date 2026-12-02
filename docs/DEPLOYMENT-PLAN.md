# Putting ScamShield AI online (after the Tech Expo)

Today the app runs on your laptop (localhost), so only people using your laptop can use it or send feedback.
To collect feedback from anyone, the app needs a server, an online database, a web address and real email.
The code is ready for this: nothing in the feedback feature changes when you move online.

## Recommended setup (fits your app: it already supports SQL Server)
| Piece | Service | Why |
|---|---|---|
| App server | **Azure App Service** (Linux, Node 22) | Runs `npm run start:prod`; student credit available |
| Database | **Azure SQL Database** (serverless / free offer) | Your app already speaks SQL Server; migrations run automatically |
| Email | Any SMTP provider (e.g. SendGrid, Brevo, Microsoft 365) | Sign-up codes and invitations (`SMTP_URL`, `MAIL_FROM`) |
| Address | `yourapp.azurewebsites.net`, later your own domain | HTTPS is included |

Cheaper/simpler alternative for a pilot: Render or Railway with SQLite on a persistent disk (one server only,
`DB_CLIENT=sqlite`, `SQLITE_FILE=/data/scamshield.sqlite`). Move to Azure SQL when more people use it.

## Steps
1. **Accounts** — create an Azure account (Azure for Students if available). Never put passwords or keys in the code.
2. **Database** — create an Azure SQL Database. Allow access from Azure services. Use a **SQL login** (`DB_AUTH=sql`),
   because Windows Authentication only works on your own PC.
3. **App** — create an App Service (Linux, Node 22). Connect it to your code (GitHub or zip deploy).
   Build command: `npm ci && npm run build` · Start command: `npm run start:prod`
4. **Settings** (App Service → Configuration; these replace your .env online):
   `NODE_ENV=production` · `HOST=0.0.0.0` · `APP_URL=https://<your-app>.azurewebsites.net`
   `DB_CLIENT=mssql` · `DB_SERVER` · `DB_NAME` · `DB_AUTH=sql` · `DB_USER` · `DB_PASSWORD`
   `AI_PROVIDER=claude` · `ANTHROPIC_API_KEY` · `ANTHROPIC_MODEL=claude-haiku-5-5`
   `SMTP_URL` · `MAIL_FROM` · `FEEDBACK_ADMINS=<your email>` · leave `DEV_OUTBOX` unset (it is off on a public server)
5. **First start** — run `npm run db:setup` once (or let the server apply migrations on start), then `npm run db:check`.
6. **Check** — register with a real email, verify the code arrives, run one investigation, send one rating feedback,
   open `/feedback` with your admin email.
7. **Privacy & trust before inviting the public** — publish a privacy notice (what is stored: account, saved history
   only if chosen, rating feedback, message text only if the user ticks "share"); set a retention period;
   add a contact email (`web/src/lib/site.ts` → CONTACT_EMAIL). Check your school/organization rules.
8. **Operations** — turn on daily database backups, App Service logs and an alert for errors; set a monthly
   budget alert for Azure and for the Anthropic API.

## What I can do for you later
Prepare the deployment files and a checklist with you, and test the online version once your accounts exist.
I cannot create cloud accounts or enter payment details for you.
