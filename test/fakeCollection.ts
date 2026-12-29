// In-memory stand-in for the few MongoDB collection methods the app uses.
import { ObjectId, type Collection } from "mongodb";

// Tests store partial documents and read back any field, so they stay loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = Record<string, any>;

interface Options {
  upsert?: boolean;
}

// Only the methods below exist; the type lets it stand in for any of the app's collections.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FakeCollection = Collection<any> & { docs: Doc[] };

const matches = (doc: Doc, query: Doc): boolean =>
  Object.entries(query).every(([key, value]) =>
    key === "$or"
      ? value.some((sub: Doc) => matches(doc, sub))
      : value?.$type === "string"
        ? typeof doc[key] === "string"
        : value?.$in !== undefined || value?.$nin !== undefined
          ? (value.$in?.some((v: unknown) => String(v) === String(doc[key])) ?? true) &&
            !value.$nin?.includes(doc[key])
          : value?.$regex !== undefined
            ? new RegExp(value.$regex, value.$options).test(doc[key])
            : Array.isArray(doc[key])
              ? doc[key].includes(value)
              : String(doc[key]) === String(value),
  );

// MongoDB sorts every date after every string.
const rank = (v: unknown): [number, number | string] => [
  v instanceof Date ? 1 : 0,
  v instanceof Date ? v.getTime() : String(v),
];
const compare = (a: unknown, b: unknown) => {
  const [x, y] = [rank(a), rank(b)];
  if (x[0] !== y[0]) return x[0] - y[0];
  return x[1] > y[1] ? 1 : x[1] < y[1] ? -1 : 0;
};

interface Cursor {
  sort(order: Record<string, number>): Cursor;
  skip(n: number): Cursor;
  limit(n: number): Cursor;
  toArray(): Promise<Doc[]>;
}

const cursor = (list: Doc[]): Cursor => ({
  sort: (order) =>
    cursor(
      [...list].sort((a, b) => {
        for (const [key, direction] of Object.entries(order)) {
          const result = compare(a[key], b[key]) * direction;
          if (result) return result;
        }
        return 0;
      }),
    ),
  skip: (n) => cursor(list.slice(n)),
  limit: (n) => cursor(list.slice(0, n)),
  toArray: async () => list,
});

export function fakeCollection(): FakeCollection {
  const docs: Doc[] = [];
  const remove = (query: Doc, limit: number) => {
    let deletedCount = 0;
    for (let i = docs.length - 1; i >= 0 && deletedCount < limit; i--) {
      if (matches(docs[i], query)) {
        docs.splice(i, 1);
        deletedCount++;
      }
    }
    return { deletedCount };
  };
  const insert = (doc: Doc) => {
    const _id = new ObjectId();
    docs.push({ _id, ...doc });
    return _id;
  };
  const collection = {
    docs,
    find: (query: Doc = {}) => cursor(docs.filter((d) => matches(d, query))),
    countDocuments: async (query: Doc = {}) => docs.filter((d) => matches(d, query)).length,
    findOne: async (query: Doc) => docs.find((d) => matches(d, query)) ?? null,
    insertOne: async (doc: Doc) => ({ acknowledged: true, insertedId: insert(doc) }),
    updateOne: async (query: Doc, update: Doc, options: Options = {}) => {
      const doc = docs.find((d) => matches(d, query));
      if (doc) {
        Object.assign(doc, update.$set);
        for (const [key, value] of Object.entries(update.$addToSet ?? {}))
          doc[key] = [...new Set([...(doc[key] ?? []), value])];
        for (const [key, value] of Object.entries(update.$pull ?? {}))
          doc[key] = (doc[key] ?? []).filter((item: unknown) => item !== value);
        return { matchedCount: 1, modifiedCount: update.$set ? 1 : 0, upsertedId: null };
      }
      const upsertedId = options.upsert ? insert({ ...query, ...update.$set, ...update.$setOnInsert }) : null;
      return { matchedCount: 0, modifiedCount: 0, upsertedId };
    },
    findOneAndUpdate: async (query: Doc, update: Doc, options: Options = {}) => {
      let doc = docs.find((d) => matches(d, query));
      if (!doc && options.upsert) {
        insert({ ...query, ...update.$setOnInsert });
        doc = docs[docs.length - 1];
      }
      if (doc)
        for (const [key, by] of Object.entries<number>(update.$inc ?? {})) doc[key] = (doc[key] ?? 0) + by;
      return doc ?? null;
    },
    createIndex: async () => "index",
    updateMany: async (query: Doc, update: Doc) => {
      const found = docs.filter((d) => matches(d, query));
      found.forEach((d) => {
        Object.assign(d, update.$set);
        for (const [key, value] of Object.entries(update.$addToSet ?? {}))
          d[key] = [...new Set([...(d[key] ?? []), value])];
        for (const [key, value] of Object.entries(update.$pull ?? {}))
          d[key] = (d[key] ?? []).filter((item: unknown) => item !== value);
      });
      return { matchedCount: found.length, modifiedCount: found.length };
    },
    deleteOne: async (query: Doc) => remove(query, 1),
    deleteMany: async (query: Doc) => remove(query, Infinity),
  };
  return collection as unknown as FakeCollection;
}
