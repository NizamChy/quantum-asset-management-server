import type { Request, RequestHandler } from "express";
import type { AuthUser, VerifyToken } from "../lib/auth";
import { HttpError } from "../lib/http";

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export type SignedInUser = AuthUser & { email: string };

const bearer = (req: Request) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  return scheme === "Bearer" ? token : undefined;
};

// Use after `auth`, which guarantees a user with an email.
export const currentUser = (req: Request) => req.user as SignedInUser;

export function authMiddleware(verifyToken: VerifyToken, isAdmin: (user: SignedInUser) => Promise<boolean>) {
  const auth: RequestHandler = async (req, _res, next) => {
    const token = bearer(req);
    if (!token) throw new HttpError(401, "Please sign in");
    req.user = await verifyToken(token).catch(() => {
      throw new HttpError(401, "Please sign in again");
    });
    if (!req.user.email) throw new HttpError(401, "Your account has no email");
    next();
  };

  // Use after `auth`.
  const admin: RequestHandler = async (req, _res, next) => {
    if (!(await isAdmin(currentUser(req)))) throw new HttpError(403, "Admins only");
    next();
  };

  return { auth, admin };
}

export type Guards = ReturnType<typeof authMiddleware>;
