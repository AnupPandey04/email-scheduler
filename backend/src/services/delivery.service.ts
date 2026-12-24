import { and, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { emails, emailLogs } from "../db/schema.js";
import { sendEmail } from "./mail.service.js";

async function claimEmail(emailId: number) {
  return db.transaction(async (tx) => {
    // A cancelled, completed or already claimed email must never be sent here.
    const [result] = await tx
      .update(emails)
      .set({ status: "PROCESSING", updatedAt: new Date() })
      .where(and(eq(emails.id, emailId), eq(emails.status, "SCHEDULED")));

    if (!result.affectedRows) return null;

    await tx.insert(emailLogs).values({
      emailId,
      event: "PROCESSING",
      message: "Worker started processing email",
    });

    const [email] = await tx.select().from(emails).where(eq(emails.id, emailId));
    return email;
  });
}

export async function deliverEmail(emailId: number, canRetry: boolean, send = sendEmail) {
  const email = await claimEmail(emailId);
  if (!email) return { skipped: true };

  let result;
  try {
    result = await send(email);
  } catch (error) {
    const message = error instanceof Error ? error.message : "SMTP error";

    await db.transaction(async (tx) => {
      await tx
        .update(emails)
        .set({
          status: canRetry ? "SCHEDULED" : "FAILED",
          errorMessage: message,
          updatedAt: new Date(),
        })
        .where(eq(emails.id, emailId));

      await tx.insert(emailLogs).values({
        emailId,
        event: canRetry ? "RETRY" : "FAILED",
        message,
      });
    });

    throw error; // BullMQ handles the delay before the next attempt.
  }

  // Once SMTP accepts the message, a logging error must not trigger a resend.
  const sentAt = new Date();
  await db
    .update(emails)
    .set({ status: "SENT", sentAt, updatedAt: sentAt, errorMessage: null })
    .where(eq(emails.id, emailId));

  await db.insert(emailLogs).values({
    emailId,
    event: "SENT",
    message: `Message ID: ${result.messageId}`,
  });

  if (result.previewUrl) console.log("Ethereal preview:", result.previewUrl);
  return result;
}
