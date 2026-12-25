import { MongoClient } from "mongodb";
import { MongoMemoryServer, MongoMemoryReplSet } from "mongodb-memory-server";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

export async function localDB(persistent = false) {
  const dir = resolve(".local/data");
  const binary = { version: "8.3.16", downloadDir: resolve(".local/mongo") };
  if (persistent) {
    await mkdir(dir, { recursive: true });
    // Preserve the advertised member address across app restarts.
    const instance = {
      dbPath: dir,
      port: 47179,
      ip: "127.0.0.1",
      portGeneration: false,
      replSet: "testset",
      storageEngine: "wiredTiger",
    };
    const server = await MongoMemoryServer.create({ binary, instance });
    const client = new MongoClient(server.getUri(), {
      directConnection: true,
      serverSelectionTimeoutMS: 10000,
    });
    try {
      const admin = client.db("admin");
      const hello = await admin.command({ hello: 1 });
      if (!hello.setName) {
        try {
          await admin.command({
            replSetInitiate: {
              _id: instance.replSet,
              members: [{ _id: 0, host: "127.0.0.1:" + instance.port }],
            },
          });
        } catch (e) {
          if (e.code !== 23) throw e;
        }
      }
      for (let n = 0; n < 100; n++) {
        if ((await admin.command({ hello: 1 })).isWritablePrimary)
          return server;
        await new Promise((done) => setTimeout(done, 200));
      }
      throw Error(
        "Demo replica has no primary. Check that port 47179 is available.",
      );
    } catch (e) {
      await server.stop();
      throw e;
    } finally {
      await client.close();
    }
  }
  const repl = await MongoMemoryReplSet.create({
    binary,
    replSet: { count: 1, storageEngine: "wiredTiger", ip: "127.0.0.1" },
  });
  return repl;
}
