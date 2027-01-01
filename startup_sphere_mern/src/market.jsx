import React, { useState } from "react";
import {
  Briefcase,
  MapPin,
  ArrowRight,
  CalendarDays,
  Download,
  Clock,
} from "lucide-react";
import {
  useApp,
  Avatar,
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
  Head,
  Tabs,
  Action,
  Browse,
  go,
} from "./ui";
import { Documents } from "./work";
export function Market() {
  const d = useApp(),
    { me, page, id, listings, apps, startups } = d;
  const jobs = page === "jobs",
    kind = jobs ? "job" : "round";
  const own = startups.find((t) => t.owner === me._id);
  const [tab, set] = useState("Explore");
  const rows = listings.filter((x) => x.kind === kind);
  const list = rows.find((x) => x._id === id);
  const applications = apps.filter((a) => a.kind === kind);
  const active = (x) =>
    !x.paused &&
    (jobs
      ? x.status === "Published"
      : x.status === "Open" && x.open <= today()) &&
    x.close >= today();
  const choices = rows.filter((x) =>
    tab === "Manage" ? x.owner === me._id : active(x),
  );
  const handleTab = (t) => {
    if (id) go(page);
    set(t);
  };
  if (list) {
    const t = startups.find((x) => x._id === list.startup),
      owner = list.owner === me._id,
      existing = applications.filter((a) => a.listing === id);
    const canApply =
      me.role === (jobs ? "applicant" : "investor") &&
      !existing.length &&
      active(list);
    return (
      <>
        <Link path={page}>Back to {jobs ? "jobs" : "rounds"}</Link>
        <Head title={list.title} desc={t.name + " · " + list.type}>
          {owner && !list.paused && (
            <Edit
              kind={kind}
              init={list}
              title={jobs ? "Edit job" : "Edit round"}
              data={{ id, startup: t._id }}
            >
              Edit
            </Edit>
          )}
          {canApply && (
            <Edit
              kind={jobs ? "apply" : "pledge"}
              title={jobs ? "Apply now" : "Submit proposal"}
              data={{ id }}
              primary
            />
          )}
        </Head>
        <Panel>
          <div className="spread">
            <Link path={"workspace/" + t._id}>{t.name}</Link>
            <Badge>
              {list.paused
                ? "Suspended"
                : active(list)
                  ? list.status
                  : list.close < today()
                    ? "Expired"
                    : list.status}
            </Badge>
          </div>
          <p>{list.body}</p>
          {jobs ? (
            <>
              <div className="line">
                <MapPin />
                {list.remote ? "Remote" : list.location} · {list.level}
              </div>
              <p>
                {list.min !== "" && fmt(list.min)}{" "}
                {list.max !== "" && "to " + fmt(list.max)}
              </p>
              <h3>Responsibilities</h3>
              <p>{list.responsibilities}</p>
              <h3>Requirements</h3>
              <p>{list.requirements}</p>
            </>
          ) : (
            <>
              <FundingBar l={list} />
              <p>
                Round proposals are expressions of interest. Only a direct
                equity offer transfers demo funds.
              </p>
              {me.role === "investor" && !list.paused && (
                <Link path={"workspace/" + t._id}>Offer funds for equity</Link>
              )}
              <p>
                Minimum {fmt(list.min)} · Opens {date(list.open)}
              </p>
              <p>
                {list.valuation !== "" && "Valuation " + fmt(list.valuation)}{" "}
                {list.equity !== "" && " · Equity " + list.equity + "%"}
              </p>
            </>
          )}
          <small>Deadline · {date(list.close)} UTC</small>
        </Panel>
        {!jobs && me.role === "investor" && <Documents t={t} />}
        {existing.length > 0 && (
          <>
            <h2>Applications</h2>
            <div className="cards">
              {existing.map((a) => (
                <Application key={a._id} a={a} l={list} />
              ))}
            </div>
          </>
        )}
      </>
    );
  }
  return (
    <>
      <Head
        title={jobs ? "Jobs" : "Funding"}
        desc={
          jobs
            ? "Explore roles, follow applications and manage interviews."
            : "Track investment interest and commitments in USD."
        }
      >
        {own && !own.suspension && (
          <Edit
            primary
            kind={kind}
            title={jobs ? "Post a job" : "Create round"}
            data={{ startup: own._id }}
            after={() => set("Manage")}
          />
        )}
      </Head>
      <Tabs
        value={tab}
        options={[
          "Explore",
          ...(own ? ["Manage"] : []),
          "Applications",
          jobs ? "Interviews" : "Meetings",
        ]}
        set={handleTab}
      />
      {tab === "Applications" ? (
        <Browse
          items={applications}
          search={(a) =>
            person(d, a.user).name +
            " " +
            a.status +
            " " +
            rows.find((x) => x._id === a.listing)?.title
          }
          empty="No applications yet."
        >
          {(a) => (
            <Application
              key={a._id}
              a={a}
              l={rows.find((x) => x._id === a.listing)}
            />
          )}
        </Browse>
      ) : ["Meetings", "Interviews"].includes(tab) ? (
        <Browse
          items={d.meetings
            .filter((m) => m.kind === kind)
            .sort((a, b) => a.start.localeCompare(b.start))}
        >
          {(m) => (
            <Panel
              key={m._id}
              title={rows.find((x) => x._id === m.listing)?.title}
            >
              <Meeting m={m} />
            </Panel>
          )}
        </Browse>
      ) : (
        <Browse
          items={choices}
          empty={
            jobs ? "No jobs in this view." : "No funding rounds in this view."
          }
          search={(x) =>
            [
              x.title,
              x.type,
              x.location,
              x.level,
              startups.find((t) => t._id === x.startup)?.name,
            ].join(" ")
          }
        >
          {(x) => {
            const t = startups.find((t) => t._id === x.startup);
            return (
              <a className="panel" key={x._id} href={"#" + page + "/" + x._id}>
                <div className="line">
                  <Avatar p={t} />
                  <div className="grow">
                    <b>{t.name}</b>
                    <p>{x.type}</p>
                  </div>
                  <Badge>{x.status}</Badge>
                </div>
                <h2>{x.title}</h2>
                <p className="clamp">{x.body}</p>
                {jobs ? (
                  <small>
                    {x.remote ? "Remote" : x.location} · {x.level}
                  </small>
                ) : (
                  <FundingBar l={x} />
                )}
                <div className="spread">
                  <small>Closes {date(x.close)}</small>
                  <ArrowRight />
                </div>
              </a>
            );
          }}
        </Browse>
      )}
    </>
  );
}
function FundingBar({ l }) {
  return (
    <div>
      <div className="spread">
        <b>{fmt(l.raised)} committed</b>
        <p>{fmt(l.target)} target</p>
      </div>
      <progress max={l.target} value={l.raised || 0} />
    </div>
  );
}
function Application({ a, l }) {
  const d = useApp(),
    { me, meetings } = d;
  const owner = me._id === a.owner,
    job = l.kind === "job",
    data = { id: a._id };
  const closed =
    ["Withdrawn", "Hired"].includes(a.status) ||
    (job && a.status === "Rejected");
  const steps = job
    ? ["Reviewing", "Shortlisted", "Interview", "Hired", "Rejected"]
    : ["Reviewing", "Accepted", "Rejected"];
  const p = person(d, a.user);
  return (
    <Panel title={l.title} extra={<Badge>{a.status}</Badge>}>
      <Link path={"network/" + a.user}>{p.name}</Link>
      <p>{a.body}</p>
      {job ? (
        <div className="actions">
          <a className="button" href={"/api/download/" + a.file}>
            <Download />
            Résumé
          </a>
          {a.url && (
            <a href={a.url} rel="noreferrer" target="_blank">
              Portfolio ↗
            </a>
          )}
        </div>
      ) : (
        <b>{fmt(a.amount)}</b>
      )}
      {me._id === a.user &&
        !closed &&
        !["Accepted", "Rejected"].includes(a.status) && (
          <Action
            kind="progress"
            data={{ ...data, status: "Withdrawn" }}
            confirm="Withdraw this application?"
          >
            Withdraw
          </Action>
        )}
      {owner && !closed && !l.paused && (
        <>
          <div className="actions">
            {steps
              .filter((x) => x !== a.status)
              .map((x) => (
                <Action
                  key={x}
                  kind="progress"
                  data={{ ...data, status: x }}
                  confirm={
                    ["Rejected", "Hired", "Accepted"].includes(x)
                      ? "Set application to " + x + "?"
                      : null
                  }
                >
                  {x}
                </Action>
              ))}
          </div>
          {a.status !== "Rejected" && (
            <Edit
              title={job ? "Schedule interview" : "Schedule meeting"}
              kind="meeting"
              data={{ application: a._id }}
            />
          )}
        </>
      )}
      {meetings
        .filter((m) => m.application === a._id)
        .map((m) => (
          <Meeting key={m._id} m={m} />
        ))}
    </Panel>
  );
}
function Meeting({ m }) {
  const d = useApp();
  const paused = d.listings.find((l) => l._id === m.listing)?.paused;
  return (
    <div className="inset">
      <div className="spread">
        <b>
          {date(m.start)} · {time(m.start)}
        </b>
        <Badge>{m.status}</Badge>
      </div>
      <p>
        {person(d, m.user).name} · {m.duration} min · {m.venue || "Online"}
      </p>
      <p>{m.body}</p>
      {m.status === "Scheduled" && (
        <div className="actions">
          {m.url && (
            <a href={m.url} target="_blank" rel="noreferrer">
              Join ↗
            </a>
          )}
          {m.owner === d.me._id && (
            <>
              {!paused && (
                <Edit
                  title="Reschedule"
                  kind="meeting"
                  init={m}
                  data={{ id: m._id }}
                >
                  Reschedule
                </Edit>
              )}
              {(paused ? ["Cancelled"] : ["Completed", "Cancelled"]).map(
                (status) => (
                  <Action
                    key={status}
                    kind="schedule"
                    data={{ id: m._id, status }}
                    confirm={"Mark as " + status + "?"}
                  >
                    {status === "Completed" ? "Complete" : "Cancel"}
                  </Action>
                ),
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
