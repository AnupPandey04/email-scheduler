import { Request, Response } from "express";
import {
  scheduleEmail,
  getScheduledEmails,
  getSentEmails,
  getAllEmails,
  getEmailById,
  cancelScheduledEmail,
} from "../services/email.service.js";
import { isEmail } from "../validation.js";

// The authentication middleware sets userId for every email route.
type EmailResponse = Response<unknown, { userId: number }>;

export async function createScheduledEmail(req: Request, res: EmailResponse) {
  const { recipient, subject, body, scheduledAt } = req.body ?? {};

  if (typeof recipient !== "string" || !isEmail(recipient.trim())) {
    return res.status(400).json({ success: false, message: "Invalid recipient email" });
  }

  if (typeof subject !== "string" || !subject.trim() || subject.length > 255) {
    return res.status(400).json({
      success: false,
      message: "Subject must be between 1 and 255 characters",
    });
  }

  if (typeof body !== "string" || !body.trim() || body.length > 10000) {
    return res.status(400).json({
      success: false,
      message: "Message must be between 1 and 10,000 characters",
    });
  }

  const time = typeof scheduledAt === "string" ? Date.parse(scheduledAt) : NaN;
  // MySQL TIMESTAMP stores seconds up to January 2038.
  if (!Number.isFinite(time) || time > Date.parse("2038-01-19T03:14:07Z")) {
    return res.status(400).json({ success: false, message: "Invalid scheduled time" });
  }

  if (time <= Date.now()) {
    return res.status(400).json({
      success: false,
      message: "Scheduled time must be in the future",
    });
  }

  const data = await scheduleEmail({
    userId: res.locals.userId,
    recipient: recipient.trim(),
    subject: subject.trim(),
    body,
    scheduledAt: new Date(time),
  });

  return res
    .status(201)
    .json({ success: true, message: "Email scheduled successfully", data });
}

export async function getScheduled(_req: Request, res: EmailResponse) {
  const data = await getScheduledEmails(res.locals.userId);
  return res.json({ success: true, data });
}

export async function getSent(_req: Request, res: EmailResponse) {
  const data = await getSentEmails(res.locals.userId);
  return res.json({ success: true, data });
}

export async function getAll(_req: Request, res: EmailResponse) {
  const data = await getAllEmails(res.locals.userId);
  return res.json({ success: true, data });
}

export async function getSingleEmail(req: Request, res: EmailResponse) {
  const emailId = Number(req.params.id);
  if (!Number.isSafeInteger(emailId) || emailId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid email ID" });
  }

  const data = await getEmailById(res.locals.userId, emailId);
  if (!data) {
    return res.status(404).json({ success: false, message: "Email not found" });
  }

  return res.json({ success: true, data });
}

export async function cancelEmail(req: Request, res: EmailResponse) {
  const emailId = Number(req.params.id);
  if (!Number.isSafeInteger(emailId) || emailId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid email ID" });
  }

  const userId = res.locals.userId;
  const cancelled = await cancelScheduledEmail(userId, emailId);
  if (!cancelled) {
    const email = await getEmailById(userId, emailId);
    if (!email) {
      return res.status(404).json({ success: false, message: "Email not found" });
    }
    return res.status(409).json({
      success: false,
      message: "Only scheduled emails can be cancelled. Refresh to see the latest status.",
    });
  }

  return res.json({
    success: true,
    message: "Email cancelled successfully",
    data: { emailId, status: "CANCELLED" },
  });
}
