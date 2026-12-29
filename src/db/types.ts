import type { ObjectId } from "mongodb";

export interface AssetDoc {
  _id?: ObjectId;
  name: string;
  image: string;
  // The first assets were saved with text here, new ones with numbers.
  quantity: number | string;
  type: string;
  date: string;
}

export const REQUEST_STATUSES = ["pending", "approved", "rejected", "returned"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface RequestDoc {
  _id?: ObjectId;
  uid: string;
  email: string;
  name: string;
  assetId: string;
  // Copied from the asset, so the history stays readable after the asset is deleted.
  assetName: string;
  assetImage: string;
  assetType: string;
  status: RequestStatus;
  requestedAt: Date;
  decidedAt?: Date;
  returnedAt?: Date;
}

export interface UserDoc {
  _id?: ObjectId;
  email: string;
  name?: string;
  uid?: string;
  role?: string;
  // Email of the admin who gave the role. The first version let anyone save
  // themselves as an admin, so a role without this field is not trusted.
  roleGrantedBy?: string;
  createdAt?: Date;
}

export interface LimitDoc {
  _id: string;
  count: number;
  expiresAt: Date;
}
