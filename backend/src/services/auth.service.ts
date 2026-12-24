import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { jwtSecret } from "../config/auth.js";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";

export async function registerUser(email: string, password: string) {
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const [result] = await db.insert(users).values({ email, passwordHash });
    return { id: result.insertId, email };
  } catch (error) {
    // MySQL's unique constraint also covers simultaneous registrations.
    if (
      error instanceof Error &&
      error.cause instanceof Error &&
      "code" in error.cause &&
      error.cause.code === "ER_DUP_ENTRY"
    ) {
      return null;
    }
    throw error;
  }
}

export async function loginUser(email: string, password: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return null;
  }

  const token = jwt.sign({ userId: user.id, email: user.email }, jwtSecret, {
    expiresIn: "1d",
  });

  return { token, user: { id: user.id, email: user.email } };
}
