import React, { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  MessageSquare,
  Flag,
  Copy,
  Landmark,
  MapPin,
  Percent,
  ShieldAlert,
} from "lucide-react";
import {
  useApp,
  api,
  fmt,
  person,
  Avatar,
  Head,
  Panel,
  Link,
  Action,
  Edit,
  Empty,
  Browse,
  Tabs,
  Badge,
  Brand,
  date,
  time,
  go,
} from "./ui";

const cash = (cents) => fmt(cents / 100);
const pct = (points) => points / 100 + "%";
const nameOf = (d, id) =>
  d.startups.find((t) => t._id === id)?.name || "Startup";
const network = (d, id) =>
  d.links.find((l) => l.pairIds.includes(id) && l.status === "Accepted");

export function Equity({ t }) {
  const sold = t.allocated || 0;
  return (
    <div className="equity">
      <div className="spread">
        <b>Founder {pct(10000 - sold)}</b>
        <small>Investors {pct(sold)}</small>
      </div>
      <div
        role="meter"
        aria-label="Investor equity"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={sold / 100}
      >
        <span style={{ width: pct(sold) }} />
      </div>
    </div>
  );
}
export function DealPanel({ t }) {
  const d = useApp(),
    { me, offers, reports } = d,
    owner = t.owner === me._id,
    startup = t._id,
    fine = t.suspension;
  const pending = offers.find(
    (o) =>
      o.startup === startup && o.status === "Pending" && o.investor === me._id,
  );
  const reported = reports.find(
    (r) => r.startup === startup && r.reporter === me._id,
  );
  const chat = network(d, t.owner);
  return (
    <>
      {fine && (
        <Panel
          className="reviewNotice"
          title="Startup suspended"
          extra={<ShieldAlert />}
        >
          <p>Hiring, investment and workspace changes are paused.</p>
          {fine.reason && (
            <p>
              {fine.reason} · Fine {cash(fine.cents)} in demo funds
            </p>
          )}
          {owner && (
            <div className="actions">
              <Action
                kind="settle"
                data={{ startup, id: fine.report }}
                primary
                confirm={
                  "Deduct " +
                  cash(fine.cents) +
                  " from your demo wallet and restore this startup?"
                }
              >
                Pay fine & restore
              </Action>
              <Link path="wallet">Wallet · {cash(d.wallet.cents)}</Link>
            </div>
          )}
          {me.role === "admin" && (
            <Link path="admin/reports">Review reports</Link>
          )}
        </Panel>
      )}
      <Panel title="Equity split" extra={<Badge>Simulation</Badge>}>
        <Equity t={t} />
        <p>
          Accepted offers transfer demo funds to the founder. Round commitments
          are tracked separately.
        </p>
        <div className="actions">
          {me.role === "investor" &&
            !fine &&
            (pending ? (
              <Link path="wallet/offers">View pending offer</Link>
            ) : (t.allocated || 0) < 10000 ? (
              <Edit
                kind="offer"
                title="Make an offer"
                primary
                data={{ startup }}
              />
            ) : (
              <Badge>Fully allocated</Badge>
            ))}
          {!owner && me.role !== "admin" && (
            <>
              {chat ? (
                <Link path={"messages/" + chat._id}>Message founder</Link>
              ) : (
                <Link path={"network/" + t.owner}>Contact founder</Link>
              )}
              {reported?.status === "Open" ? (
                <Badge>Report pending</Badge>
              ) : (
                <Edit kind="report" title="Report startup" data={{ startup }}>
                  <Flag /> Report startup
                </Edit>
              )}
            </>
          )}
          {owner && <Link path="wallet">Wallet · {cash(d.wallet.cents)}</Link>}
        </div>
        {reported && <small>Your latest report · {reported.status}</small>}
      </Panel>
      {(owner || me.role === "investor") &&
        offers.some((o) => o.startup === startup) && (
          <Offers startup={startup} />
        )}
    </>
  );
}

function Offers({ startup }) {
  const d = useApp(),
    mine = d.me._id;
  const rows = d.offers
    .filter((o) => !startup || o.startup === startup)
    .sort(
      (a, b) => Number(b.status === "Pending") - Number(a.status === "Pending"),
    );
  return (
    <Panel
      title="Equity offers"
      extra={<Link path="workspace">Explore startups</Link>}
    >
      <p>
        Offers include a private note. Funds move only when the founder accepts.
        Each percentage is a share of the entire startup.
      </p>
      <Browse
        items={rows}
        className="stack"
        empty="No offers yet."
        search={(o) =>
          [
            nameOf(d, o.startup),
            o.status,
            o.body,
            person(d, o.investor).name,
          ].join(" ")
        }
      >
        {(o) => {
          const owner = mine === o.owner,
            other = owner ? o.investor : o.owner,
            partner = person(d, other),
            chat = network(d, other),
            data = { startup: o.startup, id: o._id };
          return (
            <article className="deal" key={o._id}>
              <div className="spread">
                <Link path={"workspace/" + o.startup}>
                  {nameOf(d, o.startup)}
                </Link>
                <Badge>{o.status}</Badge>
              </div>
              <h2>
                {cash(o.cents)} for {pct(o.points)} equity
              </h2>
              <small>
                {owner ? "From " : "To "}
                {partner.name} · {date(o.created)}
              </small>
              <p>{o.body}</p>
              <div className="actions">
                {o.status === "Pending" &&
                  (owner ? (
                    <>
                      <Action
                        primary
                        kind="decideOffer"
                        data={{ ...data, status: "Accepted" }}
                        confirm={
                          "Transfer " +
                          pct(o.points) +
                          " of the startup for " +
                          cash(o.cents) +
                          " in demo funds? This cannot be reversed."
                        }
                      >
                        Accept offer
                      </Action>
                      <Action
                        kind="decideOffer"
                        data={{ ...data, status: "Declined" }}
                        confirm="Decline this offer?"
                      >
                        Decline
                      </Action>
                    </>
                  ) : (
                    <Action
                      kind="decideOffer"
                      data={{ ...data, status: "Withdrawn" }}
                      confirm="Withdraw this offer?"
                    >
                      Withdraw
                    </Action>
                  ))}
                {chat ? (
                  <Link path={"messages/" + chat._id}>Open chat</Link>
                ) : (
                  owner &&
                  ["Accepted", "Pending"].includes(o.status) &&
                  !d.startups.find((t) => t._id === o.startup)?.suspension && (
                    <Action
                      kind="discuss"
                      data={data}
                      confirm="Connect with this investor and start a private conversation?"
                    >
                      <MessageSquare /> Discuss offer
                    </Action>
                  )
                )}
              </div>
            </article>
          );
        }}
      </Browse>
    </Panel>
  );
}
function Holdings() {
  const d = useApp(),
    owner = d.me.role === "founder";
  const groups = new Map();
  for (const o of d.offers.filter((o) => o.status === "Accepted")) {
    const id = owner ? o.investor : o.startup;
    const entry = groups.get(id) || {
      id,
      points: 0,
      cents: 0,
      investor: o.investor,
      startup: o.startup,
    };
    entry.points += o.points;
    entry.cents += o.cents;
    groups.set(id, entry);
  }
  return (
    <Panel title={owner ? "Equity holders" : "My portfolio"}>
      <p>
        Shares from accepted direct offers, grouped by{" "}
        {owner ? "investor" : "startup"}. All amounts are simulated.
      </p>
      {groups.size === 0 && <Empty>No accepted equity offers yet.</Empty>}
      {[...groups.values()].map((g) => {
        const p = person(d, g.investor),
          t = d.startups.find((t) => t._id === g.startup);
        return (
          <div key={g.id} className="row">
            <Avatar p={owner ? p : t} />
            <div className="grow">
              <Link
                path={
                  owner
                    ? p.investor
                      ? "investors/" + p.username
                      : "network/" + g.investor
                    : "workspace/" + g.startup
                }
              >
                {owner ? p.name : t.name}
              </Link>
              <p>{cash(g.cents)} invested</p>
            </div>
            <b>{pct(g.points)} equity</b>
          </div>
        );
      })}
    </Panel>
  );
}
export function WalletPage() {
  const d = useApp(),
    { wallet, me } = d;
  const [tab, set] = useState(
    d.id === "offers" ? "Equity offers" : "Transactions",
  );
  const choices = [
    "Transactions",
    ...(["founder", "investor"].includes(me.role)
      ? [
          "Equity offers",
          me.role === "founder" ? "Equity holders" : "My portfolio",
        ]
      : []),
  ];
  const total = (incoming) =>
    wallet.entries.reduce(
      (n, e) => n + (e[incoming ? "to" : "from"] === me._id ? e.cents : 0),
      0,
    );
  return (
    <>
      <Head
        title="Wallet"
        desc="Practice with simulated USD. These balances have no cash value."
      >
        {me.role === "founder" && <Link path="mine">Manage payroll</Link>}
      </Head>
      <section className="balance">
        <div>
          <small>
            <Wallet /> Available balance
          </small>
          <h1>{cash(wallet.cents)}</h1>
          <small>Starting balance · {cash(wallet.opening)}</small>
        </div>
        <div>
          <small>
            <ArrowDownLeft /> Received
          </small>
          <h2>{cash(total(true))}</h2>
        </div>
        <div>
          <small>
            <ArrowUpRight /> Spent
          </small>
          <h2>{cash(total(false))}</h2>
        </div>
      </section>
      {choices.length > 1 && <Tabs options={choices} value={tab} set={set} />}
      {["Equity holders", "My portfolio"].includes(tab) ? (
        <Holdings />
      ) : tab === "Equity offers" ? (
        <Offers />
      ) : (
        <Panel title="Transaction history">
          {wallet.entries.map((e) => {
            const incoming = e.to === me._id,
              peer = incoming ? e.from : e.to;
            return (
              <div className="row" key={e._id}>
                <span className={"icon " + (incoming ? "tint0" : "tint2")}>
                  {incoming ? <ArrowDownLeft /> : <ArrowUpRight />}
                </span>
                <div className="grow">
                  <b>
                    {e.kind}
                    {e.period
                      ? " · " + e.period
                      : e.points
                        ? " · " + pct(e.points)
                        : ""}
                  </b>
                  <p>
                    {nameOf(d, e.startup)}
                    {peer ? " · " + person(d, peer).name : ""} ·{" "}
                    {date(e.created)} {time(e.created)}
                  </p>
                </div>
                <b className={incoming ? "credit" : ""}>
                  {incoming ? "+" : "−"}
                  {cash(e.cents)}
                </b>
              </div>
            );
          })}
          <div className="row">
            <span className="icon tint1">
              <Landmark />
            </span>
            <b className="grow">Opening demo credit</b>
            <b className="credit">+{cash(wallet.opening)}</b>
          </div>
        </Panel>
      )}
    </>
  );
}

export function Reports() {
  const d = useApp();
  const [view, set] = useState("Open");
  return (
    <>
      <Tabs
        options={["Open", "Suspended", "History", "All reports"]}
        value={view}
        set={set}
      />
      <Browse
        items={d.reports.filter(
          (r) =>
            view === "All reports" ||
            (view === "History"
              ? !["Open", "Suspended"].includes(r.status)
              : r.status === view),
        )}
        empty="No reports in this view."
      >
        {(r) => {
          const t = d.startups.find((x) => x._id === r.startup),
            data = { startup: r.startup, id: r._id };
          return (
            <Panel
              key={r._id}
              title={r.category}
              extra={<Badge>{r.status}</Badge>}
            >
              <Link path={"workspace/" + t._id}>{t.name}</Link>
              <small>
                Reported by {person(d, r.reporter).name} · {date(r.created)}
              </small>
              <p>{r.body}</p>
              {r.reason && (
                <div className="inset">
                  <b>
                    {person(d, r.reviewer).name} · {date(r.reviewed)}
                  </b>
                  <p>{r.reason}</p>
                  {r.cents > 0 && <p>Fine · {cash(r.cents)}</p>}
                </div>
              )}
              {r.status === "Open" && (
                <Edit
                  title="Review report"
                  kind="moderate"
                  data={data}
                  primary
                />
              )}
              {r.status === "Suspended" && (
                <Action
                  kind="waive"
                  data={data}
                  confirm="Waive the fine and restore this startup?"
                >
                  Waive fine & restore
                </Action>
              )}
            </Panel>
          );
        }}
      </Browse>
    </>
  );
}

const range = (i) =>
  [
    i.min !== "" && i.min != null ? "From " + fmt(i.min) : "",
    i.max !== "" && i.max != null ? "Up to " + fmt(i.max) : "",
  ]
    .filter(Boolean)
    .join(" · ") || "Open to discussion";
function InvestorBio({ p, children }) {
  const i = p.investor;
  return (
    <Panel className="investorBio">
      <div className="spread">
        <div className="line">
          <Avatar p={p} size={60} />
          <div className="grow">
            <h2>{p.name}</h2>
            <p>
              {i.org} · {i.type}
            </p>
          </div>
        </div>
        <Badge>{i.paused ? "Enquiries paused" : "Open to pitches"}</Badge>
      </div>
      <h3>{i.focus}</h3>
      <div className="terms">
        <div>
          <small>Investment size</small>
          <b>{range(i)}</b>
        </div>
        <div>
          <small>Stages</small>
          <b>{i.stages}</b>
        </div>
        <div>
          <small>Industries</small>
          <b>{i.industries}</b>
        </div>
      </div>
      {p.bio && <p>{p.bio}</p>}
      <div className="actions">
        {p.location && (
          <small className="line">
            <MapPin />
            {p.location}
          </small>
        )}
        {i.linkedin && (
          <a href={i.linkedin} target="_blank" rel="noreferrer">
            LinkedIn ↗
          </a>
        )}
        {p.url && (
          <a href={p.url} target="_blank" rel="noreferrer">
            Website ↗
          </a>
        )}
      </div>
      {children}
    </Panel>
  );
}
export function PublicInvestor({ username }) {
  const [p, set] = useState();
  useEffect(() => {
    let active = true;
    api("public/investors/" + encodeURIComponent(username))
      .then((x) => {
        if (active) set(x);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [username]);
  return (
    <main className="publicBio">
      <div className="spread">
        <a href="/">StartupSphere</a>
        <Link path="login">Sign in</Link>
      </div>
      {p ? (
        <InvestorBio p={p}>
          <a className="primary" href="#register">
            Join StartupSphere
          </a>
        </InvestorBio>
      ) : (
        <Empty>
          {p === null
            ? "This investor profile is unavailable."
            : "Opening investor profile…"}
        </Empty>
      )}
    </main>
  );
}
export function Investors() {
  const d = useApp(),
    { me, id, people } = d;
  const [copied, set] = useState(false);
  const mine = me.role === "investor";
  const list = people.filter(
    (p) => p.active && p.role === "investor" && p.investor,
  );
  const p = id && list.find((p) => p.username === id);
  if (id && !p)
    return (
      <Panel title="Profile unavailable">
        <Link path="investors">Back to investors</Link>
      </Panel>
    );
  if (p) {
    const path = location.origin + "/#investors/" + p.username,
      chat = network(d, p._id);
    return (
      <>
        <Link path="investors">All investors</Link>
        <InvestorBio p={p}>
          {me._id === p._id ? (
            <>
              <Edit
                kind="investor"
                init={me.investor}
                title="Edit investor profile"
                primary
              />
              {p.investor.publish ? (
                <>
                  <label>
                    Public profile link
                    <input
                      value={path}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(path);
                        set(true);
                      } catch {
                        d.notify("Select the link to copy it.");
                      }
                    }}
                  >
                    <Copy />
                    {copied ? "Copied" : "Copy public link"}
                  </button>
                </>
              ) : (
                <small>
                  Members only. Enable publishing in Edit investor profile to
                  share a public link.
                </small>
              )}
            </>
          ) : chat ? (
            <Link path={"messages/" + chat._id}>Message investor</Link>
          ) : (
            !p.investor.paused && (
              <Link path={"network/" + p._id}>Contact investor</Link>
            )
          )}
        </InvestorBio>
      </>
    );
  }
  return (
    <>
      <Head
        title="Investors"
        desc="Find active investors by industry, stage and investment size."
      >
        {mine &&
          (me.investor ? (
            <Link path={"investors/" + me.username}>My investor profile</Link>
          ) : (
            <Edit kind="investor" title="Create investor profile" primary />
          ))}
      </Head>
      <Browse
        items={list.filter((p) => !p.investor.paused)}
        empty="No investors are accepting pitches yet."
        placeholder="Search names, firms, stages or sectors"
        search={(p) =>
          [p.name, p.location, ...Object.values(p.investor)].join(" ")
        }
      >
        {(p) => (
          <a
            key={p._id}
            className="panel investorCard"
            href={"#investors/" + p.username}
          >
            <div className="line">
              <Avatar p={p} size={52} />
              <div className="grow">
                <h2>{p.name}</h2>
                <p>
                  {p.investor.org} · {p.investor.type}
                </p>
              </div>
              <ArrowUpRight />
            </div>
            <p>{p.investor.focus}</p>
            <div className="actions">
              <Badge>{p.investor.industries}</Badge>
              <Badge>{p.investor.stages}</Badge>
            </div>
            <b>{range(p.investor)}</b>
          </a>
        )}
      </Browse>
    </>
  );
}
