import { z } from "zod";
import { randomBytes } from "node:crypto";
import { ensure, now } from "./db.js";
import { parse, upload } from "./fields.js";
import { room } from "./state.js";
import { commerce } from "./commerce.js";
import { exchangeActions, exchange } from "./exchange.js";

export async function act(s, u, action, b, file) {
  const me = u._id,
    admin = u.role === "admin";
  const key = b.id ? z.uuid().parse(b.id) : null;
  const user = b.user ? z.uuid().parse(b.user) : null;
  const notify = async (users, title, path) => {
    for (const target of new Set(users))
      if (target && target !== me)
        await s.add("alerts", {
          user: target,
          title,
          path,
          read: false,
          actor: me,
        });
  };
  const log = (startup, title) =>
    s.add("activity", { startup, title, actor: me });
  const check = (x, msg) => ensure(x, msg, 400);
  if (exchangeActions.includes(action))
    return exchange({ s, u, action, b, key, user, notify, check });
  const record = async (c, data, existing = key) =>
    existing ? await s.set(c, existing, data) : await s.add(c, data);
  if (action === "profile" || action === "investor") {
    const data = parse(action, b);
    if (action === "investor") {
      ensure(u.role === "investor");
      return s.set("users", me, { investor: data });
    }
    return s.set("users", me, {
      ...data,
      avatar: await upload(s, file, true, u.avatar),
    });
  }
  if (action === "toggle") {
    ensure(admin && user !== me);
    const target = await s.get("users", user);
    ensure(target.role !== "admin");
    await s.set("users", user, { active: !target.active });
    await s.remove("sessions", { user });
    return log(
      null,
      (target.active ? "Suspended " : "Restored ") + target.name,
    );
  }
  if (action === "alerts")
    return s.update(
      "alerts",
      { user: me, ...(key ? { _id: key } : {}) },
      { $set: { read: true } },
    );
  if (action === "startup") {
    ensure(u.role === "founder");
    const prev = key ? await s.get("startups", key) : null;
    if (prev) {
      ensure(prev.owner === me);
      check(!prev.suspension, "This startup is suspended.");
    }
    const data = {
      ...parse(action, b),
      logo: await upload(s, file, true, prev?.logo),
    };
    const created = await record(
      "startups",
      prev ? data : { ...data, status: "Idea stage", owner: me, members: [] },
    );
    await log(
      key || created._id,
      prev ? "Updated the startup profile" : "Registered " + data.name,
    );
    return;
  }
  if (action === "event") {
    const old = key ? await s.get("events", key) : null;
    ensure(old ? admin || old.owner === me : admin || u.role === "mentor");
    const data = parse(action, b);
    check(
      data.start > now() && data.end > data.start && !!(data.url || data.venue),
      "Use future dates, an end after the start and a venue or meeting link.",
    );
    check(
      !old || (!old.cancelled && old.attendees.length <= data.capacity),
      "Check existing registrations and capacity.",
    );
    await record(
      "events",
      old ? data : { ...data, owner: me, attendees: [], attended: [] },
    );
    if (old)
      await notify(old.attendees, "Event updated · " + data.title, "events");
    return;
  }
  if (["join", "leave", "cancelEvent", "attend"].includes(action)) {
    const e = await s.get("events", key);
    check(!e.cancelled, "Event is cancelled.");
    if (action === "attend" || action === "cancelEvent") {
      ensure(admin || e.owner === me);
      if (action === "attend") {
        check(
          e.attendees.includes(user) && e.start <= now(),
          "Attendance opens when the event starts.",
        );
        return s.set("events", key, {
          attended: [...new Set([...e.attended, user])],
        });
      }
      await notify(e.attendees, "Cancelled · " + e.title, "events");
      return s.set("events", key, { cancelled: true });
    }
    check(e.start > now(), "Registration has closed.");
    const people = e.attendees.filter((p) => p !== me);
    if (action === "join") {
      check(people.length < e.capacity, "All seats are taken.");
      people.push(me);
    }
    return s.set("events", key, { attendees: people });
  }
  if (action === "connect") {
    const peer = await s.get("users", user);
    check(user !== me && peer.active, "Choose another active member.");
    const pairIds = [user, me].sort(),
      pair = pairIds.join(":");
    const prev = await s.find("links", { pair });
    check(
      !prev || ["Declined", "Cancelled"].includes(prev.status),
      "A connection or request already exists.",
    );
    const data = {
      ...parse(action, b),
      pairIds,
      pair,
      from: me,
      to: user,
      status: "Pending",
      created: now(),
    };
    await record("links", data, prev?._id || null);
    return notify([user], u.name + " invited you to collaborate", "network");
  }
  if (action === "respond") {
    const l = await s.get("links", key);
    ensure(
      l.status === "Pending" &&
        ((l.from === me && b.status === "Cancelled") ||
          (l.to === me && ["Accepted", "Declined"].includes(b.status))),
    );
    await s.set("links", key, { status: b.status });
    return notify(
      l.pairIds,
      u.name + " · " + b.status + " request",
      b.status === "Accepted" ? "messages/" + key : "network",
    );
  }
  if (action === "send" || action === "read") {
    const [collection, r, peers] = await room(s, key, u);
    if (action === "read") {
      const seq = z.number().int().nonnegative().parse(b.seq);
      if (seq > (r.read?.[me] || 0) && seq <= r.seq)
        await s.set(collection, key, { ["read." + me]: seq });
      return;
    }
    const seq = (r.seq || 0) + 1,
      { body } = parse("message", b);
    await s.add("messages", { room: key, user: me, seq, body });
    await s.set(collection, key, {
      seq,
      last: { body: body.slice(0, 90), at: now(), user: me },
      ["read." + me]: seq,
    });
    return;
  }
  if (
    [
      "round",
      "job",
      "pledge",
      "apply",
      "progress",
      "meeting",
      "schedule",
    ].includes(action)
  )
    return commerce({ s, u, key, b, file, notify, log, check, record }, action);
  const sid = z.uuid().parse(b.startup);
  const t = await s.get("startups", sid);
  if (
    t.suspension &&
    !["assign", "declineInvite", "revoke", "remove", "deleteFile"].includes(
      action,
    )
  )
    check(false, "This startup is suspended.");
  const owner = t.owner === me,
    mentor = admin || t.mentor === me;
  const item = async (c) => {
    const doc = await s.get(c, key);
    ensure(doc.startup === sid);
    return doc;
  };
  const ping = (title, path) =>
    notify([t.owner, t.mentor], title, path + "/" + sid);
  let title;
  switch (action) {
    case "assign": {
      ensure(admin);
      const data = parse(action, b);
      if (data.mentor) {
        const person = await s.get("users", data.mentor);
        ensure(person.active && person.role === "mentor");
      }
      await s.set("startups", sid, data);
      title = "Updated mentorship and incubation · " + t.name;
      await notify([t.owner, data.mentor], title, "workspace/" + sid);
      break;
    }
    case "invite": {
      ensure(owner);
      const data = parse(action, b);
      const person = await s.find("users", { email: data.email });
      check(
        data.email !== u.email &&
          (!person ||
            (person.active && !t.members.some((m) => m.user === person._id))),
        "Already on this team or inactive.",
      );
      const prev = await s.find("invites", { startup: sid, email: data.email });
      check(!prev || prev.expires < now(), "Invitation already pending.");
      await record(
        "invites",
        {
          startup: sid,
          ...data,
          recipient: person?._id || "",
          code: person ? "" : randomBytes(16).toString("hex"),
          expires: new Date(Date.now() + 7 * 86400000).toISOString(),
        },
        prev?._id || null,
      );
      if (person) await notify([person._id], "Join " + t.name, "workspace");
      title = "Invited a teammate";
      break;
    }
    case "acceptInvite":
    case "declineInvite":
    case "revoke": {
      const invite = await item("invites");
      ensure(action === "revoke" ? owner : invite.email === u.email);
      if (action === "acceptInvite") {
        ensure(
          invite.recipient
            ? invite.recipient === me
            : !!invite.code && invite.code === b.code,
          "Ask the founder for your private invitation code.",
          400,
        );
        check(invite.expires > now(), "Invitation expired.");
        if (!t.members.some((m) => m.user === me))
          await s.set("startups", sid, {
            members: [...t.members, { user: me, position: invite.position }],
          });
      }
      await s.remove("invites", { _id: key });
      title =
        action === "acceptInvite"
          ? "Joined the team"
          : "Closed a team invitation";
      await ping(title, "workspace");
      break;
    }
    case "remove":
    case "position": {
      ensure(owner && t.members.some((m) => m.user === user));
      const members = t.members.filter((m) => m.user !== user);
      if (action === "position") members.push({ user, ...parse(action, b) });
      await s.set("startups", sid, { members });
      title = "Updated team membership";
      break;
    }
    case "document":
    case "deleteFile": {
      ensure(owner);
      const previous = key ? await item("files") : null;
      if (action === "deleteFile") {
        ensure(previous);
        await s.remove("files", { _id: key });
        await s.remove("blobs", { _id: previous.file });
        title = "Removed a document";
        break;
      }
      const data = parse(action, b);
      check(
        !data.share || data.category === "Pitch deck",
        "Only pitch decks can be shared.",
      );
      check(previous || file, "Attach a document.");
      await record("files", {
        ...data,
        startup: sid,
        file: await upload(s, file, false, previous?.file),
        name: file?.originalname || previous?.name,
      });
      title = "Saved document · " + data.title;
      break;
    }
    case "idea": {
      ensure(owner);
      if (key)
        check(
          (await item("ideas")).status === "Draft",
          "Only drafts can be changed.",
        );
      await record("ideas", {
        ...parse(action, b),
        startup: sid,
        status: "Draft",
        feedback: [],
      });
      title = "Saved an idea";
      break;
    }
    case "submit":
    case "begin":
    case "feedback":
    case "decision": {
      const idea = await item("ideas");
      ensure(action === "submit" ? owner : mentor);
      let change;
      if (action === "submit") {
        check(idea.status === "Draft", "Already submitted.");
        change = { status: "Submitted", submitted: now() };
      }
      if (action === "begin") {
        check(idea.status === "Submitted", "Submit before review.");
        change = { status: "Under review", reviewed: now() };
      }
      if (action === "feedback") {
        check(idea.status !== "Draft", "Submit before review.");
        change = {
          feedback: [
            ...idea.feedback,
            { user: me, at: now(), ...parse(action, b) },
          ],
        };
      }
      if (action === "decision") {
        check(idea.status === "Under review", "Start review first.");
        const d = parse(action, b);
        change = {
          status: d.status,
          reason: d.body,
          decided: now(),
          reviewer: me,
        };
      }
      await s.set("ideas", key, change);
      title = (change.status || "Feedback") + " · " + idea.title;
      await ping(title, "ideas");
      break;
    }
    case "task":
    case "deleteTask": {
      ensure(owner || mentor);
      if (key) await item("tasks");
      if (action === "deleteTask") {
        ensure(key);
        await s.remove("tasks", { _id: key });
        title = "Removed a milestone";
      } else {
        const data = parse("task", b);
        await record("tasks", { ...data, startup: sid });
        title = data.status + " · " + data.title;
      }
      await ping(title, "ideas");
      break;
    }
    case "review": {
      ensure(mentor);
      if (key) ensure((await item("reviews")).user === me);
      await record("reviews", { startup: sid, user: me, ...parse(action, b) });
      title = "Evaluated " + t.name;
      await ping(title, "ideas");
      break;
    }
    default:
      ensure(false, "Unknown action.", 400);
  }
  await log(sid, title);
}
