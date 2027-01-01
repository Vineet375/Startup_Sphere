import React, { useEffect, useState, useCallback, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Building2,
  Landmark,
  Banknote,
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
import "./experience.css";
import { Investors, PublicInvestor, WalletPage } from "./exchange";
import { Landing } from "./landing";
import {
  api,
  fmt,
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
  ["mine", "My startup", Building2, Workspace],
  ["workspace", "Startups", Boxes, Workspace],
  ["ideas", "Ideas & progress", Lightbulb, Ideas],
  ["network", "Network", Users, Network],
  ["messages", "Messages", MessageSquare, Messages],
  ["events", "Events", CalendarDays, Events],
  ["investors", "Investors", Landmark, Investors],
  ["wallet", "Wallet", Wallet, WalletPage],
  ["funding", "Funding", Banknote, Market],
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
      p._id === d.me._id
        ? "profile"
        : p.investor
          ? "investors/" + p.username
          : "network/" + p._id,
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
              init={
                kind === "register" &&
                ["founder", "mentor", "investor", "applicant"].includes(id)
                  ? { role: id }
                  : {}
              }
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
    if (down !== true) return;
    const timer = setInterval(refresh, 8000);
    return () => clearInterval(timer);
  }, [down, refresh]);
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
  if (!data && path === "investors" && id)
    return <PublicInvestor key={id} username={id} />;
  if (data === undefined && down === "preview") return <Landing preview />;
  if (data === undefined && !path) return <Landing />;
  if (data === undefined)
    return (
      <main className="empty">
        {down ? (
          <button onClick={refresh}>
            Waiting for the workspace… Retry now
          </button>
        ) : (
          "Opening StartupSphere…"
        )}
      </main>
    );
  if (!data && !path) return <Landing />;
  if (!data)
    return <Account key={hash} path={path} id={id} refresh={refresh} />;
  const { me, alerts, rooms } = data;
  const visible = items.filter(
    ([key]) =>
      (key !== "admin" || me.role === "admin") &&
      (key !== "mine" || me.role === "founder") &&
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
      {key === "admin" && data.reports?.some((r) => r.status === "Open") && (
        <strong>
          {data.reports.filter((r) => r.status === "Open").length}
        </strong>
      )}
      {key === "mine" && data.offers?.some((o) => o.status === "Pending") && (
        <strong>
          {data.offers.filter((o) => o.status === "Pending").length}
        </strong>
      )}
    </a>
  );
  return (
    <Context.Provider
      value={{
        offers: [],
        reports: [],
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
                  [
                    "home",
                    "mine",
                    "workspace",
                    "ideas",
                    "admin",
                    "wallet",
                  ].includes(x[0]),
                )
                .map(nav)}
            </nav>
            <small>Community</small>
            <nav>
              {visible
                .filter((x) =>
                  ["network", "investors", "messages", "events"].includes(x[0]),
                )
                .map(nav)}
            </nav>
            <small>Opportunities</small>
            <nav>
              {visible
                .filter((x) => ["funding", "jobs"].includes(x[0]))
                .map(nav)}
            </nav>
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
            {data.wallet && (
              <a
                className="walletLink"
                href="#wallet"
                title="Demo wallet"
                aria-label={"Demo wallet " + fmt(data.wallet.cents / 100)}
              >
                <Wallet />
                {fmt(data.wallet.cents / 100)}
              </a>
            )}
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
            {page === "wallet" && !data.wallet ? (
              <button onClick={refresh}>Wallet is updating · Retry</button>
            ) : (
              <Page key={me._id + page + "/" + (id || "")} />
            )}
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
