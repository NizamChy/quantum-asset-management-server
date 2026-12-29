import type { WithId } from "mongodb";
import type { Collections } from "../../db/collections";
import type { AssetDoc } from "../../db/types";
import { HttpError, toId } from "../../lib/http";
import { ASSET_TYPES, RETURNABLE, type AssetInput } from "./assets.schema";

export function assetsService({ assets, requests }: Pick<Collections, "assets" | "requests">) {
  // Units with an approved request are out of stock until they are returned.
  const countInUse = (assetId: string) => requests.countDocuments({ assetId, status: "approved" });

  // The first assets have numbers saved as text and types in either case.
  const publicAsset = (doc: WithId<AssetDoc>, inUse: number) => {
    const quantity = Number(doc.quantity) || 0;
    return {
      _id: String(doc._id),
      name: doc.name.trim(),
      image: doc.image,
      quantity,
      available: Math.max(0, quantity - inUse),
      type: ASSET_TYPES.find((type) => type.toLowerCase() === doc.type.trim().toLowerCase()) ?? RETURNABLE,
      date: doc.date,
    };
  };

  const find = async (id: string) => {
    const doc = await assets.findOne({ _id: toId(id) });
    if (!doc) throw new HttpError(404, "Asset not found");
    return publicAsset(doc, await countInUse(id));
  };

  return {
    find,
    countInUse,

    // Newest first.
    list: async () => {
      const [docs, approved] = await Promise.all([
        assets.find().sort({ _id: -1 }).toArray(),
        requests.find({ status: "approved" }).toArray(),
      ]);
      const inUse = new Map<string, number>();
      for (const { assetId } of approved) inUse.set(assetId, (inUse.get(assetId) ?? 0) + 1);
      return docs.map((doc) => publicAsset(doc, inUse.get(String(doc._id)) ?? 0));
    },

    create: async (input: AssetInput) => {
      const { insertedId } = await assets.insertOne({ ...input });
      return find(String(insertedId));
    },

    update: async (id: string, input: AssetInput) => {
      const _id = toId(id);
      const inUse = await countInUse(id);
      if (input.quantity < inUse) {
        throw new HttpError(409, `${inUse} of these are in use, so the quantity cannot be lower`);
      }
      const { matchedCount } = await assets.updateOne({ _id }, { $set: input });
      if (!matchedCount) throw new HttpError(404, "Asset not found");
      return find(id);
    },

    // Finished requests stay as history; waiting ones have nothing left to wait for.
    remove: async (id: string) => {
      const asset = await find(id);
      if (asset.type === RETURNABLE && (await countInUse(id))) {
        throw new HttpError(409, "Someone still has this asset. It must be returned first");
      }
      await assets.deleteOne({ _id: toId(id) });
      await requests.deleteMany({ assetId: id, status: "pending" });
    },
  };
}

export type AssetsService = ReturnType<typeof assetsService>;
