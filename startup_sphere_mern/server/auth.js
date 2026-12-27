import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import nodemailer from "nodemailer";
import { ensure, store } from "./db.js";
import { passwordMin, passwordMax } from "../forms.js";
const derive = promisify(scrypt);
const opaque = () => randomBytes(32).toString("hex");
const digest = (text) => createHash("sha256").update(text).digest("hex");
export const passwordSchema = z
  .string()
  .min(passwordMin, `Use at least ${passwordMin} characters for your password.`)
  .max(passwordMax);
const email = z.string().trim().toLowerCase().email().max(200);
export const registration = z.object({
  name: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,32}$/, "Use 3–32 letters, digits or underscores."),
  email,
  password: passwordSchema,
  role: z.enum(["founder", "mentor", "investor", "applicant"]),
});
export async function hash(password, salt = opaque()) {
  const key = await derive(password, salt, 64, {
    N: 32768,
    maxmem: 64 * 1024 * 1024,
  });
  return salt + "." + key.toString("hex");
}
async function matches(user, pw) {
  const result = await hash(pw, user?.hash.split(".")[0]);
  return !!user && timingSafeEqual(Buffer.from(result), Buffer.from(user.hash));
}
export async function addUser(s, { password, ...info }) {
  return s.add("users", {
    ...info,
    hash: await hash(passwordSchema.parse(password)),
    active: true,
  });
}
export function auth(app, { client, db, origin, local }) {
  const cookie = "sphereMern";
  const secure = origin.startsWith("https:");
  const s = store(db);
  const mail =
    process.env.SMTP_URL && process.env.MAIL_FROM && !local
      ? nodemailer.createTransport(process.env.SMTP_URL)
      : null;
  app.use("/api", async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET")
      ensure(
        req.headers["x-sphere"] === "1" &&
          (!req.headers.origin || req.headers.origin === origin),
        "Invalid request origin.",
        403,
      );
    const token = req.headers.cookie
      ?.split("; ")
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    if (token) {
      req.sid = digest(token);
      const session = await s.find("sessions", {
        _id: req.sid,
        expires: { $gt: new Date() },
      });
      if (session)
        req.user = await s.find("users", { _id: session.user, active: true });
    }
    next();
  });
  app.use(
    "/api/auth",
    rateLimit({
      windowMs: 600000,
      limit: local ? 300 : 25,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Please wait before trying again." },
    }),
  );
  app.post("/api/auth/:action", async (req, res) => {
    const action = req.params.action,
      b = req.body;
    if (action === "logout") {
      if (req.sid) await s.remove("sessions", { _id: req.sid });
      res.clearCookie(cookie);
      return res.json({ ok: true });
    }
    if (action === "recover") {
      ensure(
        mail,
        "Email recovery is unavailable. Ask the MERN administrator for a reset.",
        503,
      );
      const account = await s.find("users", {
        email: email.parse(b.email),
        active: true,
      });
      if (account) {
        const token = opaque();
        await s.add("tokens", {
          _id: digest(token),
          user: account._id,
          expires: new Date(Date.now() + 1800000),
        });
        await mail
          .sendMail({
            from: process.env.MAIL_FROM,
            to: account.email,
            subject: "Reset your StartupSphere password",
            text:
              "Use this link within 30 minutes. " + origin + "/#reset/" + token,
          })
          .catch(() => console.warn("Recovery mail delivery failed."));
      }
      return res.json({ ok: true });
    }
    if (action === "password" || action === "reset") {
      const changed = await hash(passwordSchema.parse(b.password));
      if (action === "password")
        ensure(
          req.user &&
            (await matches(
              req.user,
              z.string().max(passwordMax).parse(b.current),
            )),
          "Check your current password.",
          400,
        );
      await client.withSession((session) =>
        session.withTransaction(async () => {
          const t = store(db, session);
          const link =
            action === "reset"
              ? await t.find("tokens", {
                  _id: digest(z.string().parse(b.token)),
                  expires: { $gt: new Date() },
                })
              : null;
          const user = action === "reset" ? link?.user : req.user._id;
          ensure(user, "Invalid or expired reset link.", 400);
          if (action === "password")
            ensure((await t.get("users", user)).hash === req.user.hash);
          await t.set("users", user, { hash: changed });
          await t.remove("sessions", { user });
          await t.remove("tokens", { user });
        }),
      );
      res.clearCookie(cookie);
      return res.json({ ok: true });
    }
    let account;
    if (action === "register")
      account = await addUser(s, registration.parse(b));
    else {
      ensure(action === "login", "Unknown action", 404);
      const login = z.string().trim().toLowerCase().max(200).parse(b.login);
      account = await s.find("users", {
        $or: [{ email: login }, { username: login }],
        active: true,
      });
      ensure(
        await matches(account, z.string().max(passwordMax).parse(b.password)),
        "Check your sign-in details.",
        400,
      );
    }
    const raw = opaque(),
      maxAge = 7 * 86400000;
    await s.add("sessions", {
      _id: digest(raw),
      user: account._id,
      expires: new Date(Date.now() + maxAge),
    });
    res.cookie(cookie, raw, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge,
    });
    res.json({ ok: true });
  });
  app.use("/api", (req, res, next) => {
    ensure(req.user, "Please sign in.", 401);
    next();
  });
}
