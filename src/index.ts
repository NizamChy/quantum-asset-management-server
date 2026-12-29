import { MongoClient, ServerApiVersion } from "mongodb";
import { createApp } from "./app";
import { ADMIN_EMAILS, env, port } from "./config/env";
import { collections, connectionUri } from "./db/collections";
import { verifyToken } from "./lib/auth";

// The client connects on the first query, so a database outage never stops the server starting.
const client = new MongoClient(connectionUri(env), {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  // Fail with a readable error before Vercel times the request out.
  serverSelectionTimeoutMS: 8000,
});

const app = createApp({
  ...collections(client, env),
  ping: () => client.db("admin").command({ ping: 1 }),
  verifyToken,
  adminEmails: ADMIN_EMAILS,
});

app.listen(port, () => {
  console.log(`Quantum Asset Management server is running on port: ${port}`);
});

export default app;
