# Putting the CRM live

The CRM needs two things online: the **app** and a **PostgreSQL database**. Both options below redeploy automatically every time a change is merged into `main` on GitHub.

Before you start:
- Merge the open pull request so `main` has the latest code.
- Decide the **email and a temporary password for the first admin** (you). You will change the password at first sign-in.

---

## Option A: Railway (recommended, about $5/month)

1. Go to **https://railway.com** and click **Login** → **Login with GitHub**.
2. Choose the **Hobby** plan ($5/month, includes $5 of usage, which covers a small team).
3. Click **New Project** → **Deploy from GitHub repo**. If asked, click **Configure GitHub App** and give Railway access to the **Gujarat-Sales-CRM** repository. Select it.
   The first build may fail because there is no database yet. That is expected.
4. In the project canvas, click **+ Create** (top right) → **Database** → **Add PostgreSQL**.
5. Click the **Gujarat-Sales-CRM** box → **Variables** tab → **+ New Variable**, and add these one at a time:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (type it exactly, Railway links it to the database) |
   | `AUTH_SECRET` | `${{secret(48)}}` (Railway generates a random secret) |
   | `ADMIN_EMAIL` | your email |
   | `ADMIN_PASSWORD` | a temporary password, at least 8 characters |
   | `ADMIN_NAME` | your name |

6. Still on the app box: **Settings** tab → **Networking** → **Generate Domain**. You get an address like `gujarat-sales-crm-production.up.railway.app`.
7. Click **Deploy** (or **Redeploy** under the Deployments tab). Wait until it shows **Active** (2–4 minutes).
8. Open the address, sign in with `ADMIN_EMAIL` and the temporary password, and set your own password.

## Option B: Vercel Pro + Neon ($20/month for Vercel; Neon has a free tier)

Vercel's free Hobby plan is for personal, non-commercial use only, so a company CRM needs **Pro**.

1. Go to **https://vercel.com** → **Sign Up** → **Continue with GitHub**, and choose **Pro**.
2. **Add New…** → **Project** → find **Gujarat-Sales-CRM** → **Import**. (If it isn't listed, click **Adjust GitHub App Permissions** and allow the repository.)
3. Open **Environment Variables** on the import screen and add:

   | Name | Value |
   |---|---|
   | `AUTH_SECRET` | a long random string (40+ letters and numbers) |
   | `ADMIN_EMAIL` | your email |
   | `ADMIN_PASSWORD` | a temporary password, at least 8 characters |
   | `ADMIN_NAME` | your name |

   Click **Deploy**. The first deploy fails because there is no database yet. That is expected.
4. In the project: **Storage** tab → **Create Database** → **Neon** (Serverless Postgres) → **Continue**. Pick region **Singapore (aws-ap-southeast-1)** and the free plan, then **Connect** it to this project for all environments. This adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you.
5. **Deployments** tab → **⋯** on the latest deployment → **Redeploy**.
6. Open the `…vercel.app` address, sign in with `ADMIN_EMAIL` and the temporary password, and set your own password.

---

## After it's live

- **Add your team:** Team Management → **Add user**. Set each person's role, reporting manager and (for State Heads / RSMs) the states they cover. The password you set is temporary: they choose their own at first sign-in.
- **Load existing schools:** Import / Export → download the template → fill it in → **Check file** → **Import**.
- **Review the settings:** Settings → lead sources, channels, programmes and the opportunity approval limit.
- **Custom address (optional):** for something like `crm.yourcompany.in`, add it under Railway *Settings → Networking → Custom Domain* or Vercel *Settings → Domains*, then add the CNAME record they show at your domain provider.
- You can delete the `ADMIN_PASSWORD` variable once you've signed in. It is only used when the database has no users.

## Technical notes

- Every deploy runs `scripts/release.sh`: `prisma migrate deploy`, then the seed. The seed is idempotent. It adds missing master data and creates the first admin only when there are no users.
- Railway runs migrations at start (`npm run start:prod`); Vercel runs them during the build (`npm run vercel-build`).
- Uploaded photos and documents are stored in Postgres. Photos are resized in the browser to about 1600px before upload, and files are limited to 4 MB.
- Vercel functions are pinned to Singapore (`vercel.json`) to sit next to a Singapore Neon database.
