const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
require("dotenv/config");

// Run only against the development services. No test contacts an SMTP server.
const local = ["127.0.0.1", "localhost"];
assert(local.includes(process.env.DB_HOST), "Use a local MySQL database for tests");
assert(
  !process.env.REDIS_URL && local.includes(process.env.REDIS_HOST),
  "Use local Redis for tests"
);

const { pool } = require("../dist/db");
const {
  emailQueue,
  queueConnection,
  QueueUnavailableError,
} = require("../dist/queues/email.queue");
const {
  scheduleEmail,
  cancelScheduledEmail,
  getEmailById,
} = require("../dist/services/email.service");
const { deliverEmail } = require("../dist/services/delivery.service");

const draft = {
  userId: -1,
  recipient: "test@example.invalid",
  subject: "Scheduler test",
  body: "Hello",
  scheduledAt: new Date(Date.now() + 3600000),
};

before(
  async () => {
    await emailQueue.waitUntilReady();
  },
  { timeout: 5000 }
);

after(async () => {
  queueConnection.disconnect();
  await pool.end();
});

async function schedule(t) {
  const { emailId, jobId } = await scheduleEmail(draft);
  t.after(async () => {
    await emailQueue.remove(jobId);
    await pool.query("DELETE FROM email_logs WHERE email_id = ?", [emailId]);
    await pool.query("DELETE FROM emails WHERE id = ?", [emailId]);
  });
  return emailId;
}

test("only the owner can cancel and a stale job cannot send afterwards", async (t) => {
  const id = await schedule(t);
  assert.equal(await cancelScheduledEmail(42, id), false);
  assert.equal(await cancelScheduledEmail(draft.userId, id), true);
  const send = t.mock.fn();
  await deliverEmail(id, false, send);
  assert.equal(send.mock.callCount(), 0);
  assert.equal((await getEmailById(draft.userId, id)).status, "CANCELLED");
});

test("two workers can claim the same email only once", async (t) => {
  const id = await schedule(t);
  const send = t.mock.fn(async () => ({ messageId: "local-test" }));
  await Promise.all([deliverEmail(id, false, send), deliverEmail(id, false, send)]);
  assert.equal(send.mock.callCount(), 1);
  assert.equal((await getEmailById(draft.userId, id)).status, "SENT");
  assert.equal(await cancelScheduledEmail(draft.userId, id), false);
});

test("a send error is retried until the final attempt", async (t) => {
  const id = await schedule(t);
  const reject = async () => {
    throw new Error("SMTP unavailable");
  };
  await assert.rejects(deliverEmail(id, true, reject), /SMTP unavailable/);
  assert.equal((await getEmailById(draft.userId, id)).status, "SCHEDULED");
  await assert.rejects(deliverEmail(id, false, reject), /SMTP unavailable/);
  assert.equal((await getEmailById(draft.userId, id)).status, "FAILED");
});

test("a rejected queue job leaves no scheduled row", async (t) => {
  let emailId;
  t.mock.method(emailQueue, "add", async (_name, data) => {
    emailId = data.emailId;
    throw new Error("Redis unavailable");
  });
  await assert.rejects(scheduleEmail(draft), QueueUnavailableError);
  assert.ok(emailId);
  assert.equal(await getEmailById(draft.userId, emailId), undefined);
});
