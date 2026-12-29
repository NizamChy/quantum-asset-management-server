import { Router } from "express";
import { z } from "zod";
import { parse } from "../../lib/http";
import { currentUser, type Guards } from "../../middleware/auth";
import { MINUTE, type Limit } from "../../middleware/rateLimit";
import type { UsersService } from "./users.service";

const roleSchema = z.object({ role: z.enum(["admin", "employee"], "Role must be admin or employee") });

export function usersRoutes(users: UsersService, { auth, admin }: Guards, limit: Limit) {
  const router = Router();
  const write = [auth, admin, limit("users", 60, MINUTE)];

  router.get("/me", auth, async (req, res) => {
    res.send(await users.signIn(currentUser(req)));
  });
  router.get("/users", auth, admin, async (_req, res) => {
    res.send(await users.list());
  });
  router.patch("/users/:id/role", ...write, async (req, res) => {
    const { role } = parse(roleSchema, req.body);
    await users.setRole(String(req.params.id), role, currentUser(req));
    res.status(204).end();
  });
  router.delete("/users/:id", ...write, async (req, res) => {
    await users.remove(String(req.params.id), currentUser(req));
    res.status(204).end();
  });
  return router;
}
