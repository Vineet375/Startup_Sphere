import { connect } from "./db.js";
import { makeApp } from "./app.js";
const { MERN_MONGO_URI, MERN_DATABASE, APP_ORIGIN, PORT } = process.env;
if (!MERN_MONGO_URI || !MERN_DATABASE || !APP_ORIGIN?.startsWith("https://"))
  throw Error("Configure a dedicated MERN database and HTTPS origin.");
const mongo = await connect(MERN_MONGO_URI, MERN_DATABASE);
const app = makeApp({ ...mongo, origin: new URL(APP_ORIGIN).origin });
if (process.env.MERN_PROXY_HOPS === "1") app.set("trust proxy", 1);
app.listen(Number(PORT || 4190));
