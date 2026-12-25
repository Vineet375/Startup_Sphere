import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { makeApp } from "../server/app.js";
import { localDB } from "../server/demo-db.js";
import { seed } from "../server/seed.js";
import { connect } from "../server/db.js";
export async function fixture() {
  const rs = await localDB();
  const mongo = await connect(rs.getUri(), "startupsphere_mern_test");
  const password = randomBytes(16).toString("hex");
  const users = await seed(mongo.db, password);
  const config = { ...mongo, local: true };
  const server = createServer().listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  config.origin = "http://127.0.0.1:" + server.address().port;
  server.on("request", makeApp(config));
  return {
    users,
    password,
    origin: config.origin,
    async stop() {
      server.close();
      server.closeAllConnections();
      await mongo.client.close();
      await rs.stop();
    },
  };
}
