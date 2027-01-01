import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { auth } from "./auth.js";
import { publishedProfile } from "./exchange.js";
import { ensure, store } from "./db.js";
import { act } from "./actions.js";
import { state, room, download } from "./state.js";
import { resolve } from "node:path";

export function makeApp(config) {
  const { client, db, local } = config;
  const app = express(),
    s = store(db);
  const feeds = new Set();
  app.use(
    helmet({
      strictTransportSecurity: local ? false : undefined,
      contentSecurityPolicy: {
        directives: { "upgrade-insecure-requests": local ? null : [] },
      },
    }),
  );
  app.use(express.json({ limit: "64kb" }));
  if (config.frontend) {
    app.get(["/", "/index.html"], (_req, res) =>
      res.redirect(302, config.frontend),
    );
  }
  if (config.preview) {
    app.get("/live", (req, res) => res.json({ mode: "landing" }));
    app.use(["/api", "/health"], (req, res) => {
      res.set("Cache-Control", "no-store");
      res.status(503).json({ error: "Workspace setup is in progress." });
    });
    app.use(express.static(resolve("dist")));
    return app;
  }
  app.get("/live", (req, res) => res.json({ mode: "workspace" }));
  app.get("/health", async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ ok: true });
  });
  app.get(
    "/api/public/investors/:username",
    rateLimit({ windowMs: 60000, limit: 90 }),
    async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      const p = await s.find("users", {
        username: req.params.username,
        role: "investor",
        active: true,
        "investor.publish": true,
      });
      ensure(p, "This profile is private or unavailable.", 404);
      res.json(publishedProfile(p));
    },
  );
  auth(app, config);
  app.get("/api/state", async (req, res) => res.json(await state(s, req.user)));
  app.get("/api/download/:key", async (req, res) => {
    const doc = await download(s, req.user, z.uuid().parse(req.params.key));
    if (doc.mime === "application/octet-stream") res.attachment(doc.name);
    res.type(doc.mime).send(Buffer.from(doc.bytes.buffer));
  });
  app.get("/api/messages/:key", async (req, res) => {
    const key = z.uuid().parse(req.params.key);
    await room(s, key, req.user);
    const before = z.coerce
      .number()
      .int()
      .positive()
      .optional()
      .parse(req.query.before);
    const data = await db
      .collection("messages")
      .find({ room: key, ...(before ? { seq: { $lt: before } } : {}) })
      .sort({ seq: -1 })
      .limit(50)
      .toArray();
    res.json(data.reverse());
  });
  app.get("/api/live", (req, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    res.write(": ready\n\n");
    const stream = { res, uid: req.user._id };
    feeds.add(stream);
    const timer = setInterval(() => res.write(": ping\n\n"), 20000);
    const expire = setTimeout(() => res.end(), 300000);
    res.on("close", () => {
      clearTimeout(expire);
      clearInterval(timer);
      feeds.delete(stream);
    });
  });
  const files = multer({
    limits: { fileSize: 8388608, fields: 2, fieldSize: 65536, files: 1 },
  });
  app.post(
    "/api/do/:action",
    rateLimit({
      windowMs: 60000,
      limit: local ? 600 : 120,
      legacyHeaders: false,
    }),
    files.single("file"),
    async (req, res) => {
      let data = req.body;
      if (req.is("multipart/form-data")) {
        try {
          data = JSON.parse(data.data);
        } catch {
          ensure(false, "Bad request.", 400);
        }
      }
      ensure(
        data && typeof data === "object" && !Array.isArray(data),
        "Invalid input.",
        400,
      );
      const action = req.params.action;
      const audience = await client.withSession((session) =>
        session.withTransaction(async () => {
          const t = store(db, session);
          const actor = await t.get("users", req.user._id);
          ensure(actor.active);
          await act(t, actor, action, data, req.file);
          if (["read", "send"].includes(action))
            return (await room(t, data.id, actor))[2];
          if (action === "alerts") return [actor._id];
        }),
      );
      res.json({ ok: true });
      for (const stream of feeds)
        if (!audience || audience.includes(stream.uid))
          stream.res.write("data: refresh\n\n");
    },
  );
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Unknown endpoint." }),
  );
  app.use(express.static(resolve("dist")));
  app.use((err, req, res, next) => {
    const invalid =
      err instanceof z.ZodError || err instanceof multer.MulterError;
    const code = invalid ? 400 : err.code === 11000 ? 409 : err.status || 500;
    if (code >= 500)
      console.error("Operation failed", req.path, err.name, err.code);
    res.status(code).json({
      error:
        err instanceof z.ZodError
          ? err.issues[0].message
          : err instanceof multer.MulterError
            ? "Choose one file up to 8 MB."
            : code === 409
              ? "This account or record already exists."
              : err.expose
                ? err.message
                : "Unable to complete your request.",
    });
  });
  return app;
}
