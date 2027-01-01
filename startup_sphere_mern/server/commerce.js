import { ensure, now } from "./db.js";
import { parse, upload } from "./fields.js";
import { open } from "./state.js";
import { z } from "zod";
export async function commerce(
  { s, u, key, b, file, notify, log, check, record },
  action,
) {
  const me = u._id;
  if (["round", "job"].includes(action)) {
    const t = await s.get("startups", z.uuid().parse(b.startup));
    ensure(t.owner === me);
    check(!t.suspension, "This startup is suspended.");
    await s.set("startups", t._id, { marketUpdated: now() });
    const d = parse(action, b);
    if (key) {
      const old = await s.get("listings", key);
      ensure(old.startup === t._id && old.kind === action);
    }
    if (action === "round")
      check(
        d.target > 0 && d.min <= d.target && d.open <= d.close,
        "Check target, minimum and round dates.",
      );
    else check(d.remote || d.location, "Choose remote or specify a location.");
    await record("listings", { ...d, kind: action, startup: t._id, owner: me });
    return log(t._id, "Saved " + d.title);
  }
  const applying = ["apply", "pledge"].includes(action);
  const appointment =
    action === "schedule" || (action === "meeting" && key)
      ? await s.get("meetings", key)
      : null;
  const a = applying
    ? null
    : await s.get(
        "applications",
        appointment?.application ||
          (action === "meeting" ? z.uuid().parse(b.application) : key),
      );
  const l = await s.get("listings", applying ? key : a.listing);
  const startup = await s.get("startups", l.startup);
  if (
    !(action === "progress" && b.status === "Withdrawn") &&
    !(action === "schedule" && b.status === "Cancelled")
  ) {
    check(!startup.suspension, "This startup is suspended.");
    await s.set("startups", startup._id, { marketUpdated: now() });
  }
  const job = l.kind === "job",
    dest = job ? "jobs" : "funding",
    owner = l.owner === me;
  const info = {
    startup: l.startup,
    listing: l._id,
    owner: l.owner,
    kind: l.kind,
  };
  if (applying) {
    ensure(
      !owner &&
        (job
          ? u.role === "applicant" && action === "apply"
          : u.role === "investor" && action === "pledge"),
    );
    check(
      job ? l.status === "Published" && l.close >= now().slice(0, 10) : open(l),
      "Applications are closed.",
    );
    const d = parse(action, b);
    if (job) {
      check(
        file && /\.(pdf|docx?)$/i.test(file.originalname),
        "Add a PDF or Word résumé.",
      );
      d.file = await upload(s, file);
    } else
      check(d.amount > 0 && d.amount >= l.min, "Check the minimum commitment.");
    await s.add("applications", {
      ...d,
      ...info,
      user: me,
      status: "Submitted",
    });
    await s.set("listings", l._id, { lastApplication: now() });
    return notify([l.owner], u.name + " applied · " + l.title, dest);
  }
  const terminal = job ? ["Hired", "Withdrawn", "Rejected"] : ["Withdrawn"];
  check(!terminal.includes(a.status), "Application is closed.");
  if (action === "progress") {
    const status = b.status;
    if (status === "Withdrawn")
      ensure(a.user === me && !["Accepted", "Rejected"].includes(a.status));
    else
      ensure(
        owner &&
          (job
            ? ["Reviewing", "Shortlisted", "Interview", "Hired", "Rejected"]
            : ["Reviewing", "Accepted", "Rejected"]
          ).includes(status),
      );
    if (a.status === status) return;
    await s.set("applications", a._id, { status, responded: now() });
    if (status === "Hired") {
      const team = await s.get("startups", l.startup);
      const hire = await s.get("users", a.user);
      check(hire.active, "This account is inactive.");
      if (!team.members.some((m) => m.user === a.user))
        await s.set("startups", l.startup, {
          members: [...team.members, { user: a.user, position: l.title }],
        });
      await s.remove("invites", { startup: l.startup, email: hire.email });
    }
    if (["Hired", "Rejected", "Withdrawn"].includes(status))
      await s.update(
        "meetings",
        { application: a._id, status: "Scheduled" },
        { $set: { status: "Cancelled" } },
      );
    if (!job) {
      // Serialize decisions for this round and recompute commitments in cents.
      const accepted = await s.list("applications", {
        listing: l._id,
        status: "Accepted",
      });
      const cents = accepted.reduce(
        (n, x) => n + Math.round(x.amount * 100),
        0,
      );
      check(Number.isSafeInteger(cents), "Commitment total out of range.");
      await s.set("listings", l._id, { raised: cents / 100 });
    }
    await log(l.startup, status + " · " + l.title);
    return notify([l.owner, a.user], status + " · " + l.title, dest);
  }
  ensure(owner && a.status !== "Rejected");
  if (appointment)
    check(appointment.status === "Scheduled", "Meeting already closed.");
  if (action === "meeting") {
    const data = parse(action, b);
    check(
      data.start > now() && data.duration <= 1440 && (data.venue || data.url),
      "Choose a future time and a location or link. Maximum duration is one day.",
    );
    await record("meetings", {
      ...data,
      ...info,
      application: a._id,
      user: a.user,
      status: "Scheduled",
    });
    await s.set("applications", a._id, {
      status: job ? "Interview" : a.status,
    });
  } else {
    ensure(["Completed", "Cancelled"].includes(b.status));
    await s.set("meetings", key, { status: b.status });
  }
  return notify(
    [a.user],
    (job ? "Interview" : "Meeting") + " · " + l.title,
    dest,
  );
}
