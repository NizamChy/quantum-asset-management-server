import { Router } from "express";
import { z } from "zod";
import { parse } from "../../lib/http";
import { currentUser, type Guards } from "../../middleware/auth";
import { MINUTE, type Limit } from "../../middleware/rateLimit";
import type { RequestsService } from "./requests.service";

const createSchema = z.object({ assetId: z.string("Choose an asset") });
const statusSchema = z.object({
  status: z.enum(["approved", "rejected", "returned"], "Status must be approved, rejected or returned"),
});

export function requestsRoutes(requests: RequestsService, { auth, admin }: Guards, limit: Limit) {
  const router = Router();
  const write = [auth, limit("requests", 60, MINUTE)];

  router.get("/", auth, admin, async (_req, res) => {
    res.send(await requests.listAll());
  });
  router.get("/mine", auth, async (req, res) => {
    res.send(await requests.listMine(currentUser(req).uid));
  });
  router.post("/", ...write, async (req, res) => {
    const { assetId } = parse(createSchema, req.body);
    res.status(201).send(await requests.create(currentUser(req), assetId));
  });
  router.delete("/:id", ...write, async (req, res) => {
    await requests.cancel(currentUser(req).uid, String(req.params.id));
    res.status(204).end();
  });
  router.patch("/:id", auth, admin, limit("decisions", 120, MINUTE), async (req, res) => {
    const { status } = parse(statusSchema, req.body);
    const id = String(req.params.id);
    res.send(status === "returned" ? await requests.giveBack(id) : await requests.decide(id, status));
  });
  return router;
}
