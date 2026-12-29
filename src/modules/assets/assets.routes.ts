import { Router } from "express";
import { parse } from "../../lib/http";
import type { Guards } from "../../middleware/auth";
import { MINUTE, type Limit } from "../../middleware/rateLimit";
import { assetSchema } from "./assets.schema";
import type { AssetsService } from "./assets.service";

export function assetsRoutes(assets: AssetsService, { auth, admin }: Guards, limit: Limit) {
  const router = Router();
  const write = [auth, admin, limit("assets", 60, MINUTE)];

  router.get("/", auth, async (_req, res) => {
    res.send(await assets.list());
  });
  router.get("/:id", auth, async (req, res) => {
    res.send(await assets.find(String(req.params.id)));
  });
  router.post("/", ...write, async (req, res) => {
    res.status(201).send(await assets.create(parse(assetSchema, req.body)));
  });
  router.put("/:id", ...write, async (req, res) => {
    res.send(await assets.update(String(req.params.id), parse(assetSchema, req.body)));
  });
  router.delete("/:id", ...write, async (req, res) => {
    await assets.remove(String(req.params.id));
    res.status(204).end();
  });
  return router;
}
