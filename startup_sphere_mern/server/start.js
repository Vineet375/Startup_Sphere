import { connect } from "./db.js";
import { makeApp } from "./app.js";
const { MERN_MONGO_URI, MERN_DATABASE, APP_ORIGIN, RENDER_EXTERNAL_URL, PORT } =
  process.env;
const origin = new URL(APP_ORIGIN || RENDER_EXTERNAL_URL);
if (origin.protocol !== "https:" || !MERN_DATABASE)
  throw Error("Configure a dedicated MERN database and HTTPS origin.");
const preview = !MERN_MONGO_URI && process.env.MERN_LANDING_ONLY === "1";
if (!preview && !MERN_MONGO_URI)
  throw Error("Set MERN_MONGO_URI for this service.");
if (process.env.RENDER && !preview) {
  const atlas = URL.parse(MERN_MONGO_URI);
  if (
    !atlas ||
    atlas.protocol !== "mongodb+srv:" ||
    !atlas.hostname.endsWith(".mongodb.net")
  )
    throw Error("Use the new MongoDB Atlas SRV connection string.");
}
const mongo = preview
  ? {}
  : await connect(MERN_MONGO_URI, MERN_DATABASE).catch((error) => {
      console.error("Database initialization failed.", error.name, error.code);
      process.exit(1);
    });
const frontend =
  RENDER_EXTERNAL_URL && new URL(RENDER_EXTERNAL_URL).origin !== origin.origin
    ? origin.origin
    : undefined;
const app = makeApp({ ...mongo, preview, origin: origin.origin, frontend });
if (process.env.MERN_PROXY_HOPS === "1") app.set("trust proxy", 1);
app.listen(Number(PORT || 4190), "0.0.0.0", () => {
  console.log(
    preview
      ? "Public landing page only. Database is not configured."
      : "StartupSphere MERN is ready.",
  );
});
