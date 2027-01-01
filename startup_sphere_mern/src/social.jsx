import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import {
  Send,
  ArrowLeft,
  CheckCheck,
  Check,
  Search,
  MessageSquare,
  Users,
  MapPin,
  Briefcase,
  ChevronRight,
  Plus,
  ArrowUpRight,
} from "lucide-react";
import {
  api,
  Avatar,
  person,
  useApp,
  Badge,
  Head,
  Tabs,
  Browse,
  Panel,
  Action,
  Edit,
  Link,
  Empty,
  date,
  time,
  fmt,
  go,
} from "./ui";
export function Network() {
  const d = useApp(),
    { id, me, people, links } = d;
  const [tab, set] = useState(
    id
      ? "Discover"
      : links.some((x) => x.to === me._id && x.status === "Pending")
        ? "Received"
        : "Discover",
  );
  const find = (p) => links.find((l) => l.pairIds.includes(p._id));
  const subset = people
    .filter(
      (p) =>
        p.active &&
        p._id !== me._id &&
        p.role !== "admin" &&
        (!id || id === p._id),
    )
    .filter((p) => {
      const l = find(p);
      return {
        Discover: true,
        Investors: !!p.investor && !p.investor.paused,
        Received: l?.to === me._id && l.status === "Pending",
        Sent: l?.from === me._id,
        Connected: l?.status === "Accepted",
      }[tab];
    });
  return (
    <>
      <Head
        title="Network"
        desc="Find collaborators and follow up on requests."
      >
        <Link path="messages">Open inbox</Link>
      </Head>
      {id ? (
        <Link path="network">All people</Link>
      ) : (
        <Tabs
          options={["Discover", "Investors", "Received", "Sent", "Connected"]}
          value={tab}
          set={set}
        />
      )}
      {id === me._id ? (
        <Link path="profile">Edit your profile</Link>
      ) : (
        <Browse
          items={subset}
          placeholder="Search names, skills, organizations…"
          search={(p) =>
            [
              p.name,
              p.username,
              p.role,
              p.tags,
              p.location,
              p.investor?.org,
              p.investor?.focus,
            ].join(" ")
          }
          empty="No people in this view yet."
        >
          {(p) => {
            const l = find(p),
              investor = p.investor;
            return (
              <Panel key={p._id}>
                <div className="line">
                  <Avatar p={p} size={52} />
                  <div className="grow">
                    <h2>{p.name}</h2>
                    <p>@{p.username}</p>
                  </div>
                  <Badge>{p.role}</Badge>
                </div>
                {p.bio && <p>{p.bio}</p>}
                {p.location && (
                  <small className="line">
                    <MapPin />
                    {p.location}
                  </small>
                )}
                <div className="actions">
                  {p.tags?.split(",").map((tag, i) => (
                    <Badge key={i}>{tag.trim()}</Badge>
                  ))}
                </div>
                {investor && (
                  <div className="inset">
                    <b>
                      {investor.org} · {investor.type}
                    </b>
                    <p>{investor.focus}</p>
                    <Link path={"investors/" + p.username}>
                      Investor profile
                    </Link>
                    <p>
                      {investor.stages} · {investor.industries}
                    </p>
                    <p>
                      {investor.min !== "" && fmt(investor.min)}{" "}
                      {investor.max !== "" && " to " + fmt(investor.max)}
                    </p>
                    {investor.linkedin && (
                      <a
                        href={investor.linkedin}
                        target="_blank"
                        rel="noreferrer"
                      >
                        LinkedIn ↗
                      </a>
                    )}
                  </div>
                )}
                {p.url && (
                  <a href={p.url} target="_blank" rel="noreferrer">
                    Website ↗
                  </a>
                )}
                {l && (
                  <div className="inset">
                    <div className="spread">
                      <b>{l.title}</b>
                      <Badge>{l.status}</Badge>
                    </div>
                    <small>
                      {l.kind} · {l.from === me._id ? "Sent" : "Received"}{" "}
                      {date(l.created)}
                    </small>
                    <p>{l.body}</p>
                  </div>
                )}
                <div className="actions">
                  {l?.status === "Accepted" ? (
                    <a className="primary" href={"#messages/" + l._id}>
                      <MessageSquare />
                      Message
                    </a>
                  ) : l?.status === "Pending" ? (
                    l.from === me._id ? (
                      <Action
                        kind="respond"
                        data={{ id: l._id, status: "Cancelled" }}
                      >
                        Cancel request
                      </Action>
                    ) : (
                      <>
                        <Action
                          primary
                          kind="respond"
                          data={{ id: l._id, status: "Accepted" }}
                          after={() => go("messages/" + l._id)}
                        >
                          Accept & chat
                        </Action>
                        <Action
                          kind="respond"
                          data={{ id: l._id, status: "Declined" }}
                        >
                          Decline
                        </Action>
                      </>
                    )
                  ) : (
                    <Edit
                      kind="connect"
                      title="Collaborate"
                      data={{ user: p._id }}
                    />
                  )}
                </div>
              </Panel>
            );
          }}
        </Browse>
      )}
    </>
  );
}
export function Messages() {
  const d = useApp(),
    { id, rooms } = d;
  const [filter, set] = useState("All"),
    [q, search] = useState("");
  const sorted = [...rooms].sort((a, b) =>
    (b.last?.at || "").localeCompare(a.last?.at || ""),
  );
  const visible = sorted.filter(
    (r) =>
      (filter === "All" || (filter === "Teams" ? r.group : !r.group)) &&
      r.name.toLowerCase().includes(q.toLowerCase()),
  );
  const [first] = useState(sorted[0]?.id);
  const current = sorted.find((r) => r.id === (id || first));
  return (
    <>
      <Head
        title="Messages"
        desc="Conversations with your teams and connections."
      >
        <a className="primary" href="#network">
          <Plus />
          New connection
        </a>
      </Head>
      <div className={"messenger " + (id && current ? "selected" : "")}>
        <aside className="inbox">
          <label className="find">
            <Search />
            <input
              placeholder="Search inbox"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <Tabs options={["All", "Direct", "Teams"]} value={filter} set={set} />
          {visible.map((r) => (
            <a
              key={r.id}
              className={"room " + (r.id === current?.id ? "active" : "")}
              href={"#messages/" + r.id}
            >
              <Avatar p={r} />
              <div className="grow">
                <div className="spread">
                  <b>{r.name}</b>
                  {r.seq > r.read && <strong>{r.seq - r.read}</strong>}
                </div>
                <p>{r.last?.body || "Start the conversation"}</p>
              </div>
            </a>
          ))}
          {!visible.length && (
            <Empty>
              No conversations here. Connect through Network or join a startup.
            </Empty>
          )}
        </aside>
        {current ? (
          <Thread key={current.id} room={current} />
        ) : (
          <Empty>Select a conversation to start chatting.</Empty>
        )}
      </div>
    </>
  );
}
function Thread({ room: r }) {
  const d = useApp(),
    { me, run, notify } = d;
  const draftKey = "draft:" + me._id + ":" + r.id;
  const [msgs, set] = useState([]),
    [text, write] = useState(() => d.drafts.current.get(draftKey) || ""),
    [sending, busy] = useState(false),
    [more, older] = useState(false),
    [q, search] = useState(""),
    [find, toggle] = useState(false);
  const box = useRef(),
    anchor = useRef(null),
    near = useRef(true);
  useEffect(() => {
    let active = true;
    async function load() {
      if (!box.current?.clientHeight || document.hidden) return;
      try {
        const batch = await api("messages/" + r.id);
        if (!active) return;
        set((prev) => [
          ...prev.filter((m) => m.seq < (batch[0]?.seq || 1)),
          ...batch,
        ]);
        if (!msgs.length) older(batch.length === 50 && batch[0].seq > 1);
      } catch (e) {
        if (active) notify(e.message);
      }
    }
    load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener("resize", load);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("resize", load);
    };
  }, [r.id, r.seq]);
  const latest = msgs.at(-1)?.seq || 0;
  function seen() {
    if (
      near.current &&
      latest > r.read &&
      !q &&
      !document.hidden &&
      box.current?.clientHeight
    )
      run("read", { id: r.id, seq: latest }).catch(() => {});
  }
  useLayoutEffect(() => {
    const el = box.current;
    if (anchor.current !== null) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (near.current) el.scrollTop = el.scrollHeight;
    seen();
  }, [msgs, q]);
  async function history() {
    try {
      const batch = await api("messages/" + r.id + "?before=" + msgs[0].seq);
      anchor.current = box.current.scrollHeight - box.current.scrollTop;
      older(batch[0]?.seq > 1);
      set((prev) => [...batch, ...prev]);
    } catch (e) {
      notify(e.message);
    }
  }
  async function send(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    busy(true);
    near.current = true;
    try {
      await run("send", { id: r.id, body: text });
      d.drafts.current.delete(draftKey);
      write("");
      search("");
    } catch {
    } finally {
      busy(false);
    }
  }
  const target = r.group ? "workspace/" + r.id : "network/" + r.peer;
  return (
    <section className="thread">
      <header className="line">
        <a className="back" href="#messages" aria-label="Back to inbox">
          <ArrowLeft />
        </a>
        <Avatar p={r} />
        <div className="grow">
          <a href={"#" + target}>
            <b>{r.name}</b>
          </a>
          <p>{r.group ? "Team channel" : "Private conversation"}</p>
        </div>
        <button
          aria-label="Search messages"
          onClick={() => {
            toggle(!find);
            search("");
          }}
        >
          <Search />
        </button>
      </header>
      {find && (
        <input
          autoFocus
          placeholder="Search loaded messages"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div
        className="history"
        role="log"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          near.current = el.scrollHeight - el.scrollTop - el.clientHeight < 35;
          seen();
        }}
      >
        {more && <button onClick={history}>Earlier messages</button>}
        {!msgs.length && <Empty>Say hello to {r.name}.</Empty>}
        {msgs
          .filter((m) => m.body.toLowerCase().includes(q.toLowerCase()))
          .map((m, i, all) => (
            <React.Fragment key={m._id}>
              {(!i || date(all[i - 1].created) !== date(m.created)) && (
                <small className="stamp">{date(m.created)}</small>
              )}
              <div className={"bubble " + (m.user === me._id ? "mine" : "")}>
                {r.group && m.user !== me._id && (
                  <b>{person(d, m.user).name}</b>
                )}
                <div>{m.body}</div>
                <small>
                  {time(m.created)}
                  {!r.group &&
                    m.user === me._id &&
                    (r.seen >= m.seq ? (
                      <CheckCheck aria-label="Read" />
                    ) : (
                      <Check aria-label="Sent" />
                    ))}
                </small>
              </div>
            </React.Fragment>
          ))}
      </div>
      <form className="composer" onSubmit={send}>
        <textarea
          placeholder="Write a message…"
          aria-label="Message"
          maxLength={4000}
          rows={1}
          value={text}
          readOnly={sending}
          onChange={(e) => {
            write(e.target.value);
            d.drafts.current.set(draftKey, e.target.value);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.target.form.requestSubmit();
            }
          }}
        />
        <button
          className="primary"
          aria-label="Send"
          disabled={!text.trim() || sending}
        >
          <Send />
        </button>
      </form>
    </section>
  );
}
