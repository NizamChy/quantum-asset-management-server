import { z } from "zod";

export const RETURNABLE = "Returnable";
export const ASSET_TYPES = [RETURNABLE, "Non-returnable"] as const;

export const assetSchema = z.object({
  name: z.string("Name is required").trim().min(1, "Name is required").max(120, "Name is too long"),
  image: z
    .url({ protocol: /^https$/, error: "Image must be an https link" })
    .max(1000, "Image link is too long"),
  quantity: z
    .number("Quantity must be a whole number")
    .int("Quantity must be a whole number")
    .min(0, "Quantity cannot be negative")
    .max(100_000, "Quantity is too high"),
  type: z.enum(ASSET_TYPES, "Type must be Returnable or Non-returnable"),
  date: z.iso.date("Date must look like 2026-01-31"),
});

export type AssetInput = z.output<typeof assetSchema>;
