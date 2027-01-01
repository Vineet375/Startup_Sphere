import { MongoClient } from "mongodb";
import { randomUUID } from "node:crypto";

export const id = () => randomUUID();
export const now = () => new Date().toISOString();
export function ensure(
  test,
  message = "You do not have access to this action.",
  status = 403,
) {
  if (!test) throw Object.assign(new Error(message), { status, expose: true });
}
export async function connect(uri, name) {
  if (!/^startupsphere_mern(?:_[a-z0-9]+)*$/.test(name))
    throw Error("Use a separate startupsphere_mern database.");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(name);
  const hello = await db.command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") {
    await client.close();
    throw Error("Transactions require a MongoDB replica set.");
  }
  const indexes = {
    users: [{ username: 1 }, { email: 1 }],
    startups: [{ owner: 1 }],
    reviews: [{ startup: 1, user: 1 }],
    applications: [{ listing: 1, user: 1 }],
    sessions: [{ expires: 1 }],
    tokens: [{ expires: 1 }],
    messages: [{ room: 1, seq: 1 }],
    links: [{ pair: 1 }],
    invites: [{ startup: 1, email: 1 }],
  };
  for (const [collection, keys] of Object.entries(indexes)) {
    for (const key of keys)
      await db
        .collection(collection)
        .createIndex(
          key,
          key.expires ? { expireAfterSeconds: 0 } : { unique: true },
        );
  }
  for (const [key, index] of Object.entries({
    alerts: { user: 1, created: -1 },
    activity: { created: -1 },
    files: { startup: 1 },
    ideas: { startup: 1 },
    tasks: { startup: 1 },
    meetings: { application: 1 },
    events: { start: 1 },
    listings: { startup: 1 },
    wallets: { cents: 1 },
    ledger: { from: 1, created: -1 },
    offers: { startup: 1, status: 1 },
    reports: { startup: 1, reporter: 1, status: 1 },
  }))
    await db.collection(key).createIndex(index);
  return { client, db };
}
export function store(db, session) {
  const opts = { session };
  return {
    async get(c, key) {
      const value = await db.collection(c).findOne({ _id: key }, opts);
      ensure(value, "Item no longer available.", 404);
      return value;
    },
    find: (c, q = {}, projection) =>
      db.collection(c).findOne(q, { ...opts, projection }),
    list: (c, q = {}, projection, limit = 0) =>
      db
        .collection(c)
        .find(q, { ...opts, projection })
        .sort({ created: -1, _id: -1 })
        .limit(limit)
        .toArray(),
    async add(c, data) {
      const doc = { _id: id(), created: now(), ...data };
      await db.collection(c).insertOne(doc, opts);
      return doc;
    },
    async set(c, key, data) {
      const result = await db
        .collection(c)
        .updateOne({ _id: key }, { $set: { ...data, updated: now() } }, opts);
      ensure(result.matchedCount, "Record no longer available.", 404);
    },
    remove: (c, q) => db.collection(c).deleteMany(q, opts),
    update: (c, q, ops, options = {}) =>
      db.collection(c).updateMany(q, ops, { ...opts, ...options }),
  };
}
