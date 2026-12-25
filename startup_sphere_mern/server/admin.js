import { connect, ensure, store } from "./db.js";
import { registration, addUser, hash } from "./auth.js";
const {
  MERN_MONGO_URI,
  MERN_DATABASE,
  ADMIN_NAME,
  ADMIN_USERNAME,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
} = process.env;
ensure(MERN_MONGO_URI && MERN_DATABASE, "Configure the MERN database first.");
const { db, client } = await connect(MERN_MONGO_URI, MERN_DATABASE);
try {
  const s = store(db);
  if (process.argv[2] === "reset") {
    const target = await s.find("users", { username: ADMIN_USERNAME });
    ensure(
      target && ADMIN_PASSWORD?.length >= 10,
      "Specify the target username and a strong password.",
    );
    await s.set("users", target._id, { hash: await hash(ADMIN_PASSWORD) });
    await s.remove("sessions", { user: target._id });
    await s.remove("tokens", { user: target._id });
  } else {
    const data = registration.parse({
      name: ADMIN_NAME,
      username: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      role: "founder",
    });
    await addUser(s, { ...data, role: "admin" });
  }
  console.log("MERN account updated.");
} finally {
  await client.close();
}
