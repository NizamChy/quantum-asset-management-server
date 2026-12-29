import { ObjectId } from "mongodb";
import type { z } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const toId = (value: unknown): ObjectId => {
  if (typeof value !== "string" || value.length !== 24 || !ObjectId.isValid(value)) {
    throw new HttpError(400, "Invalid id");
  }
  return new ObjectId(value);
};

export const parse = <T extends z.ZodType>(schema: T, data: unknown): z.output<T> => {
  const result = schema.safeParse(data ?? {});
  if (!result.success) throw new HttpError(400, result.error.issues[0].message);
  return result.data;
};

export const wholeNumber = (value: unknown, fallback: number, max: number) => {
  const n = Number.parseInt(String(value), 10);
  return n >= 1 ? Math.min(n, max) : fallback;
};
