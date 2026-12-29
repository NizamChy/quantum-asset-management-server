import type { WithId } from "mongodb";
import type { Collections } from "../../db/collections";
import type { RequestDoc } from "../../db/types";
import { HttpError, toId } from "../../lib/http";
import type { SignedInUser } from "../../middleware/auth";
import { RETURNABLE } from "../assets/assets.schema";
import type { AssetsService } from "../assets/assets.service";

const publicRequest = ({ _id, uid: _uid, ...rest }: WithId<RequestDoc>) => ({ _id: String(_id), ...rest });

export function requestsService(requests: Collections["requests"], assets: AssetsService) {
  const find = async (id: string) => {
    const doc = await requests.findOne({ _id: toId(id) });
    if (!doc) throw new HttpError(404, "Request not found");
    return doc;
  };

  // Matching the old status too means a second click or a second admin changes nothing.
  const move = async (doc: WithId<RequestDoc>, from: RequestDoc["status"], change: Partial<RequestDoc>) => {
    const { matchedCount } = await requests.updateOne({ _id: doc._id, status: from }, { $set: change });
    if (!matchedCount) throw new HttpError(409, "This request has already changed. Please reload");
  };

  return {
    listAll: async () => (await requests.find().sort({ _id: -1 }).toArray()).map(publicRequest),

    listMine: async (uid: string) =>
      (await requests.find({ uid }).sort({ _id: -1 }).toArray()).map(publicRequest),

    create: async (user: SignedInUser, assetId: string) => {
      const asset = await assets.find(assetId);
      if (!asset.available) throw new HttpError(409, "None of these are available right now");
      if (await requests.findOne({ uid: user.uid, assetId, status: "pending" })) {
        throw new HttpError(409, "You have already requested this asset");
      }
      const { insertedId } = await requests.insertOne({
        uid: user.uid,
        email: user.email,
        name: user.name || user.email,
        assetId,
        assetName: asset.name,
        assetImage: asset.image,
        assetType: asset.type,
        status: "pending",
        requestedAt: new Date(),
      });
      return publicRequest(await find(String(insertedId)));
    },

    // Only the owner, and only before an admin has answered.
    cancel: async (uid: string, id: string) => {
      const { deletedCount } = await requests.deleteOne({ _id: toId(id), uid, status: "pending" });
      if (!deletedCount) throw new HttpError(404, "There is no waiting request to cancel");
    },

    decide: async (id: string, status: "approved" | "rejected") => {
      const doc = await find(id);
      if (status === "approved") {
        const asset = await assets.find(doc.assetId);
        if (!asset.available) throw new HttpError(409, "None of these are available right now");
        await move(doc, "pending", { status, decidedAt: new Date() });
        // Two admins may approve the last unit at the same moment: undo if it went over.
        if ((await assets.countInUse(doc.assetId)) > asset.quantity) {
          await move(doc, "approved", { status: "pending" });
          throw new HttpError(409, "None of these are available right now");
        }
      } else {
        await move(doc, "pending", { status, decidedAt: new Date() });
      }
      return publicRequest(await find(id));
    },

    // An admin confirms that the asset is back.
    giveBack: async (id: string) => {
      const doc = await find(id);
      if (doc.assetType !== RETURNABLE) throw new HttpError(400, "This asset does not have to be returned");
      await move(doc, "approved", { status: "returned", returnedAt: new Date() });
      return publicRequest(await find(id));
    },
  };
}

export type RequestsService = ReturnType<typeof requestsService>;
