# Going live: sales.smartstitch.online

The app must run on a server that stays on (the lead engine, autosave and website-inbox polling run inside it). Use a small VPS, not Vercel or Netlify.

**Server:** any Ubuntu 22.04/24.04 VPS with 2 GB RAM (Hetzner CX22, DigitalOcean $12, Contabo). Data lives in your MongoDB Atlas, so the server holds no important data.

## 1. DNS

In your domain panel for `smartstitch.online`, add:

| Type | Name | Value |
|---|---|---|
| A | `sales` | your server's IP |

Wait until `ping sales.smartstitch.online` shows that IP.

## 2. Server setup (once)

```bash
ssh root@YOUR_SERVER_IP
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

Copy the project to the server (no `node_modules`, `.next`):

```bash
# from your PC, in the folder that contains smartstitch-sales
scp -r smartstitch-sales root@YOUR_SERVER_IP:/opt/
```

(or push to a private GitHub repo and `git clone` it into `/opt/smartstitch-sales`)

## 3. Settings

```bash
cd /opt/smartstitch-sales
cp .env.example .env
nano .env
```

Fill in at least:

```dotenv
JWT_SECRET=            # same value as the socials app, so one login works everywhere
JWT_COOKIE_NAME=ss_token
COOKIE_DOMAIN=.smartstitch.online
APP_URL=https://sales.smartstitch.online
MONGODB_URI=mongodb+srv://...
MONGODB_DB=smartstitch
ADMIN_EMAIL=...
ADMIN_PASSWORD=...
CRON_SECRET=           # any long random string
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASS=re_...
MAIL_FROM=SmartStitch <connect@smartstitch.online>
LEADS_API_KEY=...
```

Make random secrets with `openssl rand -hex 32`. Put one in `infra/searxng/settings.yml` → `server.secret_key` too.

**MongoDB Atlas:** Network Access → add the server's IP.

## 4. Start

```bash
docker compose up -d --build
docker compose logs -f app      # Ctrl+C to stop watching
```

Open https://sales.smartstitch.online. The HTTPS certificate is issued automatically on first visit (takes a few seconds).

## 5. Morning digest (daily 9:00 Karachi = 04:00 UTC)

```bash
crontab -e
```

add:

```
0 4 * * * curl -fsS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://sales.smartstitch.online/api/v1/cron/reminders > /dev/null
```

## Updating later

```bash
cd /opt/smartstitch-sales
# copy new files over (keep .env), then:
docker compose up -d --build
```

## Checks after going live

- Log in, then Settings → Data storage shows MongoDB.
- Lead engine → Settings → *Test again* says "Reachable".
- Campaigns → send a test email to yourself.
- Website form: submit once and see it appear under Leads within a minute.

## Problems

| You see | Fix |
|---|---|
| Browser can't reach the site | DNS not pointing to the server yet, or ports 80/443 closed |
| `MONGODB_DB must be "smartstitch"` | fix `.env` |
| Mongo timeout in logs | add the server IP in Atlas Network Access |
| Logged in on social., but asked to log in on sales. | `JWT_SECRET` differs between apps, or `COOKIE_DOMAIN` not set in both |
| Lead engine "Search engine not reachable" | `docker compose restart searxng`, check `settings.yml` has `json` under formats |

## Small free server (Oracle AMD Micro, 1 GB RAM)

When Oracle has no free Ampere (ARM) capacity, the always-free **VM.Standard.E2.1.Micro** works too. It is too small to build the app, so GitHub builds it:

1. Push to GitHub. **Actions → Build image** runs by itself (first time ~5 min). The image appears under your profile → **Packages**.
2. Create a GitHub token (classic) with only `read:packages`.
3. On the server, add 2 GB swap once:
   ```bash
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
4. In `.env` add `APP_IMAGE=ghcr.io/<github-user>/<repo>:latest` (lowercase).
5. Start:
   ```bash
   echo YOUR_TOKEN | docker login ghcr.io -u YOUR_GITHUB_USER --password-stdin
   docker compose pull && docker compose up -d --no-build
   ```
6. To update later: push to GitHub, wait for the Action to finish, then `docker compose pull && docker compose up -d --no-build`.
