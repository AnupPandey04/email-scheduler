import "dotenv/config";
import IORedis, { RedisOptions } from "ioredis";

export const queueName = "email-scheduler";

export function connectRedis(options: RedisOptions) {
  if (process.env.REDIS_URL) {
    return new IORedis(process.env.REDIS_URL, options);
  }

  return new IORedis({
    host: process.env.REDIS_HOST || "localhost",
    port: Number(process.env.REDIS_PORT) || 6379,
    ...options,
  });
}
