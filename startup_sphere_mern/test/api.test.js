import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./harness.js";

test("Separate MERN instance", async (t) => {
  const { users, password, origin, stop } = await fixture();
  t.after(stop);
  async function account(login) {
    let cookie = "";
    async function request(path, data, status = 200, file) {
      const headers = { "X-Sphere": "1", cookie };
      let body;
      if (file) {
        body = new FormData();
        body.append("data", JSON.stringify(data));
        body.append("file", new Blob(["%PDF-1.7"]), file);
      } else if (data) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(data);
      }
      const r = await fetch(origin + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers,
        body,
      });
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      const result = await (r.headers.get("content-type")?.includes("json")
        ? r.json()
        : r.text());
      assert.equal(r.status, status, path + " " + (result.error || ""));
      return result;
    }
    if (login) await request("auth/login", { login, password });
    return {
      request,
      state: () => request("state"),
      do: (name, d, status, file) => request("do/" + name, d, status, file),
    };
  }
  const [f, m, i, a, admin, p, anon] = await Promise.all(
    ["founder", "mentor", "investor", "applicant", "admin", "leo", null].map(
      account,
    ),
  );
  const d = await f.state(),
    startup = d.teams[0],
    id = d.ideas.find((x) => x.status === "Draft")._id;
  await t.test(
    "six-character minimum for registration and password changes",
    async () => {
      const member = await account();
      const login = "boundary";
      const profile = {
        name: "Test Member",
        username: login,
        email: "boundary@example.test",
        role: "applicant",
      };
      await member.request(
        "auth/register",
        { ...profile, password: "abcde" },
        400,
      );
      await member.request("auth/register", { ...profile, password: "abcdef" });
      await member.request(
        "auth/password",
        { current: "abcdef", password: "abcde" },
        400,
      );
      await member.request("auth/password", {
        current: "abcdef",
        password: "ghijkl",
      });
      await member.request("state", null, 401);
      await member.request("auth/login", { login, password: "ghijkl" });
      await member.request("auth/logout", {});
    },
  );
  await t.test("registration and role controls", async () => {
    await anon.request("state", null, 401);
    const x = {
      name: "Test User",
      username: "testuser",
      password,
      email: "user@example.test",
    };
    await anon.request("auth/register", { ...x, role: "admin" }, 400);
    await anon.request("auth/register", { ...x, role: "founder" });
    await anon.do("startup", {
      name: "Delta",
      tagline: "Delta tools",
      category: "Design",
      stage: "Seed",
      body: "Studio",
    });
    assert.equal((await anon.state()).teams.length, 1);
    await anon.request("auth/password", {
      current: password,
      password: password + "2",
    });
    await anon.request("state", null, 401);
    await anon.request("auth/login", {
      login: x.email,
      password: password + "2",
    });
    await anon.request("auth/logout", {});
  });
  await t.test(
    "new invitee needs the private code and the matching account",
    async () => {
      const email = "new@example.test";
      await f.do("invite", { startup, email, position: "Engineer" });
      await anon.request("auth/register", {
        name: "New Member",
        username: "new_member",
        role: "applicant",
        password,
        email,
      });
      const invitation = (await anon.state()).invites[0];
      assert(!invitation.code && invitation.needsCode);
      const target = { startup, id: invitation._id };
      await anon.do("acceptInvite", target, 400);
      const code = (await f.state()).invites.find(
        (v) => v.email === email,
      ).code;
      await anon.do("acceptInvite", { ...target, code });
      assert((await anon.state()).teams.includes(startup));
      await anon.do("acceptInvite", { ...target, code }, 404);
    },
  );
  await t.test("shared pitch deck and registration scope", async () => {
    await f.do(
      "document",
      { startup, title: "Pitch", category: "Pitch deck", share: true },
      200,
      "deck.pdf",
    );
    const shared = (await i.state()).files[0];
    assert.equal(await i.request("download/" + shared.file), "%PDF-1.7");
    await a.request("download/" + shared.file, null, 403);
    await f.do("document", {
      startup,
      id: shared._id,
      title: "Pitch",
      category: "Pitch deck",
      share: false,
    });
    await i.request("download/" + shared.file, null, 403);
    await f.do("deleteFile", { startup, id: shared._id });
  });
  await t.test("funding minimum, withdrawal and interview rules", async () => {
    const data = {
      startup,
      title: "Pilot",
      body: "Seed for first trial",
      type: "Seed",
      min: 500,
      target: 5000,
      open: new Date().toISOString().slice(0, 10),
      close: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      status: "Open",
    };
    await f.do("round", data);
    const listing = (await i.state()).listings.find((x) => x.title === "Pilot");
    await i.do("pledge", { id: listing._id, amount: 499, body: "Test" }, 400);
    await i.do("pledge", { id: listing._id, amount: 500, body: "Test" });
    const id = (await i.state()).apps.find(
      (x) => x.listing === listing._id,
    )._id;
    await f.do(
      "meeting",
      {
        application: id,
        start: new Date().toISOString(),
        body: "Pitch meeting",
        duration: 45,
        venue: "Office",
      },
      400,
    );
    await i.do("progress", { id, status: "Withdrawn" });
    await f.do("progress", { id, status: "Accepted" }, 400);
  });
  await t.test("assigned review and owner boundaries", async () => {
    await p.do("submit", { id, startup }, 403);
    await f.do("submit", { id, startup });
    await f.do(
      "decision",
      { id, startup, status: "Approved", body: "Yes" },
      403,
    );
    await m.do("begin", { id, startup });
    await m.do("feedback", { id, startup, body: "Details" });
    await m.do("decision", { id, startup, status: "Approved", body: "Ready" });
    assert.equal(
      (await f.state()).ideas.find((x) => x._id === id).status,
      "Approved",
    );
    await m.do("review", {
      startup,
      s0: 7,
      s1: 8,
      s2: 9,
      s3: 10,
      s4: 8,
      body: "Excellent",
    });
    await admin.do("assign", { startup, status: "Active", mentor: users.sana });
    await m.do("feedback", { id, startup, body: "Denied" }, 403);
    await admin.do("assign", {
      startup,
      status: "Active",
      mentor: users.mentor,
    });
  });
  await t.test("team invitation and file revocation", async () => {
    await f.do("invite", {
      startup,
      email: "applicant@example.test",
      position: "Analyst",
    });
    const invite = (await a.state()).invites[0];
    await p.do("acceptInvite", { startup, id: invite._id }, 403);
    await a.do("acceptInvite", { startup, id: invite._id });
    await f.do(
      "document",
      { startup, title: "Budget", category: "Financial" },
      200,
      "budget.pdf",
    );
    const path = "download/" + (await a.state()).files[0].file;
    assert.equal(await a.request(path), "%PDF-1.7");
    await f.do("remove", { startup, user: users.applicant });
    await a.request(path, null, 403);
    await a.request("messages/" + startup, null, 403);
  });
  await t.test("private collaboration and read receipts", async () => {
    const id = d.links.find((x) => x.status === "Pending")._id;
    await p.do("respond", { id, status: "Accepted" }, 403);
    await f.do("respond", { id, status: "Accepted" });
    await p.do("send", { id, body: "First message" });
    await admin.request("messages/" + id, null, 403);
    assert.equal((await f.request("messages/" + id))[0].body, "First message");
    await f.do("read", { id, seq: 1 });
    assert.equal((await p.state()).rooms.find((r) => r.id === id).seen, 1);
  });
  await t.test("last seat", async () => {
    await m.do("event", {
      title: "Final seat",
      type: "Workshop",
      body: "Test",
      capacity: 1,
      start: new Date(Date.now() + 3600000).toISOString(),
      end: new Date(Date.now() + 7200000).toISOString(),
      venue: "Office",
    });
    const id = (await m.state()).events[0]._id;
    const results = await Promise.allSettled([
      p.do("join", { id }),
      a.do("join", { id }),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await m.state()).events[0].count, 1);
  });
  await t.test("investor decision reversals", async () => {
    const x = d.apps[0];
    await f.do("progress", { id: x._id, status: "Rejected" });
    assert.equal(
      (await i.state()).listings.find((l) => l._id === x.listing).raised,
      0,
    );
    await f.do("progress", { id: x._id, status: "Accepted" });
    assert.equal(
      (await i.state()).listings.find((l) => l._id === x.listing).raised,
      75000,
    );
  });
  await t.test("hire once and protect resumes", async () => {
    const job = d.listings.find(
      (l) => l.kind === "job" && l.owner === users.founder,
    );
    await a.do(
      "apply",
      { id: job._id, body: "My experience" },
      200,
      "resume.pdf",
    );
    const app = (await a.state()).apps[0];
    await p.request("download/" + app.file, null, 403);
    await f.do("meeting", {
      application: app._id,
      body: "Design challenge",
      duration: 45,
      start: new Date(Date.now() + 360000).toISOString(),
      venue: "Office",
    });
    await f.do("progress", { id: app._id, status: "Hired" });
    await f.do("progress", { id: app._id, status: "Hired" }, 400);
    assert.equal((await a.state()).meetings[0].status, "Cancelled");
    assert.equal((await a.state()).teams[0], startup);
  });
  await t.test(
    "opt-in investor pages omit private fields and can be unpublished",
    async () => {
      const pub = "public/investors/investor";
      await anon.request(pub, null, 404);
      const details = (await i.state()).me.investor;
      await i.do("investor", { ...details, publish: true });
      const profile = await anon.request(pub);
      assert.equal(profile.investor.org, details.org);
      for (const secret of ["_id", "email", "hash", "phone", "wallet"])
        assert(!(secret in profile));
      await i.do("investor", details);
      await anon.request(pub, null, 404);
    },
  );
  await t.test(
    "equity offers require consent, settle once and respect remaining equity",
    async () => {
      const offer = {
        startup,
        amount: 10000.55,
        equity: 12.25,
        body: "Pilot funding",
      };
      assert((await i.state()).wallet.cents > (await f.state()).wallet.cents);
      await p.do("offer", offer, 403);
      await i.do("offer", { ...offer, amount: 1000001 }, 400);
      await i.do("offer", { ...offer, equity: 1.001 }, 400);
      await i.do("offer", offer);
      await i.do("offer", offer, 400);
      const id = (await f.state()).offers[0]._id;
      const decision = { startup, id, status: "Accepted" };
      assert.equal((await m.state()).offers.length, 0);
      await i.do("decideOffer", decision, 403);
      await f.do("discuss", { startup, id });
      const room = (await i.state()).rooms.find(
        (x) => x.peer === users.founder,
      );
      assert.equal(
        (await i.request("messages/" + room.id))[0].body,
        offer.body,
      );
      const result = await Promise.allSettled([
        f.do("decideOffer", decision),
        f.do("decideOffer", decision),
      ]);
      assert.equal(result.filter((x) => x.status === "fulfilled").length, 1);
      const investor = await i.state(),
        founder = await f.state();
      assert.equal(investor.wallet.cents, 98999945);
      assert.equal(founder.wallet.cents, 6000055);
      assert.equal(founder.wallet.entries.length, 1);
      assert.equal(
        founder.startups.find((t) => t._id === startup).allocated,
        1225,
      );
      await i.do("offer", { ...offer, equity: 88 }, 400);
      await i.do("offer", offer);
      await i.do("decideOffer", {
        startup,
        id: (await i.state()).offers[0]._id,
        status: "Withdrawn",
      });
      await i.do("offer", offer);
      await f.do("decideOffer", {
        startup,
        id: (await f.state()).offers[0]._id,
        status: "Declined",
      });
      assert.equal((await i.state()).wallet.cents, investor.wallet.cents);
    },
  );
  await t.test(
    "only the owner pays current employees once per month",
    async () => {
      const pay = {
        startup,
        user: users.applicant,
        amount: 2500.25,
        period: "2027-01",
      };
      await m.do("salary", pay, 403);
      await f.do("salary", { ...pay, user: users.mentor }, 403);
      await f.do("salary", { ...pay, amount: 1e7 }, 400);
      await f.do("salary", pay);
      await f.do("salary", pay, 400);
      assert.equal((await a.state()).wallet.cents, 5250025);
      assert.equal((await f.state()).wallet.cents, 5750030);
      assert.equal((await admin.state()).wallet.entries.length, 0);
    },
  );
  await t.test(
    "private reports, suspension, fine and reinstatement",
    async () => {
      const report = { startup, category: "Spam", body: "Sample report" };
      await i.do("offer", {
        startup,
        amount: 20,
        equity: 1,
        body: "Pending at suspension",
      });
      await f.do("report", report, 403);
      await m.do("report", report);
      await m.do("report", report, 400);
      assert.equal((await f.state()).reports.length, 0);
      const id = (await admin.state()).reports[0]._id;
      const review = {
        startup,
        id,
        reason: "Repeated spam",
        resolution: "Suspend",
        amount: 500,
      };
      await p.do("moderate", review, 403);
      await admin.do("moderate", review);
      assert.equal((await i.state()).offers[0].status, "Cancelled");
      await admin.do("moderate", review, 403);
      assert.equal(
        (await a.state()).startups.find((x) => x._id === startup).suspension,
        true,
      );
      await f.do(
        "salary",
        { startup, user: users.applicant, period: "2027-02", amount: 500 },
        400,
      );
      await i.do(
        "offer",
        { startup, amount: 1000, body: "Hi", equity: 1 },
        400,
      );
      await p.do("settle", { startup, id }, 403);
      await f.do("settle", { startup, id, amount: 0 });
      await f.do("settle", { startup, id }, 400);
      assert.equal((await f.state()).wallet.cents, 5700030);
      assert.equal((await m.state()).reports[0].status, "Paid");
      await m.do("report", report);
      const next = (await admin.state()).reports[0]._id;
      await admin.do("moderate", { ...review, id: next });
      await admin.do("waive", { startup, id: next });
      for (const [resolution, status] of [
        ["Warn", "Warning"],
        ["Dismiss", "Dismissed"],
      ]) {
        await m.do("report", report);
        const current = (await admin.state()).reports[0]._id;
        await admin.do("moderate", {
          startup,
          id: current,
          resolution,
          reason: "Review completed",
        });
        assert.equal((await m.state()).reports[0].status, status);
      }
      assert.equal((await f.state()).wallet.cents, 5700030);
      assert.equal(
        (await f.state()).startups.find((x) => x._id === startup).suspension,
        null,
      );
    },
  );
});
