import { store, now } from "./db.js";
import { addUser } from "./auth.js";

export async function seed(db, password) {
  const s = store(db);
  if (await s.find("users")) return;
  const users = {};
  for (const [role, name, tags, location, bio] of [
    [
      "founder",
      "Maya Chen",
      "Product, Climate tech",
      "Bengaluru",
      "Building simpler energy tools for independent retailers.",
    ],
    [
      "mentor",
      "Eli Brooks",
      "Go-to-market, Pricing",
      "London",
      "I help early teams learn where to focus their first sales efforts.",
    ],
    [
      "applicant",
      "Nia Patel",
      "Design systems, Research",
      "Ahmedabad",
      "Product designer interested in bringing data to life.",
    ],
    [
      "investor",
      "Ava Martin",
      "Pre-seed, Software",
      "New York",
      "Backing early teams tackling hard problems in everyday industries.",
    ],
    [
      "admin",
      "Alex Rivera",
      "Community, Operations",
      "Mumbai",
      "Managing the StartupSphere incubator.",
    ],
    [
      "founder",
      "Leo Park",
      "Operations, Logistics",
      "Pune",
      "Building new tools for urban deliveries.",
    ],
    [
      "mentor",
      "Sana Shah",
      "Finance, Growth",
      "Mumbai",
      "Helping founders build sustainable businesses.",
    ],
  ]) {
    const username = users[role] ? name.split(" ")[0].toLowerCase() : role;
    const person = await addUser(s, {
      username,
      name,
      email: username + "@example.test",
      password,
      role,
      tags,
      bio,
      location,
    });
    users[username] = person._id;
  }
  const { founder, mentor, applicant, investor, leo } = users;
  await s.set("users", investor, {
    investor: {
      org: "Northline Ventures",
      focus: "Clean energy and circular supply chains",
      type: "Angel",
      industries: "Climate, SaaS",
      stages: "Seed",
      min: 10000,
      max: 120000,
    },
  });
  const startup = (
    await s.add("startups", {
      name: "Helio Labs",
      category: "Clean energy",
      tagline: "Better energy decisions for local shops",
      body: "We help retailers track peak hours, plan equipment upgrades and lower their monthly bills.",
      stage: "Prototype",
      status: "Incubating",
      owner: founder,
      mentor,
      members: [],
      seq: 1,
      last: {
        user: mentor,
        at: now(),
        body: "Let’s walk through your pilot this week.",
      },
    })
  )._id;
  const other = (
    await s.add("startups", {
      name: "Parcelway",
      category: "Logistics",
      tagline: "Smarter last-mile delivery",
      body: "Helping dispatchers group short trips.",
      stage: "Seed",
      status: "Active",
      owner: leo,
      mentor,
      members: [],
    })
  )._id;
  const at = (days, hour = 14) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const date = (d) => at(d).slice(0, 10);
  for (const [i, title] of [
    "Interview 12 shop owners",
    "Build the usage dashboard",
    "Launch the first pilot",
    "Review pilot feedback",
    "Prepare the seed pitch",
  ].entries())
    await s.add("tasks", {
      startup,
      title,
      body: "Share the outcome with the team at our next review.",
      status: i < 2 ? "Complete" : i === 2 ? "In progress" : "Planned",
      due: date(i * 3 - 4),
    });
  for (const [title, status] of [
    ["Smart meter insights", "Under review"],
    ["Weekly cost forecast", "Draft"],
  ])
    await s.add("ideas", {
      startup,
      title,
      industry: "Energy",
      problem: "Utility bills arrive too late to make changes.",
      solution: "Send a weekly estimate.",
      audience: "Small shops",
      body: "Forecast monthly spend with smart meter readings.",
      status,
      feedback: [],
    });
  for (const [i, title] of [
    "Pitch practice with mentors",
    "Designing your first pilot",
    "Founder coffee hour",
  ].entries())
    await s.add("events", {
      owner: mentor,
      title,
      type: ["Workshop", "Webinar", "Networking"][i],
      body: "Meet other teams and bring a challenge for the group to work through.",
      venue: "Studio " + (i + 1),
      start: at(2 + i * 3),
      end: at(2 + i * 3, 16),
      attendees: [founder, investor],
      attended: [],
      capacity: 20,
    });
  const link = await s.add("links", {
    pairIds: [founder, mentor],
    pair: [founder, mentor].sort().join(":"),
    from: founder,
    to: mentor,
    title: "Pilot launch",
    kind: "Mentorship",
    body: "Could you review our pilot?",
    status: "Accepted",
    seq: 2,
    last: {
      at: now(),
      body: "Thursday works. Bring the latest numbers!",
      user: mentor,
    },
  });
  await s.add("links", {
    pairIds: [founder, leo],
    pair: [founder, leo].sort().join(":"),
    from: leo,
    to: founder,
    title: "Retail pilot partners",
    kind: "Partnership",
    body: "Three of our customers are interested in your pilot. Want to compare notes?",
    status: "Pending",
  });
  for (const [room, user, seq, body] of [
    [startup, mentor, 1, "Let’s walk through your pilot this week."],
    [link._id, founder, 1, "Could we review our pilot on Thursday?"],
    [link._id, mentor, 2, link.last.body],
  ])
    await s.add("messages", { room, user, seq, body });
  const r = await s.add("listings", {
    startup,
    kind: "round",
    title: "Helio seed round",
    type: "Seed",
    owner: founder,
    status: "Open",
    target: 250000,
    min: 5000,
    raised: 75000,
    open: date(-10),
    close: date(40),
    body: "Expand from 12 to 100 retail pilots.",
  });
  await s.add("applications", {
    owner: founder,
    listing: r._id,
    startup,
    user: investor,
    kind: "round",
    amount: 75000,
    status: "Accepted",
    body: "Interested in scaling the pilot.",
  });
  for (const [title, sid, owner] of [
    ["Product designer", startup, founder],
    ["Frontend engineer", other, leo],
  ])
    await s.add("listings", {
      title,
      owner,
      startup: sid,
      kind: "job",
      level: "Mid",
      type: "Full time",
      status: "Published",
      close: date(25),
      remote: true,
      body: "Join a small team building tools for local businesses.",
      responsibilities: "Own discovery through delivery.",
      requirements: "A portfolio of customer-facing projects.",
      min: 40000,
      max: 70000,
    });
  for (const title of [
    "Mentor assigned",
    "Submitted Smart meter insights",
    "Retail pilot funding accepted",
  ])
    await s.add("activity", { startup, actor: founder, title });
  await s.add("alerts", {
    user: founder,
    actor: leo,
    title: "Leo invited you to collaborate",
    path: "network",
    read: false,
  });
  return users;
}
