import type { RequestHandler } from "express";
import type { Collections } from "../db/collections";
import { HttpError } from "../lib/http";
import { currentUser } from "./auth";

export const MINUTE = 60 * 1000;

// Counted in the database because serverless instances do not share memory.
export function rateLimiter(limits: Collections["limits"]) {
  let expiryIndex: Promise<unknown> | undefined;

  return (name: string, max: number, windowMs: number): RequestHandler =>
    async (req, _res, next) => {
      expiryIndex ??= limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error) => {
        expiryIndex = undefined;
        console.error(error);
      });
      await expiryIndex;
      const window = Math.floor(Date.now() / windowMs);
      const used = await limits.findOneAndUpdate(
        { _id: `${name}:${currentUser(req).uid}:${window}` },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 1) * windowMs) } },
        { upsert: true, returnDocument: "after" },
      );
      if (used!.count > max) throw new HttpError(429, "Too many requests, please try again later");
      next();
    };
}

export type Limit = ReturnType<typeof rateLimiter>;
