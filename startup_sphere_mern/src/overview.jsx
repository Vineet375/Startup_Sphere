import React from "react";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  Lightbulb,
  Users,
  Briefcase,
  Wallet,
  Boxes,
  CheckCircle2,
  MessageSquare,
  Handshake,
  ClipboardList,
  Target,
  Clock,
  ChevronRight,
  Plus,
  CircleDashed,
} from "lucide-react";
import {
  useApp,
  Avatar,
  Art,
  Link,
  Panel,
  Badge,
  date,
  time,
  fmt,
  person,
  Empty,
  Edit,
  today,
} from "./ui";
export function Dashboard() {
  const d = useApp(),
    {
      me,
      teams,
      apps,
      listings,
      activity,
      meetings,
      tasks,
      startups,
      people,
      ideas,
      links,
    } = d;
  const team = startups.find((t) => t.owner === me._id),
    mine = tasks.filter((x) => !team || x.startup === team._id);
  const rounds = listings.filter((x) => !x.paused && x.kind === "round"),
    jobs = listings.filter((x) => !x.paused && x.kind === "job");
  const incoming = links.filter(
    (x) => x.to === me._id && x.status === "Pending",
  );
  const roles = {
    founder: [
      team
        ? team.name + " · " + (team.suspension ? "Suspended" : team.status)
        : "Founder workspace",
      team ? "Open startup" : "Register startup",
      "mine",
      [
        [Lightbulb, "Ideas", ideas.length, "ideas"],
        [
          Users,
          "Team members",
          team ? team.members.length + 1 : 0,
          "workspace",
        ],
        [
          Wallet,
          "Committed",
          fmt(
            rounds
              .filter((x) => x.owner === me._id)
              .reduce((n, l) => n + (l.raised || 0), 0),
          ),
          "funding",
        ],
        [
          Briefcase,
          "Open roles",
          jobs.filter(
            (x) =>
              x.owner === me._id &&
              x.status === "Published" &&
              x.close >= today(),
          ).length,
          "jobs",
        ],
      ],
    ],
    mentor: [
      "Mentor workspace",
      "Review ideas",
      "ideas",
      [
        [
          Boxes,
          "Assigned teams",
          startups.filter((x) => x.mentor === me._id).length,
          "workspace",
        ],
        [
          Lightbulb,
          "For review",
          ideas.filter((x) => x.status === "Submitted").length,
          "ideas",
        ],
        [
          Target,
          "Evaluations",
          d.reviews.filter((x) => x.user === me._id).length,
          "ideas",
        ],
        [
          CalendarDays,
          "Hosted events",
          d.events.filter((e) => e.owner === me._id).length,
          "events",
        ],
      ],
    ],
    investor: [
      me.investor?.org || "Investor workspace",
      "Explore startups",
      "workspace",
      [
        [Boxes, "Startups", startups.length, "workspace"],
        [
          Wallet,
          "Open rounds",
          rounds.filter(
            (l) =>
              l.status === "Open" && l.open <= today() && l.close >= today(),
          ).length,
          "funding",
        ],
        [Handshake, "Proposals", apps.length, "funding"],
        [
          Target,
          "Committed",
          fmt(
            apps
              .filter((a) => a.status === "Accepted")
              .reduce((n, a) => n + a.amount, 0),
          ),
          "funding",
        ],
      ],
    ],
    applicant: [
      "Talent workspace",
      "Find a role",
      "jobs",
      [
        [
          Briefcase,
          "Open positions",
          jobs.filter((x) => x.status === "Published" && x.close >= today())
            .length,
          "jobs",
        ],
        [ClipboardList, "Applications", apps.length, "jobs"],
        [
          CheckCircle2,
          "Shortlisted",
          apps.filter((x) => x.status === "Shortlisted").length,
          "jobs",
        ],
        [
          CalendarDays,
          "Interviews",
          meetings.filter((x) => x.status === "Scheduled").length,
          "jobs",
        ],
      ],
    ],
    admin: [
      "Platform administration",
      "Manage platform",
      "admin",
      [
        [Users, "Accounts", people.length, "admin"],
        [Boxes, "Startups", startups.length, "workspace"],
        [Lightbulb, "Ideas", ideas.length, "ideas"],
        [
          Wallet,
          "Committed",
          fmt(rounds.reduce((n, l) => n + (l.raised || 0), 0)),
          "funding",
        ],
      ],
    ],
  };
  const [subtitle, cta, path, stats] = roles[me.role];
  const completed = mine.filter((x) => x.status === "Complete").length,
    pct = mine.length ? Math.round((100 * completed) / mine.length) : 0;
  const upcoming = [
    ...d.events
      .filter((e) => !e.cancelled)
      .map((e) => ({ ...e, path: "events/" + e._id })),
    ...meetings
      .filter((m) => m.status === "Scheduled")
      .map((m) => ({
        start: m.start,
        title: listings.find((x) => x._id === m.listing)?.title,
        path: m.kind === "job" ? "jobs" : "funding",
      })),
  ]
    .filter((x) => new Date(x.start) > new Date())
    .sort((a, b) => a.start.localeCompare(b.start));
  const opp = (me.role === "applicant" ? jobs : rounds).filter(
    (l) =>
      l.close >= today() &&
      (l.kind === "job"
        ? l.status === "Published"
        : l.status === "Open" && l.open <= today()),
  );
  const isMarket = ["investor", "applicant"].includes(me.role);
  return (
    <div className="overview">
      <section className="hero">
        <Art />
        <div className="heroText">
          <small>
            <span className="liveDot" />
            {subtitle}
          </small>
          <h1>Welcome back, {me.name.split(" ")[0]}!</h1>
          <p>
            {
              {
                founder: "Track your progress and keep your team moving.",
                mentor: "See what your founders need next.",
                admin: "Check in on teams, people and platform activity.",
                investor:
                  "Explore promising teams and follow your commitments.",
                applicant: "Discover new roles and follow your applications.",
              }[me.role]
            }
          </p>
          <a className="primary" href={"#" + path}>
            {cta}
            <ArrowUpRight />
          </a>
        </div>
      </section>
      <div className="stats">
        {stats.map(([Icon, label, value, to], i) => (
          <a key={label} href={"#" + to}>
            <div className="spread">
              <span className={"icon tint" + i}>
                <Icon />
              </span>
              <ArrowUpRight />
            </div>
            <b>{value}</b>
            <p>{label}</p>
          </a>
        ))}
      </div>
      <div className="dashboard">
        <Panel
          title={
            isMarket
              ? "Opportunities"
              : me.role === "admin"
                ? "Incubator teams"
                : "Milestone progress"
          }
          extra={
            <Link
              path={
                isMarket
                  ? me.role === "investor"
                    ? "funding"
                    : "jobs"
                  : me.role === "admin"
                    ? "admin"
                    : "ideas"
              }
            />
          }
        >
          {isMarket ? (
            opp.length ? (
              opp.slice(0, 4).map((l) => (
                <a
                  key={l._id}
                  className="row"
                  href={
                    "#" + (l.kind === "job" ? "jobs" : "funding") + "/" + l._id
                  }
                >
                  <Avatar p={startups.find((t) => t._id === l.startup)} />
                  <div className="grow">
                    <b>{l.title}</b>
                    <p>
                      {l.type} · {date(l.close)}
                    </p>
                  </div>
                  <Badge>{l.status}</Badge>
                </a>
              ))
            ) : (
              <Empty>No opportunities yet.</Empty>
            )
          ) : me.role === "admin" ? (
            startups.length ? (
              startups.slice(0, 5).map((t) => (
                <a className="row" key={t._id} href={"#workspace/" + t._id}>
                  <Avatar p={t} />
                  <div className="grow">
                    <b>{t.name}</b>
                    <p>{t.category}</p>
                  </div>
                  <Badge>{t.status}</Badge>
                </a>
              ))
            ) : (
              <Empty />
            )
          ) : mine.length ? (
            <>
              <div className="spread">
                <p>
                  {completed} of {mine.length} completed
                </p>
                <b>{pct}%</b>
              </div>
              <progress value={pct} max="100" />
              {[...mine]
                .sort(
                  (a, b) =>
                    (a.status === "Complete") - (b.status === "Complete") ||
                    a.due.localeCompare(b.due),
                )
                .slice(0, 3)
                .map((x) => (
                  <a className="row" key={x._id} href={"#ideas/" + x.startup}>
                    {x.status === "Complete" ? (
                      <CheckCircle2 />
                    ) : (
                      <CircleDashed />
                    )}
                    <div className="grow">
                      <b>{x.title}</b>
                      <p>Due {date(x.due)}</p>
                    </div>
                    <Badge>{x.status}</Badge>
                  </a>
                ))}
            </>
          ) : (
            <Empty>
              {team ? (
                <Edit
                  kind="task"
                  title="Plan a milestone"
                  data={{ startup: team._id }}
                />
              ) : (
                "Milestones appear here when a team starts planning."
              )}
            </Empty>
          )}
        </Panel>
        <Panel title="Coming up" extra={<Link path="events">Calendar</Link>}>
          {upcoming.length ? (
            upcoming.slice(0, 3).map((e, i) => (
              <a href={"#" + e.path} key={i} className="row">
                <span className="day">
                  {new Date(e.start).toLocaleString("en-US", {
                    month: "short",
                  })}
                  <b>{new Date(e.start).getDate()}</b>
                </span>
                <div className="grow">
                  <b>{e.title}</b>
                  <p>
                    {time(e.start)} · {e.type || "Meeting"}
                  </p>
                </div>
                <ChevronRight />
              </a>
            ))
          ) : (
            <Empty>No events on the horizon.</Empty>
          )}
        </Panel>
        <Panel title="Recent updates">
          {[...d.alerts, ...activity]
            .sort((a, b) => b.created.localeCompare(a.created))
            .slice(0, 4)
            .map((x) => (
              <div className="row" key={x._id}>
                <Avatar p={person(d, x.actor)} size={32} />
                <div>
                  <b>{x.title}</b>
                  <p>{date(x.created)}</p>
                </div>
              </div>
            ))}
          {!activity.length && !d.alerts.length && <Empty />}
        </Panel>
        <Panel
          title={incoming.length ? "Collaboration requests" : "People to meet"}
          extra={<Link path="network" />}
        >
          {(incoming.length
            ? incoming.map((l) => person(d, l.from))
            : people.filter(
                (p) => p._id !== me._id && p.active && p.role !== "admin",
              )
          )
            .slice(0, 3)
            .map((p) => (
              <a href={"#network/" + p._id} className="row" key={p.name}>
                <Avatar p={p} />
                <div className="grow">
                  <b>{p.name}</b>
                  <p>{p.role}</p>
                </div>
                <ArrowUpRight />
              </a>
            ))}
        </Panel>
      </div>
    </div>
  );
}
