import { Router } from "express";

export function healthRoutes(ping: () => Promise<unknown>) {
  const router = Router();

  router.get("/", (_req, res) => {
    res.send("Quantum Asset Management server is running");
  });

  // Reads the database, so a scheduled ping here also keeps the free Atlas cluster active.
  router.get("/health", async (_req, res) => {
    await ping();
    res.send({ ok: true });
  });

  return router;
}
