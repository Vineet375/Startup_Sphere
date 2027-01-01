import { ensure } from "./db.js";
import { finances } from "./exchange.js";
export const belongs = (team, u) =>
  team.owner === u._id ||
  team.mentor === u._id ||
  team.members.some((m) => m.user === u._id);
export const open = (l) =>
  l.status === "Open" &&
  l.open <= new Date().toISOString().slice(0, 10) &&
  l.close >= new Date().toISOString().slice(0, 10);
export const publicUser = { hash: 0, phone: 0, email: 0 };
export async function state(s, u) {
  const me = u._id,
    admin = u.role === "admin";
  const [people, startups, links, events, alerts] = await Promise.all([
    s.list(
      "users",
      admin ? {} : { active: true },
      admin ? { hash: 0 } : publicUser,
    ),
    s.list("startups"),
    s.list("links", { pairIds: me }),
    s.list("events"),
    s.list("alerts", { user: me }, undefined, 100),
  ]);
  const own = startups.filter((t) => t.owner === me).map((t) => t._id);
  const teams = startups
    .filter((t) => admin || belongs(t, u))
    .map((t) => t._id);
  const internal = { startup: { $in: teams } };
  const apps = await s.list(
    "applications",
    admin ? {} : { $or: [{ user: me }, { startup: { $in: own } }] },
  );
  const listings = await s.list(
    "listings",
    admin
      ? {}
      : {
          $or: [
            { status: { $in: ["Open", "Published"] } },
            { startup: { $in: own } },
            { _id: { $in: apps.map((a) => a.listing) } },
          ],
        },
  );
  const suspended = new Set(
    startups.filter((t) => t.suspension).map((t) => t._id),
  );
  for (const l of listings) if (suspended.has(l.startup)) l.paused = true;
  const pitches = listsOpen(
    listings.filter((x) => !x.paused),
    u,
  );
  const [files, ideas, reviews, tasks, activity, meetings, invites] =
    await Promise.all([
      s.list("files", {
        $or: [internal, { share: true, startup: { $in: pitches } }],
      }),
      s.list("ideas", internal),
      s.list("reviews", internal),
      s.list("tasks", internal),
      s.list("activity", admin ? {} : internal, undefined, 100),
      s.list("meetings", { application: { $in: apps.map((a) => a._id) } }),
      s.list("invites", {
        $or: [{ email: u.email }, { startup: { $in: own } }],
      }),
    ]);
  for (const invite of invites)
    if (!own.includes(invite.startup)) {
      invite.needsCode = !!invite.code;
      delete invite.code;
    }
  const collaborations = admin
    ? await s.list(
        "links",
        {},
        { from: 1, to: 1, status: 1, kind: 1, created: 1 },
      )
    : [];
  const rooms = [];
  for (const t of startups) {
    if (belongs(t, u))
      rooms.push({
        id: t._id,
        name: t.name,
        group: true,
        seq: t.seq || 0,
        read: t.read?.[me] || 0,
        last: t.last,
      });
    if (!teams.includes(t._id)) delete t.members;
    delete t.offerVersion;
    delete t.reportVersion;
    delete t.lastPayment;
    delete t.marketUpdated;
    if (t.suspension && !admin && t.owner !== me) t.suspension = true;
    delete t.read;
    delete t.last;
    delete t.seq;
  }
  for (const l of links)
    if (l.status === "Accepted") {
      const peer = l.pairIds.find((p) => p !== me);
      rooms.push({
        id: l._id,
        peer,
        name: people.find((p) => p._id === peer)?.name || "Inactive account",
        seq: l.seq || 0,
        read: l.read?.[me] || 0,
        last: l.last,
        seen: l.read?.[peer] || 0,
      });
    }
  for (const e of events) {
    e.count = e.attendees.length;
    e.joined = e.attendees.includes(me);
    if (!admin && e.owner !== me) {
      delete e.attendees;
      delete e.attended;
      if (!e.joined) delete e.url;
    }
  }
  const { hash, ...profile } = u;
  return {
    me: profile,
    ...(await finances(s, u)),
    collaborations,
    people,
    startups,
    teams,
    ideas,
    tasks,
    reviews,
    files,
    invites,
    links,
    events,
    rooms,
    alerts,
    listings,
    apps,
    meetings,
    activity,
  };
}
function listsOpen(list, u) {
  return u.role === "investor" ? list.filter(open).map((l) => l.startup) : [];
}
export async function room(s, key, u) {
  const team = await s.find("startups", { _id: key });
  if (team) {
    ensure(belongs(team, u));
    return [
      "startups",
      team,
      [team.owner, team.mentor, ...team.members.map((m) => m.user)].filter(
        Boolean,
      ),
    ];
  }
  const l = await s.get("links", key);
  ensure(l.status === "Accepted" && l.pairIds.includes(u._id));
  return ["links", l, l.pairIds];
}
export async function download(s, u, key) {
  const image =
    (await s.find("users", { avatar: key })) ||
    (await s.find("startups", { logo: key }));
  if (!image) {
    const f =
      (await s.find("files", { file: key })) ||
      (await s.find("applications", { file: key }));
    ensure(f, "File not found.", 404);
    const t = await s.get("startups", f.startup);
    ensure(
      u.role === "admin" ||
        (f.listing
          ? f.user === u._id || t.owner === u._id
          : belongs(t, u) ||
            (!t.suspension &&
              u.role === "investor" &&
              f.share &&
              (
                await s.list("listings", { startup: t._id, status: "Open" })
              ).some(open))),
    );
  }
  return s.get("blobs", key);
}
