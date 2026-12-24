# Email Scheduler

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB) ![Node.js](https://img.shields.io/badge/Node.js-367635?style=flat-square&logo=nodedotjs&logoColor=white) ![MySQL](https://img.shields.io/badge/MySQL-316A95?style=flat-square&logo=mysql&logoColor=white) ![Redis](https://img.shields.io/badge/Redis-B02522?style=flat-square&logo=redis&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-1468C9?style=flat-square&logo=docker&logoColor=white)

Write an email, pick a local send time and follow its progress from the dashboard. You can close the browser after scheduling. A background worker handles delivery and retries. You can cancel a message while it waits.

**[Quick start](#quick-start) · [Local development](#local-development) · [Delivery flow](#delivery-flow) · [API](#api) · [Tests](#tests) · [Troubleshooting](#troubleshooting)**

> [!NOTE]
> The example configuration uses [Ethereal](https://ethereal.email/) to capture test messages. Open the preview link in the worker logs to read them. They won’t reach a recipient’s personal inbox.

## Quick start

Use Git and Docker with Docker Compose. Docker runs the frontend, API, worker, MySQL and Redis. You can skip installing Node.js on your machine.

### 1. Clone the repository

```sh
git clone https://github.com/AnupPandey04/email-scheduler.git
cd email-scheduler
```

### 2. Configure the environment

Copy [`.env.example`](.env.example) to `.env` in the project root. In PowerShell, run `Copy-Item .env.example .env`. On macOS or Linux, run `cp .env.example .env`.

| Setting | What to enter |
| --- | --- |
| `JWT_SECRET` | A long, random value for signing login tokens |
| `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Separate passwords for the app and the database administrator |
| `SMTP_USER`, `SMTP_PASSWORD` | Credentials from an Ethereal test account |
| `SMTP_FROM` | Your Ethereal address in the format `Email Scheduler <your-address@ethereal.email>` |

The other defaults work for local use. Keep credentials out of Git and frontend environment variables.

### 3. Start the application

```sh
docker compose up -d --build
docker compose ps
```

The API applies database migrations at startup. Once it passes its health check, Compose starts the frontend and worker. Open [Email Scheduler](http://localhost:5173) and create an account with a password of at least eight characters.

### 4. Try a delivery and a cancellation

1. Sign in, choose **Compose** and schedule a message for two minutes from now. The browser converts your local time to UTC.
2. Schedule a second message for later. Click **Cancel** on its card and confirm that it moves to **Cancelled**.
3. Leave the dashboard open. It refreshes every 15 seconds while messages are pending. When the first message reaches **Sent**, find its Ethereal preview in the worker logs.

```sh
docker compose logs --tail=50 worker
```

Run `docker compose down` to stop the stack and keep the database and queue volumes.

## Local development

Use Node.js 22.12+ or 24 with npm. To edit the TypeScript code locally, run MySQL and Redis in Docker and start the API, worker and frontend in separate terminals.

If the full stack is running, use `docker compose down` first. Prepare the root `.env` as above, then run this command from the repository root.

```sh
docker compose up -d --wait mysql redis
```

Copy [`backend/.env.example`](backend/.env.example) to `backend/.env`. Match the database name, user, password, JWT secret and SMTP settings in the root file. Keep MySQL on `localhost:3307` and Redis on `localhost:6379`.

Start each terminal in the repository root. Finish the API setup before starting the worker.

| Terminal | Commands in order | What to expect |
| --- | --- | --- |
| 1 · API | `cd backend` → `npm ci` → `npm run db:migrate` → `npm run dev` | [API health check](http://localhost:5000/health) returns JSON |
| 2 · Worker | `cd backend` → `npm run worker` | `Email worker is ready` |
| 3 · Frontend | `cd frontend` → `npm ci` → `npm run dev` | Open the [React app](http://localhost:5173) |

The local frontend uses `http://localhost:5000/api`. In Docker, Nginx forwards `/api` to the backend instead. Leave the worker running so scheduled messages can be sent.

## Delivery flow

```mermaid
flowchart TD
    A["Scheduled"] -->|Owner cancels| B["Cancelled"]
    A -->|Worker claims the email| C["Processing"]
    C -->|SMTP accepts| D["Sent"]
    C -->|Send fails with attempts left| A
    C -->|Final attempt fails| E["Failed"]
```

- **Scheduling** · The [Express service](backend/src/services/email.service.ts) saves the message and its log in MySQL through Drizzle, then adds a delayed BullMQ job to Redis. If Redis rejects the job, the database transaction rolls back.
- **Cancellation** · The worker and the owner can each change only a `SCHEDULED` row. The first change wins. The [delivery service](backend/src/services/delivery.service.ts) skips cancelled messages and messages another worker has already claimed.
- **Retries** · The [queue](backend/src/queues/email.queue.ts) allows three attempts, with waits of about 5 and 10 seconds. You can cancel during either wait.
- **History** · The [dashboard](frontend/src/pages/Dashboard.tsx) shows all five statuses. MySQL stores the event history in `email_logs`. A `SENT` status confirms SMTP acceptance. Final inbox delivery depends on the provider.

## API

Register and sign in with a JSON body containing `email` and `password`. The login response includes `data.token`, valid for one day. Send it as `Authorization: Bearer <token>` on all email requests.

| Method | Path | Action |
| --- | --- | --- |
| GET | `/health` | Check whether the API is running |
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/emails` | Schedule a message |
| GET | `/api/emails/all` | List your emails across all statuses |
| GET | `/api/emails/scheduled` | List pending emails |
| GET | `/api/emails/sent` | List sent emails |
| GET | `/api/emails/:id` | Read one email |
| DELETE | `/api/emails/:id` | Cancel a pending email |

### Example request body for `POST /api/emails`

Set `scheduledAt` to a future time in ISO 8601 format. The example uses UTC, indicated by `Z`.

```json
{
  "recipient": "student@example.com",
  "subject": "Project demo reminder",
  "body": "Please bring the latest build to the lab.",
  "scheduledAt": "2030-01-15T04:30:00.000Z"
}
```

A successful request returns `201` with `data.emailId`, `data.jobId` and `data.scheduledAt`. Use the numeric `emailId` to fetch or cancel the message.

## Tests

Complete the local setup through `npm run db:migrate`. Use local MySQL and Redis hosts and leave `REDIS_URL` unset. Run these commands from the repository root.

```sh
npm --prefix backend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

The [four backend tests](backend/tests/scheduler.test.cjs) cover owner-only cancellation, competing workers, retries and rollback when Redis rejects a job. They use temporary rows and simulate SMTP, so they need no running worker or SMTP credentials.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Email stays `SCHEDULED` past its send time | Run `docker compose logs --tail=50 worker` or check the worker terminal. The API and worker must use the same Redis instance and MySQL database. |
| API returns `503` while scheduling | Check Redis with `docker compose ps redis`. Retry after Redis recovers. |
| API returns `409` on cancellation | Refresh the dashboard. Only a message still marked `SCHEDULED` can be cancelled. |
| Email stays `PROCESSING` after a crash | Check the SMTP provider and `email_logs` before resending. The provider may have already accepted the message. |
| Email reaches `FAILED` | Check the worker log, SMTP credentials and outbound connectivity. |

## Hosting notes

- In `backend`, run `npm ci`, `npm run build` and `npm run db:migrate`. Start the API with `npm start` and the worker in a separate process with `npm run worker:prod`.
- Both processes must use the same MySQL database and Redis instance. Set `REDIS_URL` for hosted Redis and `DB_SSL=true` for the existing hosted MySQL setup. The worker needs SMTP access.
- For a Render web service, the worker uses Render's `PORT`. Set `WORKER_PORT` to expose a separate worker health port elsewhere. If your host blocks outbound SMTP, run the worker on a machine that allows SMTP and connects to the same database and queue.
- For a separate frontend deployment, set `VITE_API_URL` to the public API URL ending in `/api` before running `npm run build`. Add the frontend origin to the CORS list in [app.ts](backend/src/app.ts) and publish `frontend/dist` with an SPA fallback to `index.html`.

This project was developed for educational and assignment purposes.
