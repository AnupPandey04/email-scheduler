import { Request, Response } from "express";
import { registerUser, loginUser } from "../services/auth.service.js";
import { isEmail } from "../validation.js";

export async function register(req: Request, res: Response) {
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || !isEmail(email.trim())) {
    return res.status(400).json({ success: false, message: "Enter a valid email address" });
  }

  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 8 characters",
    });
  }

  const user = await registerUser(email.trim().toLowerCase(), password);
  if (!user) {
    return res.status(409).json({ success: false, message: "User already exists" });
  }

  return res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: user,
  });
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body ?? {};

  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    return res
      .status(400)
      .json({ success: false, message: "Email and password are required" });
  }

  const data = await loginUser(email.trim().toLowerCase(), password);
  if (!data) {
    return res.status(401).json({ success: false, message: "Invalid email or password" });
  }

  return res.json({ success: true, message: "Login successful", data });
}
