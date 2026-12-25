import { build } from "vite";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { localDB } from "./demo-db.js";
import { seed } from "./seed.js";
import { connect } from "./db.js";
import { makeApp } from "./app.js";
if (process.env.NODE_ENV === "production")
  throw Error("Use npm start in production.");
await build();
const rs = await localDB(true);
const mongo = await connect(rs.getUri(), "startupsphere_mern_demo");
const path = ".local/demo-password";
let pw;
try {
  pw = await readFile(path, "utf8");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  pw = randomBytes(12).toString("hex");
  await writeFile(path, pw, { flag: "wx", mode: 0o600 });
}
await seed(mongo.db, pw);
const port = Number(process.env.PORT || 4190),
  origin = "http://127.0.0.1:" + port;
const server = makeApp({ ...mongo, local: true, origin }).listen(
  port,
  "127.0.0.1",
  () =>
    console.log(
      origin +
        " • Demo usernames: founder, mentor, investor, applicant, admin • Local password in .local/demo-password",
    ),
);
async function stop() {
  server.close();
  server.closeAllConnections();
  await mongo.client.close();
  await rs.stop();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
