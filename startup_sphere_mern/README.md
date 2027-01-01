# StartupSphere · MERN edition

A separate React, Express, Node and MongoDB app. All paths below are relative to **startup_sphere_mern**. The Django site, its credentials, media and its database are independent. This app does not read them.

## Try the app locally

Start in this directory with Node 24 and npm. In PowerShell run

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

Visit [the local app](http://127.0.0.1:4190). The dev command builds the interface and serves it with Express on loopback. Restart it after editing source. On the first launch mongodb-memory-server downloads MongoDB 8.3.16 to .local/mongo unless already cached. The Windows download is about 882 MB. Leave port 47179 available. This is a development replica set with local-only access, intended for synthetic data on a trusted computer.

Use a second PowerShell window in this folder to copy the randomly generated **local demo** password.

```powershell
Get-Content -Raw .local/demo-password | Set-Clipboard
```

| Username | Try this |
| --- | --- |
| founder | Open Helio Labs. Submit the draft, create a milestone, manage the team and respond to Leo's invitation. |
| mentor | Open the assigned startup, send feedback, record a decision and schedule a workshop. |
| investor | Edit investment preferences. Explore rounds and review the accepted proposal. |
| applicant | Apply for the Helio design role with a small sample PDF, then check Applications and Interviews. |
| admin | Review accounts, change mentor assignments and see collaboration status and the activity log. |
| leo, sana | Test an additional founder and mentor. |

Use separate browser profiles or an incognito window for simultaneous sessions. Sample users share the initial password on this device. Changing one account's password leaves the others untouched. A new registration has its own password. Local data lives under .local/data. Stop with Ctrl+C before restarting. Never expose the demo through a public tunnel.

## Workflow notes

- Use Ctrl+K or / for search. Profile, theme, alerts and account settings are accessible from the header and sidebar.
- The founder owns the workspace. A user can belong to several startups. Open Startups to choose one. Invite an existing account by email. For someone without an account, send the generated private code to that person independently. They must sign up using the invited address and enter the code within seven days. Verify invitees' identities before granting access.
- Ideas go from draft through submission and review to a reasoned decision. Milestones have their own progress and due dates. Mentors and administrators can score five evaluation criteria.
- Team documents are private by default. Owners can explicitly share pitch decks with investors during open rounds. Private files and résumés download through authenticated API endpoints. Office and PDF documents are limited to 5 MB. Images use JPEG, PNG or WebP up to 8 MB. File signature checks do not scan for malware.
- Network has separate discovery, investor, sent, received and connected views. Both sides must agree before a direct conversation opens. Drafts remain in memory as you switch conversations. Read receipts and inbox counts update through server-sent events. History loads in groups of 50. Search covers loaded messages. Enter sends and Shift+Enter inserts a line break.
- Calendar times appear in the browser's local time zone. Funding and job deadlines use inclusive UTC dates. Funding amounts are commitments in USD. The app does not transfer money. Hiring activates team membership, and terminal hiring decisions cancel pending interviews.
- Public self-registration excludes administrators. Admins can view status metadata for collaborations. Access to direct messages requires participation, including for administrators.

## Demo economy and moderation

Amounts are simulated USD. No payment or legal ownership transfer takes place. Existing and new investors start with $1,000,000. Other roles start with $50,000. Wallet balances and transactions are private to the account. The first transaction persists the balance in MongoDB.

- Founders open My startup, invite teammates or hire applicants and pay each member once per calendar month from the founder's wallet. The pay month labels an immediate transfer.
- Investors can edit their investment profile in My profile, pause directory enquiries or opt into a public link. The signed-out view excludes contact email, phone, account ID, wallet and private records. Only publish information you want anyone to read.
- Direct offers start on the startup page. Sending a note allows the founder to open a conversation. An investor can withdraw a pending offer. Acceptance checks funds again and immediately transfers simulated funds for the requested portion of the original 100% founder share. Oversized competing offers expire. Round proposals remain expressions of interest with no transfer.
- Reports go to Administration → Reports. Administrators may dismiss, warn or suspend with a simulated fine of up to $50,000. Suspension cancels pending offers and pauses hiring, investment and most startup edits. The owner can pay in My startup. An administrator can waive a fine if needed. Both actions restore access.

## Verify

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
npm.cmd run test:workflows
```

Tests start temporary loopback replica sets and create synthetic records. The browser suite uses installed Chrome by default. For Edge, set BROWSER_CHANNEL to msedge. Browser checks capture local screenshots under .local/screens. Neither suite connects to the dev data or an external database.

## Publish a MERN release

[The MERN app](https://startupsphere-mern.vercel.app) serves the React build from Vercel. The web service on Render runs Express. Both use `startup_sphere_mern/` on `codex/mern-workspace`. A push that changes this folder triggers independent deployments. Keep Django on its existing release branch. No merge into `main` is needed.

After testing and committing your MERN changes on `codex/mern-workspace`, run

```powershell
git push origin codex/mern-workspace
```

Check the deployed commit in [Vercel](https://vercel.com/vineetz/startupsphere-mern/deployments) and [Render Events](https://dashboard.render.com/web/srv-dcogh74s728c73927ue0). [The liveness endpoint](https://startupsphere-mern.vercel.app/live) reports the mode. Expect `workspace` and a successful [database health check](https://startupsphere-mern.vercel.app/health) for a full release. A landing-only preview returns `landing` and disables the API with HTTP 503.

Vercel forwards `/api/*`, `/health` and `/live` to Render using `vercel.json`. Keep the browser on the production frontend domain for cookie sessions. The Render root redirects there. If the frontend domain changes, update APP_ORIGIN on Render. If the API hostname changes, update the rewrite destinations. Keep API changes backward compatible while builds roll out. A free Render service can take a minute to wake after idle time.

Run `npm run test:deployed` after both services finish deploying. This separate, read-only check uses the public URLs and needs no credentials. It checks the redirect, the frontend bundle, the API, Atlas connectivity and signed-out access. If a deployment appears only as a preview, check that Vercel's production environment tracks `codex/mern-workspace`.

## Production configuration

Use the dedicated StartupSphere MERN project in MongoDB Atlas. Restrict the app user to read and write access on the MERN database. Keep Atlas network access limited to the approved outbound ranges under Render's Connect menu. These ranges are shared by the region. Review them when moving regions. Store secrets only in the MERN service environment. Never copy Django credentials, development accounts or database files into this service.

| Variable | Value |
| --- | --- |
| MERN_MONGO_URI | Atlas SRV connection string with credentials and authSource=admin |
| MERN_DATABASE | startupsphere_mern or startupsphere_mern followed by an underscore and alphanumeric suffix |
| APP_ORIGIN | Set to https://startupsphere-mern.vercel.app for this deployment. Omit only for single-host Render testing |
| MERN_LANDING_ONLY | Leave unset or set to 0 for the workspace. A value of 1 enables a public preview only if MERN_MONGO_URI is absent |
| PORT | Port assigned by the platform |
| MERN_PROXY_HOPS | Set to 1 only for a single trusted reverse proxy that rewrites forwarded addresses |
| SMTP_URL, MAIL_FROM | Optional mail transport and sender for password reset |

Build with `npm ci --include=dev --ignore-scripts && npm run build`. Start with `npm start` and check /health. Production starts without demo data. Members can register directly. To provision the first administrator, temporarily pass ADMIN_NAME, ADMIN_EMAIL, ADMIN_USERNAME and a unique ADMIN_PASSWORD via a trusted secret manager to `npm run admin`. Remove these environment values after provisioning. For administrator-assisted recovery, independently verify the person's identity then run `npm run admin -- reset` with their lowercase ADMIN_USERNAME and a new ADMIN_PASSWORD. This invalidates active sessions.

## Limits before a public rollout

The API returns a role-filtered workspace snapshot. Lists are paginated in the client except chat history. Alerts and activity history are capped at 100 items per snapshot. Use server-side cursor pagination and measure response sizes before scaling. The event stream and request limits are per process. Add shared coordination for a multi-instance setup. Configure SMTP, verified email ownership, file scanning, monitoring, storage quotas and restore-tested backups before accepting untrusted public uploads or sensitive records. The development server is for test data only.
