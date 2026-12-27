import React, { useEffect, useState, useCallback, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Boxes,
  Lightbulb,
  Users,
  MessageSquare,
  CalendarDays,
  Wallet,
  Briefcase,
  Bell,
  Search,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  ArrowUpRight,
  Shield,
  ChevronDown,
  ArrowRight,
  Command,
  Activity,
  Compass,
  PanelLeft,
  CheckCheck,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./style.css";
import {
  api,
  Context,
  Avatar,
  Brand,
  Art,
  Form,
  Modal,
  Head,
  Empty,
  Panel,
  Edit,
  Action,
  go,
  date,
  person,
  Badge,
  useApp,
  Link,
  Browse,
  Tabs,
} from "./ui";
import { Workspace, Ideas, Events, Admin, Profile } from "./work";
import { Network, Messages } from "./social";
import { Market } from "./market";
import { Dashboard } from "./overview";
const items = [
  ["home", "Overview", LayoutDashboard, Dashboard],
  ["workspace", "Startups", Boxes, Workspace],
  ["ideas", "Ideas & progress", Lightbulb, Ideas],
  ["network", "Network", Users, Network],
  ["messages", "Messages", MessageSquare, Messages],
  ["events", "Events", CalendarDays, Events],
  ["funding", "Funding", Wallet, Market],
  ["jobs", "Jobs", Briefcase, Market],
  ["admin", "Administration", Shield, Admin],
  ["profile", "My profile", Settings, Profile],
  ["alerts", "Notifications", Bell, Alerts],
  ["search", "Search", Search, SearchPage],
];
function Alerts() {
  const { alerts } = useApp();
  return (
    <>
      <Head
        title="Notifications"
        desc="Updates from your teams and connections."
      >
        <Action kind="alerts" data={{}}>
          <CheckCheck />
          Mark all read
        </Action>
      </Head>
      <Panel>
        <Browse items={alerts} className="stack" empty="You’re all caught up.">
          {(x) => (
            <div className="row" key={x._id}>
              <Bell />
              <div className="grow">
                <b>{x.title}</b>
                <p>
                  {date(x.created)} {x.read ? "" : " · Unread"}
                </p>
              </div>
              <Action
                kind="alerts"
                data={{ id: x._id }}
                after={() => go(x.path)}
              >
                Open
                <ArrowRight />
              </Action>
            </div>
          )}
        </Browse>
      </Panel>
    </>
  );
}
function SearchPage() {
  const d = useApp(),
    q = d.query.toLowerCase().trim();
  const rows = [
    ...d.people.map((p) => [
      p.name,
      p.role + " " + (p.tags || ""),
      "network/" + p._id,
    ]),
    ...d.startups.map((t) => [t.name, t.category, "workspace/" + t._id]),
    ...d.ideas.map((i) => [i.title, "Idea", "ideas/" + i.startup]),
    ...d.events.map((e) => [e.title, e.type, "events/" + e._id]),
    ...d.listings.map((l) => [
      l.title,
      l.type,
      (l.kind === "job" ? "jobs/" : "funding/") + l._id,
    ]),
  ].filter(([title, info]) => (title + " " + info).toLowerCase().includes(q));
  return (
    <>
      <Head
        title="Search"
        desc="Find people, startups, events and opportunities."
      />
      <label className="find">
        <Search />
        <input
          autoFocus
          value={d.query}
          onChange={(e) => d.setQuery(e.target.value)}
          placeholder="Search StartupSphere"
        />
      </label>
      <Panel>
        {rows.length ? (
          rows.slice(0, 60).map(([title, info, path]) => (
            <a className="row" key={path + title} href={"#" + path}>
              <div className="grow">
                <b>{title}</b>
                <p>{info}</p>
              </div>
              <ArrowUpRight />
            </a>
          ))
        ) : (
          <Empty>No results for “{d.query}”.</Empty>
        )}
      </Panel>
    </>
  );
}
function Landing({ preview = false }) {
  const [role, set] = useState("Founder");
  const choices = {
    Founder: [
      Lightbulb,
      "Launch a startup",
      "Bring your team, milestones, documents and funding rounds into one workspace.",
    ],
    Mentor: [
      Compass,
      "Review ideas",
      "Give founders feedback, score proposals and follow their progress.",
    ],
    Investor: [
      Wallet,
      "Discover teams",
      "Explore open rounds, request meetings through a connection and track commitments.",
    ],
    Applicant: [
      Briefcase,
      "Join a team",
      "Find startup roles, share your work and keep track of interviews.",
    ],
  };
  const [Icon, title, description] = choices[role];
  return (
    <main className="landing">
      <header className="spread">
        <Brand />
        {preview ? (
          <p role="status">Preview · Sign-in opens when setup is complete.</p>
        ) : (
          <div className="actions">
            <a href="#login">Sign in</a>
            <a className="primary" href="#register">
              Get started <ArrowUpRight />
            </a>
          </div>
        )}
      </header>
      <section className="launch">
        <div>
          <small>
            <span className="liveDot" />
            Startup incubation platform
          </small>
          <h1>
            Take your idea
            <br />
            from <em>first pitch</em>
            <br />
            to first hire.
          </h1>
          <p>
            Meet mentors, find funding and build your team in one shared
            workspace.
          </p>
          {preview ? (
            <button
              className="primary"
              onClick={() => document.getElementById("roles").scrollIntoView()}
            >
              Explore roles <ArrowRight />
            </button>
          ) : (
            <a href="#register" className="primary">
              Create your workspace <ArrowRight />
            </a>
          )}
        </div>
        <Art />
      </section>
      <section className="rolePreview" id="roles">
        <div>
          <h2>How will you use StartupSphere?</h2>
          <Tabs options={Object.keys(choices)} value={role} set={set} />
        </div>
        <div className="line">
          <span className="icon tint0">
            <Icon />
          </span>
          <div>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
        </div>
      </section>
    </main>
  );
}
function Account({ path, id, refresh }) {
  const [done, setDone] = useState("");
  const kind = ["register", "reset", "recover"].includes(path) ? path : "login";
  const title = {
    login: "Welcome back",
    register: "Create an account",
    recover: "Recover your account",
    reset: "Choose a new password",
  }[kind];
  return (
    <main className="auth">
      <aside>
        <Brand />
        <div>
          <small>THE STARTUP COMMUNITY</small>
          <h1>
            Build your next
            <br />
            big thing<span>.</span>
          </h1>
          <p>
            From a first idea to a funded team. Keep the people, plans and
            conversations together.
          </p>
        </div>
        <Art />
      </aside>
      <section>
        <div>
          <Brand />
          <h1>{title}</h1>
          <p>
            {kind === "register"
              ? "Choose how you’ll participate in the community."
              : kind === "login"
                ? "Sign in to your StartupSphere workspace."
                : "Use your StartupSphere account details."}
          </p>
          {done ? (
            <p role="status">{done}</p>
          ) : (
            <Form
              kind={kind}
              submitText={
                {
                  login: "Sign in",
                  register: "Get started",
                  recover: "Send reset link",
                  reset: "Save password",
                }[kind]
              }
              submit={async (data) => {
                await api("auth/" + kind, { ...data, token: id });
                if (kind === "recover")
                  setDone("If your account exists, check your email.");
                else if (kind === "reset")
                  setDone("Password updated. Sign in to continue.");
                else {
                  go("home");
                  await refresh();
                }
              }}
            />
          )}
          {kind === "login" ? (
            <div className="spread">
              <a href="#recover">Forgot password?</a>
              <a href="#register">Create account ↗</a>
            </div>
          ) : (
            <a href="#login">Back to sign in</a>
          )}
        </div>
      </section>
    </main>
  );
}
function App() {
  const [data, setData] = useState(),
    [hash, setHash] = useState(location.hash),
    [info, modal] = useState(null),
    [toast, notify] = useState(""),
    [query, setQuery] = useState(""),
    [mobile, setMobile] = useState(false),
    [theme, setTheme] = useState(
      localStorage.getItem("sphere-theme") || "light",
    ),
    [down, setDown] = useState(false);
  const [path = "home", id] = hash.slice(1).split("/"),
    drafts = useRef(new Map()),
    generation = useRef(0),
    sid = data?.me._id;
  const refresh = useCallback(async () => {
    const version = ++generation.current;
    try {
      const value = await api("state");
      if (version === generation.current) {
        setData(value);
        setDown(false);
      }
    } catch (e) {
      if (version !== generation.current) return;
      if (e.status === 401) {
        setData(null);
        modal(null);
        setDown(false);
      } else
        setDown(
          e.status === 503 && e.message === "Workspace setup is in progress."
            ? "preview"
            : true,
        );
    }
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("sphere-theme", theme);
  }, [theme]);
  useEffect(() => {
    refresh();
    const change = () => {
      setHash(location.hash);
      setMobile(false);
      modal(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (!sid) {
      drafts.current.clear();
      return;
    }
    const stream = new EventSource("/api/live");
    let pending;
    stream.onmessage = () => {
      clearTimeout(pending);
      pending = setTimeout(refresh, 120);
    };
    stream.onopen = refresh;
    const focus = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(focus, 45000);
    document.addEventListener("visibilitychange", focus);
    const key = (e) => {
      if (e.key === "Escape") setMobile(false);
      if (
        (e.key === "/" && !e.target.closest("textarea,input,select,dialog")) ||
        (e.key === "k" && (e.ctrlKey || e.metaKey))
      ) {
        e.preventDefault();
        go("search");
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      stream.close();
      clearTimeout(pending);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener("keydown", key);
    };
  }, [sid, refresh]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 3400);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  async function run(kind, body, file) {
    try {
      await api(
        (kind === "password" || kind === "logout" ? "auth/" : "do/") + kind,
        body,
        file,
      );
      if (!["send", "read", "logout", "alerts"].includes(kind))
        notify(
          kind === "password"
            ? "Password updated. Sign in again."
            : "Changes saved",
        );
      await refresh();
    } catch (e) {
      notify(e.message);
      throw e;
    }
  }
  if (data === undefined && down === "preview") return <Landing preview />;
  if (data === undefined && !path && !down) return <Landing />;
  if (data === undefined)
    return (
      <main className="empty">
        {down ? (
          <button onClick={refresh}>Unable to connect · Retry</button>
        ) : (
          "Opening StartupSphere…"
        )}
      </main>
    );
  if (!data && !path) return <Landing />;
  if (!data)
    return <Account key={path} path={path} id={id} refresh={refresh} />;
  const { me, alerts, rooms } = data;
  const visible = items.filter(
    ([key]) =>
      (key !== "admin" || me.role === "admin") &&
      (key !== "ideas" ||
        data.teams.length ||
        ["founder", "mentor"].includes(me.role)),
  );
  const [page, label, Icon, Page] =
    visible.find((i) => i[0] === path) || items[0];
  const unread = rooms.reduce((n, r) => n + r.seq - r.read, 0),
    count = alerts.filter((x) => !x.read).length;
  const nav = ([key, name, Symbol]) => (
    <a
      href={"#" + key}
      onClick={() => setMobile(false)}
      key={key}
      aria-current={page === key ? "page" : undefined}
    >
      <Symbol />
      {name}
      {key === "messages" && unread > 0 && <strong>{unread}</strong>}
    </a>
  );
  return (
    <Context.Provider
      value={{
        ...data,
        id,
        page,
        run,
        drafts,
        modal,
        notify,
        query,
        setQuery,
        refresh,
      }}
    >
      <div className="layout">
        {mobile && (
          <button
            aria-label="Dismiss menu"
            className="scrim"
            onClick={() => setMobile(false)}
          />
        )}
        <aside className={"rail " + (mobile ? "open" : "")}>
          <Brand />
          <div className="railbody">
            <small>Workspace</small>
            <nav>
              {visible
                .filter((x) =>
                  ["home", "workspace", "ideas", "admin"].includes(x[0]),
                )
                .map(nav)}
            </nav>
            <small>Community</small>
            <nav>
              {visible
                .filter((x) => ["network", "messages", "events"].includes(x[0]))
                .map(nav)}
            </nav>
            <small>Opportunities</small>
            <nav>{items.slice(6, 8).map(nav)}</nav>
          </div>
          <div className="railfoot">
            <a
              href="#profile"
              className="line"
              onClick={() => setMobile(false)}
            >
              <Avatar p={me} size={37} />
              <div className="grow">
                <b>{me.name}</b>
                <p>{me.role}</p>
              </div>
              <Settings />
            </a>
            <button onClick={() => run("logout", {}).catch(() => {})}>
              <LogOut />
              Sign out
            </button>
          </div>
        </aside>
        <div className="stage">
          <header className="top">
            <button
              aria-label="Open menu"
              className="menu"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <div className="crumb">
              <span>Workspace</span> / <b>{label}</b>
            </div>
            <button
              className="quick"
              aria-label="Search"
              onClick={() => {
                setQuery("");
                go("search");
              }}
            >
              <Search />
              <span>Search anything…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              aria-label="Change theme"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon /> : <Sun />}
            </button>
            <a className="bell" aria-label="Notifications" href="#alerts">
              <Bell />
              {count > 0 && <i />}
            </a>
            <a href="#profile" aria-label="My profile">
              <Avatar p={me} size={36} />
            </a>
          </header>
          <main className="content">
            {down && <button onClick={refresh}>Connection lost · Retry</button>}
            <Page key={me._id + page + "/" + (id || "")} />
          </main>
        </div>
        {info && <Modal info={info} />}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
