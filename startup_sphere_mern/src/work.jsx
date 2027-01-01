import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  MapPin,
  FileText,
  Download,
  MessageSquare,
  Settings,
  Users,
  CalendarDays,
  ChevronRight,
  Plus,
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
import { Equity, DealPanel, Reports } from "./exchange";
import { scores } from "../forms";
export function Profile() {
  const { me } = useApp();
  return (
    <>
      <Head
        title="My profile"
        desc="Your public identity and personal settings."
      >
        <Edit kind="password" title="Change password">
          Change password
        </Edit>
      </Head>
      <div className="cards">
        <Panel>
          <div className="line">
            <Avatar p={me} size={70} />
            <div>
              <h2>{me.name}</h2>
              <p>
                @{me.username} · {me.role}
              </p>
            </div>
          </div>
          <p>{me.bio || "Add a bio to introduce yourself."}</p>
          <p>
            {me.tags} {me.location}
          </p>
          <p>{me.url}</p>
          <hr />
          <small>Private contact details</small>
          <p>
            {me.email} {me.phone}
          </p>
          <Edit kind="profile" init={me} title="Edit profile" primary>
            Edit profile
          </Edit>
        </Panel>
        {me.role === "investor" && (
          <Panel title="Investor profile">
            <h3>{me.investor?.org || "Publish your investment focus"}</h3>
            <p>{me.investor?.focus}</p>
            <p>{me.investor?.stages}</p>
            {me.investor && (
              <Link path={"investors/" + me.username}>
                View investor profile
              </Link>
            )}
            <Edit
              kind="investor"
              init={me.investor}
              title="Investor profile"
              primary
            >
              {me.investor ? "Edit investor profile" : "Publish profile"}
            </Edit>
          </Panel>
        )}
      </div>
    </>
  );
}
export function Admin() {
  const { people, activity, startups, collaborations, id } = useApp();
  const [tab, set] = useState(id === "reports" ? "Reports" : "Startups");
  return (
    <>
      <Head
        title="Administration"
        desc="Assign mentors, manage accounts and review changes."
      />
      {
        <Tabs
          options={[
            "Startups",
            "Reports",
            "Accounts",
            "Collaborations",
            "Activity",
          ]}
          value={tab}
          set={set}
        />
      }
      {tab === "Reports" ? (
        <Reports />
      ) : tab === "Startups" ? (
        <Browse items={startups}>
          {(t) => (
            <Panel
              key={t._id}
              title={t.name}
              extra={<Badge>{t.suspension ? "Suspended" : t.status}</Badge>}
            >
              <p>
                {t.mentor
                  ? people.find((x) => x._id === t.mentor)?.name
                  : "No mentor assigned"}
              </p>
              <Edit
                kind="assign"
                title="Manage incubation"
                init={t}
                data={{ startup: t._id }}
              >
                Manage incubation
              </Edit>{" "}
              <Link path={"workspace/" + t._id}>View</Link>
            </Panel>
          )}
        </Browse>
      ) : tab === "Collaborations" ? (
        <Panel title="Connection status">
          <Browse items={collaborations} className="stack">
            {(l) => (
              <div className="row" key={l._id}>
                <b className="grow">
                  {person({ people }, l.from).name} →{" "}
                  {person({ people }, l.to).name}
                </b>
                <small>{l.kind}</small>
                <Badge>{l.status}</Badge>
              </div>
            )}
          </Browse>
        </Panel>
      ) : tab === "Accounts" ? (
        <Panel>
          <Browse items={people} className="stack">
            {(p) => (
              <div className="row" key={p._id}>
                <Avatar p={p} />
                <div className="grow">
                  <b>
                    {p.name} · {p.role}
                  </b>
                  <p>{p.email}</p>
                </div>
                {p.role !== "admin" && (
                  <Action
                    kind="toggle"
                    data={{ user: p._id }}
                    confirm="Change this user’s access and sign them out?"
                  >
                    {p.active ? "Suspend" : "Restore"}
                  </Action>
                )}
              </div>
            )}
          </Browse>
        </Panel>
      ) : (
        <Panel>
          <Browse items={activity} className="stack">
            {(a) => (
              <div className="row" key={a._id}>
                <b className="grow">{a.title}</b>
                {date(a.created)}
              </div>
            )}
          </Browse>
        </Panel>
      )}
    </>
  );
}
export function Workspace() {
  const d = useApp(),
    { me, startups, teams, invites } = d;
  const own = startups.find((x) => x.owner === me._id);
  const mine = d.page === "mine",
    id = mine ? own?._id : d.id;
  const t = startups.find((x) => x._id === id);
  if (mine && !own)
    return (
      <>
        <Head
          title="My startup"
          desc="Create your startup to invite teammates, manage payroll and review offers."
        />
        <Panel title="Start with your company profile">
          <p>
            Your name, sector and pitch will appear in the startup directory.
          </p>
          <Edit kind="startup" title="Register startup" primary />
        </Panel>
      </>
    );
  if (!t)
    return (
      <>
        <Head
          title="Startups"
          desc="Open your workspace or explore the community."
        >
          {me.role === "founder" && !own && (
            <Edit title="Register startup" primary kind="startup" />
          )}
        </Head>
        {invites
          .filter((x) => x.email === me.email)
          .map((x) => (
            <Panel
              key={x._id}
              title={
                "Invitation · " +
                startups.find((t) => t._id === x.startup)?.name
              }
            >
              <p>
                {x.position} · Expires {date(x.expires)}
              </p>
              <div className="actions">
                {["acceptInvite", "declineInvite"].map((k, i) =>
                  !i &&
                  (x.expires <= new Date().toISOString() ||
                    startups.find((t) => t._id === x.startup)?.suspension) ? (
                    <Badge key={k}>Invitation unavailable</Badge>
                  ) : !i && x.needsCode ? (
                    <Edit
                      key={k}
                      kind={k}
                      data={{ id: x._id, startup: x.startup }}
                      title="Join team"
                    >
                      Enter invitation code
                    </Edit>
                  ) : (
                    <Action
                      kind={k}
                      key={k}
                      data={{ id: x._id, startup: x.startup }}
                    >
                      {i ? "Decline" : "Join team"}
                    </Action>
                  ),
                )}
              </div>
            </Panel>
          ))}
        <Browse
          items={[...startups].sort(
            (a, b) =>
              Number(teams.includes(b._id)) - Number(teams.includes(a._id)),
          )}
          empty="No startups registered yet."
        >
          {(x) => (
            <a className="panel" key={x._id} href={"#workspace/" + x._id}>
              <div className="spread">
                <Avatar p={x} size={52} />
                <Badge>
                  {x.suspension
                    ? "Suspended"
                    : teams.includes(x._id)
                      ? "Workspace"
                      : x.stage}
                </Badge>
              </div>
              <h2>{x.name}</h2>
              <p>{x.tagline}</p>
              <Equity t={x} />
              <div className="spread">
                <small>{x.category}</small>
                <ArrowRight />
              </div>
            </a>
          )}
        </Browse>
      </>
    );
  const owner = me._id === t.owner,
    inside = teams.includes(id),
    data = { startup: id };
  return (
    <>
      <Link path="workspace">All startups</Link>
      <Head title={t.name} desc={t.tagline}>
        {owner && !t.suspension && (
          <Edit kind="startup" init={t} title="Edit startup" data={{ id }}>
            Edit startup
          </Edit>
        )}
        {d.rooms.some((r) => r.id === id) && (
          <a className="primary" href={"#messages/" + id}>
            <MessageSquare />
            Team chat
          </a>
        )}
      </Head>
      <Panel>
        <div className="line">
          <Avatar p={t} size={58} />
          <div>
            <h2>
              {t.category} · {t.stage}
            </h2>
            <p>
              Founded by {person(d, t.owner).name} · {t.status}
            </p>
          </div>
        </div>
        <p>{t.body}</p>
        <div className="actions">
          {t.url && (
            <a href={t.url} target="_blank" rel="noreferrer">
              Website ↗
            </a>
          )}
          {inside && <Link path={"ideas/" + id}>Ideas & milestones</Link>}
          {t.mentor && inside && (
            <Link path={"network/" + t.mentor}>
              Mentor · {person(d, t.mentor).name}
            </Link>
          )}
          {owner ? (
            <Link path="profile">My profile</Link>
          ) : (
            <Link path={"network/" + t.owner}>Founder profile</Link>
          )}
        </div>
      </Panel>
      {d.wallet && <DealPanel t={t} />}
      {inside && (
        <Panel
          title="Team"
          extra={
            owner &&
            !t.suspension && <Edit kind="invite" title="Invite" data={data} />
          }
        >
          <p>
            Invitees can join from Startups using the matching account email
            within seven days.
          </p>
          {[{ user: t.owner, position: "Founder" }, ...t.members].map((m) => (
            <div className="row" key={m.user}>
              <Avatar p={person(d, m.user)} />
              <div className="grow">
                <b>{person(d, m.user).name}</b>
                <p>{m.position}</p>
              </div>
              {owner && m.user !== me._id && (
                <div className="actions">
                  {!t.suspension && (
                    <Edit
                      kind="salary"
                      init={{ period: today().slice(0, 7) }}
                      data={{ ...data, user: m.user }}
                      title={"Pay salary · " + person(d, m.user).name}
                      primary
                    >
                      Pay salary
                    </Edit>
                  )}
                  {!t.suspension && (
                    <Edit
                      kind="position"
                      init={m}
                      title="Edit position"
                      data={{ ...data, user: m.user }}
                    >
                      Edit
                    </Edit>
                  )}
                  <Action
                    kind="remove"
                    confirm="Remove this team member?"
                    data={{ ...data, user: m.user }}
                  >
                    Remove
                  </Action>
                </div>
              )}
            </div>
          ))}
          {owner &&
            invites
              .filter((x) => x.startup === id)
              .map((x) => (
                <div className="row" key={x._id}>
                  <div className="grow">
                    {x.email}
                    <p>Expires {date(x.expires)}</p>
                    {x.code && (
                      <label>
                        Share this code privately
                        <input
                          value={x.code}
                          readOnly
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                    )}
                  </div>
                  <Action kind="revoke" data={{ ...data, id: x._id }}>
                    Revoke
                  </Action>
                </div>
              ))}
        </Panel>
      )}
      <Documents t={t} />
      <Panel title="Open roles">
        {d.listings
          .filter(
            (x) =>
              !x.paused &&
              x.startup === id &&
              x.status === "Published" &&
              x.close >= today(),
          )
          .map((x) => (
            <a className="row" href={"#jobs/" + x._id} key={x._id}>
              {x.title}
              <ArrowRight />
            </a>
          ))}
        <Link path="jobs">Browse jobs</Link>
      </Panel>
    </>
  );
}
export function Documents({ t }) {
  const { files, me, teams } = useApp();
  const owner = me._id === t.owner && !t.suspension,
    list = files.filter((x) => x.startup === t._id);
  if (!teams.includes(t._id) && !list.length) return null;
  return (
    <Panel
      title={teams.includes(t._id) ? "Documents" : "Shared pitch decks"}
      extra={
        owner && (
          <Edit title="Upload" kind="document" data={{ startup: t._id }} />
        )
      }
    >
      {list.length ? (
        list.map((x) => (
          <div className="row" key={x._id}>
            <FileText />
            <div className="grow">
              <b>{x.title}</b>
              <p>
                {x.category}
                {x.share ? " · Investor sharing enabled" : ""} {x.body}
              </p>
            </div>
            <div className="actions">
              <a
                className="button"
                href={"/api/download/" + x.file}
                aria-label={"Download " + x.title}
              >
                <Download />
              </a>
              {owner && (
                <>
                  <Edit
                    title="Edit document"
                    kind="document"
                    init={x}
                    data={{ id: x._id, startup: t._id }}
                  >
                    Edit
                  </Edit>
                  <Action
                    kind="deleteFile"
                    data={{ id: x._id, startup: t._id }}
                    confirm="Delete this document?"
                  >
                    Delete
                  </Action>
                </>
              )}
            </div>
          </div>
        ))
      ) : (
        <Empty>No documents yet.</Empty>
      )}
    </Panel>
  );
}
export function Ideas() {
  const d = useApp(),
    { me, startups, id, teams } = d;
  const t =
    startups.find((x) => x._id === id && teams.includes(id)) ||
    startups.find((x) => teams.includes(x._id));
  const [tab, set] = useState("Ideas");
  if (!t)
    return (
      <Panel title="Ideas & progress">
        <p>Register a startup or join a team to begin.</p>
        <Link path="workspace">View startups</Link>
      </Panel>
    );
  const data = { startup: t._id },
    owner = me._id === t.owner && !t.suspension,
    reviewer = !t.suspension && (t.mentor === me._id || me.role === "admin"),
    filter = (x) => x.startup === t._id;
  const reviews = d.reviews.filter(filter);
  return (
    <>
      <Head
        title="Ideas & progress"
        desc="Move proposals from draft through review."
      >
        <select
          aria-label="Workspace"
          value={t._id}
          onChange={(e) => go("ideas/" + e.target.value)}
        >
          {startups
            .filter((x) => teams.includes(x._id))
            .map((x) => (
              <option key={x._id} value={x._id}>
                {x.name}
              </option>
            ))}
        </select>
      </Head>
      {t.suspension && (
        <p>
          Changes are paused while this startup is suspended.{" "}
          <Link path={"workspace/" + t._id}>View startup</Link>
        </p>
      )}
      <div className="spread">
        <Tabs
          options={["Ideas", "Milestones", "Evaluations"]}
          value={tab}
          set={set}
        />
        {tab === "Ideas" && owner && (
          <Edit kind="idea" title="New idea" data={data} primary />
        )}
        {tab === "Milestones" && (owner || reviewer) && (
          <Edit kind="task" title="New milestone" data={data} primary />
        )}
        {tab === "Evaluations" &&
          reviewer &&
          !reviews.some((x) => x.user === me._id) && (
            <Edit kind="review" title="Evaluate" data={data} primary />
          )}
      </div>
      {tab === "Ideas" ? (
        <Browse items={d.ideas.filter(filter)}>
          {(x) => {
            const target = { ...data, id: x._id };
            return (
              <Panel
                key={x._id}
                title={x.title}
                extra={<Badge>{x.status}</Badge>}
              >
                <p>{x.body}</p>
                <details>
                  <summary>Proposal & feedback ({x.feedback.length})</summary>
                  <p>Problem · {x.problem}</p>
                  <p>Solution · {x.solution}</p>
                  <p>
                    Audience · {x.audience} · {x.industry}
                  </p>
                  {x.feedback.map((m, i) => (
                    <p key={i}>
                      <b>{person(d, m.user).name}</b> {m.body}
                    </p>
                  ))}
                </details>
                {x.reason && <p>Decision · {x.reason}</p>}
                <div className="actions">
                  {owner && x.status === "Draft" && (
                    <>
                      <Edit
                        kind="idea"
                        title="Edit draft"
                        data={target}
                        init={x}
                      >
                        Edit
                      </Edit>
                      <Action kind="submit" data={target} primary>
                        Submit for review
                      </Action>
                    </>
                  )}
                  {reviewer && x.status !== "Draft" && (
                    <>
                      <Edit kind="feedback" title="Feedback" data={target} />
                      {x.status === "Submitted" && (
                        <Action kind="begin" data={target}>
                          Start review
                        </Action>
                      )}
                      {x.status === "Under review" && (
                        <Edit kind="decision" title="Decision" data={target} />
                      )}
                    </>
                  )}
                </div>
              </Panel>
            );
          }}
        </Browse>
      ) : tab === "Milestones" ? (
        <Browse items={d.tasks.filter(filter)}>
          {(x) => (
            <Panel
              key={x._id}
              title={x.title}
              extra={<Badge>{x.status}</Badge>}
            >
              <p>{x.body}</p>
              <small>Due {date(x.due)}</small>
              {(owner || reviewer) && (
                <div className="actions">
                  <Edit
                    kind="task"
                    title="Update milestone"
                    init={x}
                    data={{ ...data, id: x._id }}
                  >
                    Update
                  </Edit>
                  <Action
                    kind="deleteTask"
                    data={{ ...data, id: x._id }}
                    confirm="Delete milestone?"
                  >
                    Delete
                  </Action>
                </div>
              )}
            </Panel>
          )}
        </Browse>
      ) : (
        <Browse items={reviews}>
          {(x) => (
            <Panel
              key={x._id}
              title={person(d, x.user).name}
              extra={
                <Badge>
                  {(scores.reduce((n, _, i) => n + x["s" + i], 0) / 5).toFixed(
                    1,
                  )}{" "}
                  / 10
                </Badge>
              }
            >
              {scores.map((l, i) => (
                <div key={l} className="spread">
                  {l}
                  <b>{x["s" + i]}</b>
                </div>
              ))}
              <p>{x.body}</p>
              {reviewer && x.user === me._id && (
                <Edit
                  title="Edit evaluation"
                  kind="review"
                  data={{ ...data, id: x._id }}
                  init={x}
                >
                  Edit
                </Edit>
              )}
            </Panel>
          )}
        </Browse>
      )}
    </>
  );
}
export function Events() {
  const d = useApp(),
    { me, events, id } = d;
  const [tab, set] = useState("Upcoming");
  const now = new Date().toISOString();
  return (
    <>
      <Head title="Events" desc="Times are shown in your local time zone.">
        {["admin", "mentor"].includes(me.role) && (
          <Edit title="Create event" kind="event" primary />
        )}
      </Head>
      <Tabs
        options={["Upcoming", "Registered", "Hosting", "Past", "All"]}
        value={tab}
        set={set}
      />
      <Browse
        items={events
          .filter(
            (e) =>
              id === e._id ||
              {
                Upcoming: e.end > now && !e.cancelled,
                Registered: e.joined,
                Hosting: e.owner === me._id,
                Past: e.end <= now,
                All: true,
              }[tab],
          )
          .sort((a, b) =>
            a._id === id
              ? -1
              : b._id === id
                ? 1
                : a.start.localeCompare(b.start),
          )}
      >
        {(e) => {
          const host = e.owner === me._id || me.role === "admin",
            data = { id: e._id },
            available = e.start > now && !e.cancelled;
          return (
            <Panel key={e._id}>
              <div className="spread">
                <small>{e.type}</small>
                <Badge>
                  {e.cancelled
                    ? "Cancelled"
                    : e.end <= now
                      ? "Finished"
                      : e.joined
                        ? "Registered"
                        : e.count >= e.capacity
                          ? "Full"
                          : e.start <= now
                            ? "In progress"
                            : "Upcoming"}
                </Badge>
              </div>
              <h2>{e.title}</h2>
              <p>{e.body}</p>
              <div className="line">
                <Clock />
                {date(e.start)} · {time(e.start)} – {time(e.end)}
              </div>
              <div className="line">
                <MapPin />
                {e.venue || "Online"}
                {e.url && !e.cancelled && (
                  <a href={e.url} target="_blank" rel="noreferrer">
                    Open link ↗
                  </a>
                )}
              </div>
              <p>
                {e.count} of {e.capacity} registered · {person(d, e.owner).name}
              </p>
              <div className="actions">
                {available && (e.joined || e.count < e.capacity) && (
                  <Action
                    kind={e.joined ? "leave" : "join"}
                    data={data}
                    primary
                  >
                    {e.joined ? "Unregister" : "Register"}
                  </Action>
                )}
                {host && available && (
                  <>
                    <Edit title="Edit event" init={e} data={data} kind="event">
                      Edit
                    </Edit>
                    <Action
                      kind="cancelEvent"
                      data={data}
                      confirm="Cancel this event?"
                    >
                      Cancel
                    </Action>
                  </>
                )}
              </div>
              {host && (
                <details>
                  <summary>Participants ({e.count})</summary>
                  {e.attendees.map((p) => (
                    <div className="row" key={p}>
                      {person(d, p).name}
                      {e.attended.includes(p) ? (
                        <Badge>Attended</Badge>
                      ) : (
                        !e.cancelled &&
                        e.start <= now && (
                          <Action kind="attend" data={{ ...data, user: p }}>
                            Mark attended
                          </Action>
                        )
                      )}
                    </div>
                  ))}
                </details>
              )}
            </Panel>
          );
        }}
      </Browse>
    </>
  );
}
