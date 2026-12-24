import http from "node:http";
import { Worker } from "bullmq";
import { connectRedis, queueName } from "../config/redis.js";
import { deliverEmail } from "../services/delivery.service.js";

const worker = new Worker<{ emailId: number }>(
  queueName,
  async (job) => {
    const canRetry = job.attemptsMade + 1 < (job.opts.attempts ?? 1);
    return deliverEmail(job.data.emailId, canRetry);
  },
  {
    connection: connectRedis({ maxRetriesPerRequest: null }),
    concurrency: 2,
  }
);

worker.on("ready", () => console.log("Email worker is ready"));
worker.on("failed", (job, error) => {
  console.error(`Job ${job?.id} failed:`, error.message);
});
worker.on("error", (error) => console.error("Email worker:", error.message));

// Let an active SMTP request finish during a normal restart.
async function shutdown() {
  await worker.close();
  process.exit(0);
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

// Render web services need a health port. Local workers can run without one.
const port = process.env.WORKER_PORT || (process.env.RENDER && process.env.PORT);
if (port) {
  http
    .createServer((_req, res) => {
      res.end("Email worker is running");
    })
    .listen(Number(port), "0.0.0.0");
}
