import express, { ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import emailRoutes from "./routes/email.routes.js";
import authRoutes from "./routes/auth.routes.js";
import { QueueUnavailableError } from "./queues/email.queue.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "https://email-scheduler-frontend-jq4k.onrender.com",
    ],
  })
);
app.use(express.json());
app.use(morgan("dev"));

app.get("/health", (_req, res) => {
  res.json({ success: true, message: "Email Scheduler API is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/emails", emailRoutes);

// Express 5 forwards rejected requests here. Keep database errors private.
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof QueueUnavailableError) {
    console.error(error.message);
    return res.status(503).json({
      success: false,
      message: "The email queue is unavailable. Please try again shortly.",
    });
  }
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON" });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request too large" });
  }

  console.error("Request failed:", error.cause?.code ?? error.name);
  res.status(500).json({ success: false, message: "Request failed. Please try again." });
};

app.use(handleError);

export default app;
