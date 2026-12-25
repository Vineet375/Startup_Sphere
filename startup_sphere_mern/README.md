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

## Verify

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

Tests start temporary loopback replica sets and create synthetic records. The browser suite uses installed Chrome by default. For Edge, set BROWSER_CHANNEL to msedge. Browser checks capture local screenshots under .local/screens. Neither suite connects to the dev data or an external database.

## Separate production setup

No production MERN service is provisioned by this repository. Host the **startup_sphere_mern** folder as an independent Node service. Use a fresh MongoDB replica set or Atlas database with its own restricted user, TLS and backups. Never use the existing Django database or secrets. Use a dedicated hostname, HTTPS and same-origin requests. Set these variables in the new service only.

| Variable | Value |
| --- | --- |
| MERN_MONGO_URI | New replica set or Atlas connection string |
| MERN_DATABASE | startupsphere_mern or startupsphere_mern followed by an underscore and alphanumeric suffix |
| APP_ORIGIN | Public HTTPS origin without a path |
| PORT | Port assigned by the platform |
| MERN_PROXY_HOPS | Set to 1 only for a single trusted reverse proxy that rewrites forwarded addresses |
| SMTP_URL, MAIL_FROM | Optional mail transport and sender for password reset |

Build with `npm ci --include=dev --ignore-scripts && npm run build`. Start with `npm start` and check /health. Production starts without demo data. To provision the first account, temporarily pass ADMIN_NAME, ADMIN_EMAIL, ADMIN_USERNAME and a unique ADMIN_PASSWORD via a trusted secret manager to `npm run admin`. Remove these environment values after provisioning. For administrator-assisted recovery, independently verify the person's identity then run `npm run admin -- reset` with their lowercase ADMIN_USERNAME and a new ADMIN_PASSWORD. This invalidates active sessions.

## Limits before a public rollout

The API returns a role-filtered workspace snapshot. Lists are paginated in the client except chat history. Alerts and activity history are capped at 100 items per snapshot. Use server-side cursor pagination and measure response sizes before scaling. The event stream and request limits are per process. Add shared coordination for a multi-instance setup. Configure SMTP, verified email ownership, file scanning, monitoring, storage quotas and restore-tested backups before accepting untrusted public uploads or sensitive records. The development server is for test data only.
