# Email Scheduler

Schedule a plain-text email, cancel it while it is waiting, and track its status on a React dashboard. Express handles requests, MySQL stores emails and their history, and a BullMQ worker sends due messages through Nodemailer.

The example settings use [Ethereal](https://ethereal.email/). It captures test messages in a preview inbox. Recipients will not receive them in their personal inboxes.

## Run with Docker Compose

1. Install Docker with Docker Compose and start Docker.
2. Copy `.env.example` to `.env` in the project root. On Windows PowerShell, run `Copy-Item .env.example .env`.
3. Replace the sample passwords and JWT secret. Set `SMTP_USER` and `SMTP_PASSWORD` to your Ethereal credentials. For `SMTP_FROM`, use your Ethereal address, for example `Email Scheduler <your-address@ethereal.email>`.
4. From the project root, run the following command.

```sh
docker compose up --build
```

Open [the dashboard](http://localhost:5173) and create an account. The API applies the MySQL migrations before the worker starts. Nginx forwards browser requests under `/api` to the backend.

To stop the services and keep the local data, run `docker compose down`.

## Run the code locally

Use Node.js 22.12+ or 24, npm, MySQL 8.4 and Redis 7. Run these commands from the project root. If the full Docker stack is running, stop it first to free the application ports.

1. Set up the root `.env` as described above. Start only MySQL and Redis.

   ```sh
   docker compose up -d --wait mysql redis
   ```

2. Copy `backend/.env.example` to `backend/.env`. Match the database name, user and password in the root file. Set the JWT secret and SMTP details. Keep MySQL on port `3307` and Redis on `6379` for the local containers.

3. Install the backend packages, create the tables and start the API.

   ```sh
   cd backend
   npm ci
   npm run db:migrate
   npm run dev
   ```

4. In a second terminal, start the worker. Leave this terminal open while testing delivery.

   ```sh
   cd backend
   npm run worker
   ```

5. In a third terminal, start the frontend.

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

The [frontend](http://localhost:5173) uses `http://localhost:5000/api` by default. The [API health check](http://localhost:5000/health) confirms that Express is running. The local worker needs no HTTP port.

Keep both `.env` files private. The frontend only needs `VITE_API_URL` if the API is hosted elsewhere.

## Try it

1. Create an account with a password of at least eight characters, then sign in.
2. Choose **Compose**, enter a recipient, subject and message, and pick a time two minutes ahead. The browser converts your local time to UTC.
3. Schedule another message and cancel it from the dashboard. It should appear under **Cancelled**.
4. Watch the first message move to **Sent**. Open the Ethereal preview link in the worker output. The dashboard refreshes every 15 seconds while messages are pending.

## How delivery works

| Status | Meaning |
| --- | --- |
| SCHEDULED | The email is waiting for its send time or a retry. The owner can cancel it. |
| PROCESSING | A worker has claimed the email and started delivery. |
| SENT | The SMTP server accepted the message. Inbox delivery is not guaranteed. |
| FAILED | The final send attempt failed. |
| CANCELLED | The owner cancelled before a worker claimed the email. |

- [Scheduling and cancellation](backend/src/services/email.service.ts) run in MySQL transactions. If Redis rejects a job, the new email and its log are rolled back.
- [The worker](backend/src/workers/email.worker.ts) runs due jobs. [Delivery](backend/src/services/delivery.service.ts) starts only when the worker changes the row from `SCHEDULED` to `PROCESSING`. A cancelled job left in Redis is skipped.
- [BullMQ](backend/src/queues/email.queue.ts) allows three attempts. After the first two failures it waits roughly 5 and 10 seconds. The owner can cancel during either wait.
- The `email_logs` table records status changes and retries. If a worker stops abruptly during SMTP delivery, an email may remain in `PROCESSING`. Check the SMTP provider and logs before resending.

## API

Register or log in with a JSON body containing `email` and `password`. Pass the login token as `Authorization: Bearer <token>` for email requests.

| Method | Path | Action |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Get a token valid for one day |
| POST | `/api/emails` | Schedule an email using `recipient`, `subject`, `body` and a future ISO date in `scheduledAt` |
| GET | `/api/emails/all` | List your emails across all statuses |
| GET | `/api/emails/scheduled` | List pending emails |
| GET | `/api/emails/sent` | List sent emails |
| GET | `/api/emails/:id` | Read one email |
| DELETE | `/api/emails/:id` | Cancel a pending email |

## Checks

With the local MySQL and Redis services running, complete the backend setup through `npm run db:migrate`. Run `npm test` in `backend`. The tests use local connections, create temporary records and simulate SMTP. No worker or SMTP credentials are needed for the tests.

In `frontend`, run `npm run lint` and `npm run build`.

## Hosting notes

- In `backend`, run `npm ci`, `npm run build` and `npm run db:migrate`. Start the API with `npm start` and the worker in a separate process with `npm run worker:prod`.
- Both processes must use the same MySQL database and Redis instance. Set `REDIS_URL` for hosted Redis and `DB_SSL=true` for the existing hosted MySQL setup. The worker needs SMTP access.
- For a Render web service, the worker uses Render's `PORT`. Set `WORKER_PORT` to expose a separate worker health port elsewhere. If your host blocks outbound SMTP, run the worker on a machine that allows SMTP and connects to the same database and queue.
- For a separate frontend deployment, set `VITE_API_URL` to the public API URL ending in `/api` before running `npm run build`. Add the frontend origin to the CORS list in [app.ts](backend/src/app.ts) and publish `frontend/dist` with an SPA fallback to `index.html`.

This project was developed for educational and assignment purposes.
