# Delica

A marketplace for custom pastries in Algeria. A customer describes an order once. Delica matches it with independent bakeries, splits large orders between up to four of them, and nothing is baked before the customer approves a sample photo.

Three separate apps, which share one database and one API:

| App | Address | Start file (Windows) | For |
| --- | --- | --- | --- |
| Marketplace | http://localhost:3000 | `Start Marketplace.cmd` | Customers: search, order, approve samples, track, review, report a problem |
| Delica Kitchen | http://localhost:3001 | `Start Delica Kitchen.cmd` | Bakers, mobile first, with explanations in Darija that can be listened to |
| Admin Console | http://localhost:3002 | `Start Admin Console.cmd` | The Delica team: approvals, orders, matching, moderation, disputes, audit history |

## Try it online

| App | Link |
| --- | --- |
| Marketplace | https://delica-marketplace.vercel.app |
| Delica Kitchen | https://delica-kitchen.vercel.app |
| Admin Console | https://delica-console.vercel.app |

Press **Fill in the sample account** on the sign-in page. This is a public demo: everyone can open the Admin Console and see what others enter, so do not use real personal details. The sample accounts cannot be blocked or get another password, password reset is off, and a video or PDF can be up to 4 MB.

## Run it on your computer

You need Node.js 22.12 or newer. Docker and PostgreSQL are not needed.

**Double-click the start file of the app you want.** The three files are in the main folder of this project. Your browser opens when it is ready. You can start one, two or all three, in any order.

- Each app has its own window. Closing it stops that app only.
- A small window called "Delica database and API" opens by itself with the first app. All three apps need it, so keep it open. Close it last.
- The first start on a new computer takes a few minutes: it installs the packages, writes the settings file `.env`, creates the database and adds the sample data.
- Each app has its own sign-in, so you can be a customer, a baker and an admin at the same time.

In a terminal, or on a Mac or Linux, use these in the main folder instead. They do the same:

```
npm run marketplace
npm run kitchen
npm run admin
```

To use your own PostgreSQL, change `DATABASE_URL` in `.env`.

### Sample accounts

| Who | Sign in at | Name | Secret |
| --- | --- | --- | --- |
| Customer | Marketplace | `amira@delica.test` | `Delica2026!` |
| Baker | Delica Kitchen | `0550 00 00 01` | PIN `2580` |
| Lead admin | Admin Console | `admin@delica.test` | `Delica2026!`, then a 6-digit code |
| Admin | Admin Console | `yacine@delica.test` | `Delica2026!`, then a 6-digit code |

Outside production no email or SMS is sent. The code is written to the API log, and with `EXPOSE_DEV_CODES=true` it is also shown on the sign-in page.

To delete everything and start again with fresh sample data: `npm run db:seed -- --reset`.

## Run it with Docker

This starts PostgreSQL, the API and the apps. A `setup` container creates the tables and adds the sample data first.

1. Copy `.env.example` to `.env`, and put a random `JWT_SECRET` in it. This prints one:
   ```
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
2. Start everything, or add a name (`marketplace`, `kitchen` or `admin`) to start one app with the database and the API.
   ```
   docker compose up --build
   ```

The addresses are the same as above. Stop with `docker compose down`. Add `-v` to delete the data as well.

## Put it online

Set these in the environment (or in `.env` for Compose), then build the images again. The addresses are written into the builds.

| Setting | Value |
| --- | --- |
| `NODE_ENV` | `production`. No sample data is added, and `--reset` is refused. |
| `MARKETPLACE_URL`, `KITCHEN_URL`, `ADMIN_URL` | The public `https://` address of each app, such as `https://delica.example`, `https://kitchen.delica.example` and `https://admin.delica.example`. Sign-in cookies become https-only. |
| `JWT_SECRET`, `POSTGRES_PASSWORD` | Your own long random values |
| `EXPOSE_DEV_CODES` | `false`. The API does not start with `true` in production. |
| `CODE_WEBHOOK_URL` | **Needed for admin sign-in and password reset.** Receives `{ channel, to, message }` for each code. Connect it to your SMS or email provider. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Creates the first lead admin. Remove them after the first start. |

Also:

- Put a proxy with HTTPS in front of the `marketplace`, `kitchen` and `admin` containers. It must set `X-Forwarded-For`, because request limits are per visitor. The API needs no public address.
- Back up the `database` and `uploads` volumes. Uploads include register documents of bakeries.
- Run one API container. A job inside it closes offers that were not answered in time, and request limits are counted in its memory. For more containers, move both out first.

### On Vercel

The online version has four Vercel projects, one for each folder in `apps`: `delica-marketplace`, `delica-kitchen`, `delica-console` (from `apps/admin`) and `delica-api`. Each folder has a `vercel.json`. The database is Neon and uploads go to a private Vercel Blob store, both connected to `delica-api`.

To publish a change, run this in the main folder, once for each project that changed. The API also updates the tables:

```
npx vercel deploy --prod --project delica-api
```

The settings are in each project under Environment Variables. The API needs `JWT_SECRET`, `INTERNAL_KEY`, `DEMO_MODE` and the three app addresses. The apps need `API_URL`, `DEMO_MODE` and the three addresses, and the marketplace also needs the same `INTERNAL_KEY`. The apps read theirs while they are built, so publish them again after a change.

## Commands

| Command | What it does |
| --- | --- |
| `npm run marketplace`, `kitchen`, `admin` | Starts one app, with the database and the API when they are not running yet. All reload on changes. |
| `npm run services` | Starts only the database (port 5433) and the API (port 4000) |
| `npm run typecheck` | Checks the types in all packages |
| `npm run lint` | Runs ESLint |
| `npm test` | Runs the API tests on their own temporary PostgreSQL (port 5434), so your data is never touched. Set `TEST_DATABASE_URL` to use another server. |
| `npm run build` | Production builds of the API and the three apps |
| `npm run db:migrate:dev -w @delica/api` | Creates a migration after a change in `schema.prisma` |
| `npm run icons -w @delica/ui` | Collects the interface icons again (names are in `scripts/build-icons.mjs`) |
| `npm run app-icons -w @delica/ui` | Draws the home screen icons from the logo |

## Where things are

```
apps/api          Fastify, Prisma, PostgreSQL
  prisma/         schema, migrations, sample data
  src/routes/     auth, public, shared, customer, baker, admin
  src/lib/        sign-in, matching and allocation, uploads, insights
  test/           integration tests against a real database
apps/marketplace  Next.js (App Router), Tailwind CSS, TanStack Query
apps/kitchen      the same, for bakers
apps/admin        the same, for the Delica team
  src/app/        routes
  src/components/ the screens of that app
packages/ui       used by the three apps: buttons and fields, sign-in forms, API client,
                  design tokens from Figma (styles.css), logo, photos, service worker, Next.js settings
packages/shared   Zod schemas, labels, matching rules and types used by the API and the apps
scripts           what the start files run
```

The browser only talks to the app it has open, which forwards `/api` to the API and says which app is asking. Each app accepts one kind of account and has its own sign-in cookies. Sign-in uses http-only cookies: a 10-minute access token and a refresh token that changes every time it is used.

## Good to know

- **Matching and assistants are rules, not a language model.** Matching scores bakeries on speciality (40 %), free capacity (30 %), reputation (20 %) and distance (10 %). The baker's assistant, the order explanations and the review summary use fixed texts and word lists in `packages/shared`.
- **Listening uses the voices of the device.** There is no Algerian Arabic voice on most phones, so a French voice reads the Darija text.
- **No money moves through Delica.** Customers pay the bakeries directly. Refund decisions are recorded, not paid.
- **Notifications are inside the app.** There are no push messages, and pages ask for news every few seconds instead of using a socket.
- **Installing an app** works from the browser menu on a phone or computer, over `https` or on `localhost`, and only with a production build. Without a connection, an offline page is shown.
