import { Queue } from "bullmq";
import { connectRedis, queueName } from "../config/redis.js";

// An HTTP request should fail promptly if Redis is offline.
export const queueConnection = connectRedis({
  maxRetriesPerRequest: 1,
  commandTimeout: 5000,
  enableOfflineQueue: false,
});

export const emailQueue = new Queue(queueName, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: { age: 24 * 60 * 60, count: 1000 },
    removeOnFail: { age: 7 * 24 * 60 * 60, count: 1000 },
  },
});

emailQueue.on("error", (error) => console.error("Email queue:", error.message));

export class QueueUnavailableError extends Error {}

export async function enqueueEmail(emailId: number, jobId: string, scheduledAt: Date) {
  if (queueConnection.status !== "ready") {
    throw new QueueUnavailableError("Redis is offline");
  }

  const delay = Math.max(0, scheduledAt.getTime() - Date.now());
  try {
    await emailQueue.add("send-email", { emailId }, { jobId, delay });
  } catch (error) {
    throw new QueueUnavailableError("Could not enqueue email", { cause: error });
  }
}

export async function removeEmailJob(emailId: number) {
  // MySQL already records the cancellation. The worker skips any leftover job.
  if (queueConnection.status !== "ready") return;

  try {
    await emailQueue.remove(`email-${emailId}`);
  } catch (error) {
    console.warn(`Could not remove cancelled job email-${emailId}`, error);
  }
}
