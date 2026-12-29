import cors from "cors";
import express from "express";
import { ALLOWED_ORIGINS } from "./config/env";
import type { Collections } from "./db/collections";
import type { VerifyToken } from "./lib/auth";
import { authMiddleware } from "./middleware/auth";
import { errorHandler, notFound } from "./middleware/errors";
import { rateLimiter } from "./middleware/rateLimit";
import { assetsRoutes } from "./modules/assets/assets.routes";
import { assetsService } from "./modules/assets/assets.service";
import { healthRoutes } from "./modules/health/health.routes";
import { requestsRoutes } from "./modules/requests/requests.routes";
import { requestsService } from "./modules/requests/requests.service";
import { usersRoutes } from "./modules/users/users.routes";
import { usersService } from "./modules/users/users.service";

export interface Dependencies extends Collections {
  ping: () => Promise<unknown>;
  verifyToken: VerifyToken;
  adminEmails: string[];
}

export function createApp(deps: Dependencies) {
  const users = usersService(deps.users, deps.adminEmails);
  const guards = authMiddleware(deps.verifyToken, users.isAdmin);
  const limit = rateLimiter(deps.limits);
  const assets = assetsService(deps);

  const app = express();
  app.use(cors({ origin: ALLOWED_ORIGINS }));
  app.use(express.json({ limit: "100kb" }));

  app.use(healthRoutes(deps.ping));
  app.use("/assets", assetsRoutes(assets, guards, limit));
  app.use("/requests", requestsRoutes(requestsService(deps.requests, assets), guards, limit));
  app.use(usersRoutes(users, guards, limit));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
