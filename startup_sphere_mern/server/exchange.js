import { z } from "zod";
import { ensure, now } from "./db.js";
import { parse } from "./fields.js";

// Store whole cents and basis points. All writes run in the caller's MongoDB transaction.
const initial = (u) => (u.role === "investor" ? 100000000 : 5000000);
const balance = async (s, u) =>
  (await s.find("wallets", { _id: u._id }))?.cents ?? initial(u);
export async function finances(s, u) {
  const me = u._id;
  const [cents, entries, offers, reports] = await Promise.all([
    balance(s, u),
    s.list("ledger", { $or: [{ from: me }, { to: me }] }),
    s.list("offers", { $or: [{ owner: me }, { investor: me }] }),
    s.list("reports", u.role === "admin" ? {} : { reporter: me }),
  ]);
  return { wallet: { cents, opening: initial(u), entries }, offers, reports };
}
async function transfer(s, from, to, cents, details) {
  ensure(
    Number.isSafeInteger(cents) &&
      cents > 0 &&
      from.active &&
      (!to || (to.active && to._id !== from._id)),
    "Check the amount and active accounts.",
    400,
  );
  for (const [u, delta] of [
    [from, -cents],
    [to, cents],
  ]) {
    if (!u) continue;
    const next = (await balance(s, u)) + delta;
    ensure(
      Number.isSafeInteger(next) && next >= 0,
      "Insufficient demo balance.",
      400,
    );
    await s.update(
      "wallets",
      { _id: u._id },
      { $set: { cents: next } },
      { upsert: true },
    );
  }
  await s.add("ledger", {
    ...details,
    from: from._id,
    to: to?._id ?? null,
    cents,
  });
}
export function publishedProfile(p) {
  const { username, name, location, bio, tags, url, investor } = p;
  return {
    username,
    name,
    location,
    bio,
    tags,
    url,
    investor,
    role: "investor",
  };
}
export const exchangeActions = [
  "offer",
  "decideOffer",
  "discuss",
  "salary",
  "report",
  "moderate",
  "settle",
  "waive",
];
export async function exchange({ s, u, action, b, key, user, notify, check }) {
  const me = u._id,
    startup = z.uuid().parse(b.startup),
    t = await s.get("startups", startup);
  const owner = t.owner === me,
    admin = u.role === "admin",
    path = "workspace/" + startup;
  const guard = () => check(!t.suspension, "This startup is suspended.");
  const closeOffers = async (filter, status) => {
    const query = { startup, status: "Pending", ...filter };
    const affected = await s.list("offers", query, { investor: 1 });
    if (!affected.length) return;
    await s.update("offers", query, { $set: { status, resolved: now() } });
    await notify(
      affected.map((o) => o.investor),
      status + " equity offer · " + t.name,
      "wallet/offers",
    );
  };
  const decision = async (status, reason) => {
    await s.set("reports", key, {
      status,
      reason,
      reviewer: me,
      reviewed: now(),
    });
  };
  if (action === "report") {
    ensure(!owner && !admin);
    const data = parse("report", b);
    check(
      !(await s.find("reports", { startup, reporter: me, status: "Open" })),
      "Your report is already awaiting review.",
    );
    // Lock the startup so concurrent reports from the same user cannot duplicate.
    await s.set("startups", startup, {
      reportVersion: (t.reportVersion || 0) + 1,
    });
    await s.add("reports", { startup, reporter: me, ...data, status: "Open" });
    return notify(
      (await s.list("users", { role: "admin", active: true })).map(
        (x) => x._id,
      ),
      "New startup report · " + t.name,
      "admin/reports",
    );
  }
  if (action === "moderate") {
    ensure(admin);
    const r = await s.get("reports", key);
    ensure(r.startup === startup && r.status === "Open");
    const { reason, resolution, amount } = parse("moderate", b);
    if (resolution === "Suspend") {
      guard();
      const cents = Math.round(amount * 100);
      check(
        cents > 0 && cents <= 5000000,
        "Enter a fine between $0.01 and $50,000.",
      );
      await s.set("startups", startup, {
        suspension: { report: key, cents, reason },
      });
      await s.set("reports", key, { cents });
      await closeOffers({}, "Cancelled");
    } else check(!amount, "Only a suspension can include a fine.");
    const status = {
      Dismiss: "Dismissed",
      Warn: "Warning",
      Suspend: "Suspended",
    }[resolution];
    await decision(status, reason);
    if (resolution !== "Dismiss")
      await notify([t.owner], status + " · " + t.name + " · " + reason, "mine");
    return notify([r.reporter], "Report reviewed · " + t.name, path);
  }
  if (action === "settle" || action === "waive") {
    ensure(action === "settle" ? owner : admin);
    const fine = t.suspension;
    check(fine && fine.report === key, "No matching outstanding fine.");
    if (action === "settle")
      await transfer(s, u, null, fine.cents, {
        _id: "fine:" + key,
        kind: "Fine",
        startup,
      });
    await s.set("reports", key, {
      status: owner ? "Paid" : "Waived",
      restored: now(),
      restoredBy: me,
    });
    await s.set("startups", startup, { suspension: null });
    return notify([t.owner], "Startup restored · " + t.name, "mine");
  }
  if (action === "salary") {
    guard();
    ensure(owner && t.members.some((m) => m.user === user));
    const { period, amount } = parse("salary", b);
    const cents = Math.round(amount * 100);
    const id = ["salary", startup, user, period].join(":");
    check(
      !(await s.find("ledger", { _id: id })),
      "Salary already paid for this month.",
    );
    const employee = await s.get("users", user);
    await transfer(s, u, employee, cents, {
      _id: id,
      kind: "Salary",
      startup,
      period,
    });
    await s.set("startups", startup, { lastPayment: now() });
    return notify(
      [user],
      "Salary received · " + t.name + " · " + period,
      "wallet",
    );
  }
  if (action === "offer") {
    guard();
    ensure(u.role === "investor" && !owner);
    const { amount, equity, body } = parse("offer", b);
    const cents = Math.round(amount * 100),
      points = Math.round(equity * 100);
    check(
      cents > 0 && cents <= (await balance(s, u)),
      "Check your available balance.",
    );
    check(
      points > 0 && points + (t.allocated || 0) <= 10000,
      "Check the remaining founder share.",
    );
    check((await s.get("users", t.owner)).active, "Founder is inactive.");
    check(
      !(await s.find("offers", { startup, investor: me, status: "Pending" })),
      "Withdraw your existing offer first.",
    );
    await s.add("offers", {
      startup,
      owner: t.owner,
      investor: me,
      cents,
      points,
      body,
      status: "Pending",
    });
    await s.set("startups", startup, {
      offerVersion: (t.offerVersion || 0) + 1,
    });
    return notify(
      [t.owner],
      u.name + " sent an equity offer · " + t.name,
      "mine",
    );
  }
  const offer = await s.get("offers", key);
  ensure(offer.startup === startup && offer.owner === t.owner);
  const investor = await s.get("users", offer.investor);
  if (action === "discuss") {
    guard();
    ensure(
      owner &&
        investor.active &&
        ["Pending", "Accepted"].includes(offer.status),
    );
    const pairIds = [offer.investor, me].sort(),
      pair = pairIds.join(":");
    const old = await s.find("links", { pair });
    if (old?.status === "Accepted") return;
    const data = {
      pairIds,
      pair,
      from: offer.investor,
      to: me,
      status: "Accepted",
      kind: "Investment",
      title: t.name,
      body: offer.body,
      seq: 1,
      last: { user: offer.investor, body: offer.body.slice(0, 90), at: now() },
    };
    if (old) await s.set("links", old._id, data);
    const room = old?._id || (await s.add("links", data))._id;
    await s.add("messages", {
      room,
      user: offer.investor,
      seq: 1,
      body: offer.body,
    });
    return notify(
      [offer.investor],
      "Founder opened a conversation · " + t.name,
      "messages/" + room,
    );
  }
  ensure(
    offer.status === "Pending" &&
      (b.status === "Withdrawn"
        ? offer.investor === me
        : owner && ["Accepted", "Declined"].includes(b.status)),
  );
  if (b.status === "Accepted") {
    guard();
    const allocated = (t.allocated || 0) + offer.points;
    check(allocated <= 10000, "There is not enough founder equity left.");
    await transfer(s, investor, u, offer.cents, {
      _id: "equity:" + key,
      kind: "Equity investment",
      startup,
      points: offer.points,
    });
    await s.set("startups", startup, { allocated });
    await closeOffers(
      { _id: { $ne: key }, points: { $gt: 10000 - allocated } },
      "Expired",
    );
  }
  await s.set("offers", key, { status: b.status, resolved: now() });
  return notify(
    [offer.investor, t.owner],
    b.status + " equity offer · " + t.name,
    "wallet/offers",
  );
}
