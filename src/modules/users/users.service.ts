import type { Collections } from "../../db/collections";
import type { UserDoc } from "../../db/types";
import { HttpError, toId } from "../../lib/http";
import type { SignedInUser } from "../../middleware/auth";

export type Role = "admin" | "employee";

export function usersService(users: Collections["users"], adminEmails: string[]) {
  const isOwner = (email: string) => adminEmails.includes(email.toLowerCase());
  const hasAdminRole = (doc: UserDoc) =>
    isOwner(doc.email) || (doc.role === "admin" && Boolean(doc.roleGrantedBy));

  // Anyone can register any address, so an admin's email must also be proven.
  const isAdmin = async (user: SignedInUser) => {
    if (!user.emailVerified) return false;
    if (isOwner(user.email)) return true;
    const doc = await users.findOne({ email: user.email });
    return Boolean(doc && hasAdminRole(doc));
  };

  const findOther = async (id: string, actor: SignedInUser) => {
    const doc = await users.findOne({ _id: toId(id) });
    if (!doc) throw new HttpError(404, "User not found");
    if (doc.email === actor.email) throw new HttpError(400, "You cannot change your own account here");
    if (isOwner(doc.email)) throw new HttpError(400, "This admin is set on the server and cannot be changed");
    return doc;
  };

  return {
    isAdmin,

    // Called after signing in; the first call records the account.
    signIn: async (user: SignedInUser) => {
      await users.updateOne(
        { email: user.email },
        {
          $set: { uid: user.uid, ...(user.name && { name: user.name }) },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true },
      );
      return { email: user.email, isAdmin: await isAdmin(user) };
    },

    list: async () =>
      (await users.find().sort({ _id: -1 }).toArray()).map((doc) => ({
        _id: String(doc._id),
        name: doc.name || "",
        email: doc.email,
        role: (hasAdminRole(doc) ? "admin" : "employee") as Role,
        locked: isOwner(doc.email),
      })),

    setRole: async (id: string, role: Role, actor: SignedInUser) => {
      const doc = await findOther(id, actor);
      await users.updateOne({ _id: doc._id }, { $set: { role, roleGrantedBy: actor.email } });
    },

    remove: async (id: string, actor: SignedInUser) => {
      const doc = await findOther(id, actor);
      await users.deleteOne({ _id: doc._id });
    },
  };
}

export type UsersService = ReturnType<typeof usersService>;
