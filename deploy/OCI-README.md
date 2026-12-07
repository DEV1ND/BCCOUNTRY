# Oracle Cloud Always Free deployment (Someone's Heaven)

This repository is prepared to run on an ARM64 Oracle Cloud VM using Docker Compose.
No Oracle resources are created by these files. Create the VM only in the Oracle Console
and verify that every selected resource is marked Always Free before provisioning.

## Important safety and billing notes

- Have an adult account holder handle Oracle signup, identity checks, and payment-card verification. Never share card details, passwords, SSH private keys, Discord tokens, or OAuth client secrets in chat or GitHub.
- Do not click Upgrade or create paid resources. Oracle free limits and regional capacity can change. Check the Always Free label and estimated cost in the Console.
- Oracle documents that Always Free compute must be created in the tenancy home region. Ampere A1 availability is region-dependent; South Korea North (Chuncheon) is excluded in Oracle's current documentation.
- Oracle may reclaim an Always Free compute instance that meets its idle-instance criteria for seven days. Always Free is not an unconditional uptime guarantee.

## VM requirements

- Linux ARM64 (Ubuntu LTS recommended)
- An Always Free-eligible compute shape and boot volume
- Docker Engine and the Docker Compose plugin
- This Compose file binds port 3000 to localhost, not the public internet

## Prepare the VM

1. Clone this repository on the VM.
2. Create a .env file in the repository root and protect it with chmod 600 .env.
3. Set the variables listed below. Reuse the existing values from the current host; do not generate new tokens unless the old credentials have been rotated.

Required environment variables:

- DISCORD_TOKEN
- DISCORD_CLIENT_ID (the app ID)
- DISCORD_CLIENT_SECRET
- DASHBOARD_ADMIN_IDS
- DASHBOARD_URL (the HTTPS backend origin used for the Discord OAuth callback)
- DB_API_URL
- DB_API_TOKEN

Optional:

- PORT=3000
- DB_PATH=/app/data/nexus.sqlite
- GUILD_ID (only if the app's command-registration flow requires it)

DB_API_URL and DB_API_TOKEN are important: the current application synchronizes its application tables with Cloudflare D1 through this API. Keep the existing D1 endpoint and token so the same D1 data remains authoritative. Do not set SKIP_D1_INIT=1 for the migration.

## Build and run

From the repository root, run:

    docker compose up -d --build
    docker compose ps
    docker compose logs -f --tail=100

Check the local health endpoint:

    curl http://127.0.0.1:3000/health

The local SQLite file is stored in ./data/nexus.sqlite and survives container recreation because ./data is bind-mounted. Cloudflare D1 remains the shared data source when the D1 API variables are configured.

## HTTPS and dashboard routing

Do not expose port 3000 directly to the internet. The dashboard uses secure session cookies and Discord OAuth requires an exact HTTPS redirect URI in the Discord Developer Portal. Before switching traffic:

1. Configure an HTTPS reverse proxy or Cloudflare Tunnel to the VM's local 127.0.0.1:3000 service.
2. Set DASHBOARD_URL to the final HTTPS backend origin.
3. Add the exact https://YOUR_BACKEND_HOST/auth/callback redirect URI in the Discord Developer Portal.
4. Update the Cloudflare dashboard frontend API origin only after /health, Discord login, guild listing, and bot online status have all been verified.

Do not shut down the Render service until the new VM has passed those checks.
