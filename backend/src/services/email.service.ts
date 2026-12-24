import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { emails, emailLogs } from "../db/schema.js";
import { enqueueEmail, removeEmailJob } from "../queues/email.queue.js";

interface ScheduleEmailInput {
  userId: number;
  recipient: string;
  subject: string;
  body: string;
  scheduledAt: Date;
}

export async function scheduleEmail(input: ScheduleEmailInput) {
  // Roll back the email and its log if Redis rejects the job.
  return db.transaction(async (tx) => {
    const [result] = await tx.insert(emails).values(input);
    const emailId = result.insertId;
    const jobId = `email-${emailId}`;

    await tx.update(emails).set({ jobId }).where(eq(emails.id, emailId));
    await tx.insert(emailLogs).values({
      emailId,
      event: "SCHEDULED",
      message: "Email scheduled successfully",
    });

    await enqueueEmail(emailId, jobId, input.scheduledAt);
    return { emailId, jobId, scheduledAt: input.scheduledAt };
  });
}

export async function getScheduledEmails(userId: number) {
  return db
    .select()
    .from(emails)
    .where(and(eq(emails.userId, userId), eq(emails.status, "SCHEDULED")))
    .orderBy(emails.scheduledAt);
}

export async function getSentEmails(userId: number) {
  return db
    .select()
    .from(emails)
    .where(and(eq(emails.userId, userId), eq(emails.status, "SENT")))
    .orderBy(desc(emails.sentAt));
}

export async function getAllEmails(userId: number) {
  return db
    .select()
    .from(emails)
    .where(eq(emails.userId, userId))
    .orderBy(desc(emails.updatedAt), desc(emails.id));
}

export async function getEmailById(userId: number, emailId: number) {
  const [email] = await db
    .select()
    .from(emails)
    .where(and(eq(emails.id, emailId), eq(emails.userId, userId)));

  return email;
}

export async function cancelScheduledEmail(userId: number, emailId: number) {
  const cancelled = await db.transaction(async (tx) => {
    // Only one of cancellation and the worker can change a scheduled row.
    const [result] = await tx
      .update(emails)
      .set({ status: "CANCELLED", updatedAt: new Date() })
      .where(
        and(
          eq(emails.id, emailId),
          eq(emails.userId, userId),
          eq(emails.status, "SCHEDULED")
        )
      );

    if (!result.affectedRows) return false;

    await tx.insert(emailLogs).values({
      emailId,
      event: "CANCELLED",
      message: "Scheduled email cancelled by user",
    });
    return true;
  });

  if (cancelled) await removeEmailJob(emailId);
  return cancelled;
}
