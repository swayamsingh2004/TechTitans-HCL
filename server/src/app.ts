import express from "express";

/**
 * Builds the Express app without starting it, so tests can call it
 * directly with Supertest (no real port needed).
 */
export function createApp() {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  return app;
}
