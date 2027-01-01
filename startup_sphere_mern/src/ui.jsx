import React, {
  useState,
  useEffect,
  useContext,
  useRef,
  createContext,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Plus,
  Search,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { forms, passwordMin, passwordMax } from "../forms.js";
export const Context = createContext(null);
export const useApp = () => useContext(Context);
export const fmt = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(n || 0);
export const date = (s) =>
  s
    ? new Date(s.length === 10 ? s + "T12:00" : s).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";
export const time = (s) =>
  new Date(s).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export const today = () => new Date().toISOString().slice(0, 10);
export const go = (path) => {
  location.hash = path;
};
export const person = (d, id) =>
  d.people.find((x) => x._id === id) || { name: "Inactive member" };
export const initials = (name) =>
  name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
export async function api(path, data, file) {
  const headers = { "X-Sphere": "1" };
  let body;
  if (file?.size) {
    body = new FormData();
    body.append("data", JSON.stringify(data));
    body.append("file", file);
  } else if (data) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(data);
  }
  const r = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    headers,
    body,
  });
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("The workspace is starting. Please try again in a moment.");
  const value = await r.json();
  if (!r.ok)
    throw Object.assign(Error(value.error || "Please try again."), {
      status: r.status,
    });
  return value;
}
export function Brand() {
  const member = useApp()?.me;
  return (
    <a className="brand" href={member ? "#home" : "/"}>
      <img src="/mark.svg" alt="" />
      StartupSphere
    </a>
  );
}
export function Avatar({ p, size = 42 }) {
  return (
    <span
      className={"avatar tint" + (p.name.charCodeAt(0) % 5)}
      style={{ width: size, height: size, fontSize: size * 0.34 }}
    >
      {p.avatar || p.logo ? (
        <img src={"/api/download/" + (p.avatar || p.logo)} alt="" />
      ) : (
        initials(p.name)
      )}
    </span>
  );
}
export function Badge({ children }) {
  return (
    <small
      className={
        "badge " +
        (/complete|open|approved|accepted|active|published|hired/i.test(
          children,
        )
          ? "green"
          : /cancel|rejected|declined|withdrawn|expired/i.test(children)
            ? "red"
            : /review|progress|pending|interview/i.test(children)
              ? "amber"
              : "")
      }
    >
      {children}
    </small>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox size={26} />
      <div>{children || "Nothing here yet."}</div>
    </div>
  );
}
export function Head({ title, desc, children }) {
  return (
    <header className="head">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      <div className="actions">{children}</div>
    </header>
  );
}
export function Panel({ title, children, extra, className = "" }) {
  return (
    <section className={"panel " + className}>
      {title && (
        <div className="spread">
          <h2>{title}</h2>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}
export function Link({ path, children = "View all" }) {
  return (
    <a className="link" href={"#" + path}>
      {children}
      <ArrowUpRight size={15} />
    </a>
  );
}
export function Tabs({ options, value, set }) {
  return (
    <div className="tabs">
      {options.map((o) => (
        <button key={o} aria-pressed={value === o} onClick={() => set(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}
export function Edit({
  kind,
  title,
  init = {},
  data = {},
  children,
  primary = false,
  after,
}) {
  const { modal } = useApp();
  return (
    <button
      className={primary ? "primary" : ""}
      onClick={() => modal({ kind, title, init, data, after })}
    >
      {children || (
        <>
          <Plus />
          {title}
        </>
      )}
    </button>
  );
}
export function Action({
  kind,
  data,
  children,
  confirm,
  primary = false,
  after,
}) {
  const { run } = useApp();
  const [busy, set] = useState(false);
  return (
    <button
      disabled={busy}
      className={primary ? "primary" : confirm ? "danger" : ""}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        set(true);
        try {
          await run(kind, data);
          after?.();
        } catch {
        } finally {
          set(false);
        }
      }}
    >
      {children}
    </button>
  );
}
export function Browse({
  items,
  children,
  placeholder = "Filter results",
  empty,
  search = (x) =>
    Object.values(x)
      .filter((v) => typeof v === "string")
      .join(" "),
  className = "cards",
}) {
  const [q, set] = useState(""),
    [index, page] = useState(0);
  const filtered = items.filter((x) =>
    search(x).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const last = Math.max(0, Math.ceil(filtered.length / 12) - 1),
    i = Math.min(last, index);
  return (
    <>
      {(items.length > 3 || q) && (
        <label className="find">
          <Search />
          <input
            placeholder={placeholder}
            value={q}
            onChange={(e) => {
              set(e.target.value);
              page(0);
            }}
          />
        </label>
      )}
      {filtered.length ? (
        <div className={className}>
          {filtered.slice(i * 12, i * 12 + 12).map(children)}
        </div>
      ) : (
        <Empty>{q ? "No matches. Try a different search." : empty}</Empty>
      )}
      {last > 0 && (
        <div className="pager">
          <button
            disabled={!i}
            onClick={() => page(i - 1)}
            aria-label="Previous"
          >
            <ChevronLeft />
          </button>
          {i + 1} of {last + 1}
          <button
            disabled={i === last}
            onClick={() => page(i + 1)}
            aria-label="Next"
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
const pw = ["password", "Password", "password"];
const authForms = {
  login: [["login", "Email or username"], pw],
  register: [
    ["name", "Full name"],
    ["username", "Username"],
    ["email", "Email", "email"],
    ["role", "Account type", ["founder", "mentor", "investor", "applicant"]],
    pw,
  ],
  recover: [["email", "Account email", "email"]],
  reset: [pw],
  password: [
    ["current", "Current password", "password"],
    ["password", "New password", "password"],
  ],
};
export function Form({ kind, init = {}, submit, submitText = "Save changes" }) {
  const d = useApp();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, toggle] = useState(false);
  const fields = forms[kind] || authForms[kind];
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget),
      data = {};
    setBusy(true);
    setError("");
    try {
      for (const [key, , type] of fields) {
        if (key === "file") continue;
        const raw = form.get(key);
        data[key] =
          type === "checkbox"
            ? !!raw
            : type === "datetime-local"
              ? new Date(raw).toISOString()
              : ["number", "percent", "score", "money"].includes(type) &&
                  raw !== ""
                ? Number(raw)
                : raw;
      }
      await submit(data, form.get("file"));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={send}
      className={"fields " + (fields.length > 5 ? "columns" : "")}
    >
      {fields.map(([key, label, type = "text", optional]) => {
        const required = !optional && !(key === "file" && init.file);
        let value = init[key] ?? "";
        if (type === "datetime-local" && value) {
          const dt = new Date(value);
          value = new Date(dt - dt.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
        }
        const props = { name: key, required, defaultValue: value };
        const numeric = ["number", "percent", "score", "money"].includes(type);
        return (
          <label
            key={key}
            className={
              ["area", "checkbox", "file", "image", "password"].includes(type)
                ? "wide"
                : ""
            }
          >
            {type !== "checkbox" && (
              <span>
                {label}
                {!required && <em> optional</em>}
              </span>
            )}
            {type === "area" ? (
              <textarea {...props} maxLength={4000} rows={3} />
            ) : type === "checkbox" ? (
              <span className="check">
                <input type="checkbox" name={key} defaultChecked={!!value} />
                {label}
              </span>
            ) : type === "mentors" ? (
              <select {...props}>
                <option value="">Unassigned</option>
                {d.people
                  .filter((p) => p.role === "mentor" && p.active)
                  .map((p) => (
                    <option value={p._id} key={p._id}>
                      {p.name} (@{p.username})
                    </option>
                  ))}
              </select>
            ) : Array.isArray(type) ? (
              <select {...props}>
                {type.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : key === "file" ? (
              <input
                type="file"
                name={key}
                required={required}
                accept={
                  type === "image"
                    ? ".jpg,.jpeg,.png,.webp"
                    : kind === "apply"
                      ? ".pdf,.doc,.docx"
                      : ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                }
              />
            ) : type === "password" ? (
              <div className="secret">
                <input
                  {...props}
                  type={show ? "text" : "password"}
                  autoComplete={
                    kind === "login" || key === "current"
                      ? "current-password"
                      : "new-password"
                  }
                  minLength={passwordMin}
                  maxLength={passwordMax}
                  placeholder={`${passwordMin} or more characters`}
                />
                <button
                  type="button"
                  aria-label="Show or hide password"
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            ) : (
              <input
                {...props}
                type={numeric ? "number" : type}
                step={["percent", "money"].includes(type) ? ".01" : undefined}
                min={
                  numeric
                    ? type === "money" || type === "percent"
                      ? 0
                      : 1
                    : undefined
                }
                max={
                  type === "score" ? 10 : type === "percent" ? 100 : undefined
                }
              />
            )}
          </label>
        );
      })}
      {error && (
        <p className="error wide" role="alert">
          {error}
        </p>
      )}
      <button className="primary wide" disabled={busy}>
        {busy ? "Working…" : submitText}
        <ArrowRight />
      </button>
    </form>
  );
}
export function Modal({ info }) {
  const ref = useRef(null),
    { modal, run } = useApp();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={info.title}
      onCancel={() => modal(null)}
      onClick={(e) => {
        if (e.target === ref.current) modal(null);
      }}
    >
      <div className="dialog">
        <div className="spread">
          <h2>{info.title}</h2>
          <button aria-label="Close" onClick={() => modal(null)}>
            <X />
          </button>
        </div>
        {info.kind === "offer" && (
          <p>
            Sending an offer lets the founder open a private chat. Acceptance
            transfers simulated USD and allocates equity. You can withdraw while
            pending.
          </p>
        )}
        {info.kind === "salary" && (
          <p>
            Pay this teammate from your demo wallet. You can send one salary per
            person per month. Payments cannot be reversed.
          </p>
        )}
        {info.kind === "moderate" && (
          <p>
            Suspension pauses business activity and cancels pending offers. Set
            a demo fine of up to $50,000 for suspension only. Do not identify
            the reporter in your reason.
          </p>
        )}
        {info.kind === "report" && (
          <p>
            Only administrators can review your report and see who submitted it.
          </p>
        )}
        {info.content || (
          <Form
            {...info}
            submitText={
              {
                salary: "Pay salary",
                offer: "Send offer",
                moderate: "Apply decision",
                report: "Submit report",
              }[info.kind]
            }
            submit={async (data, file) => {
              await run(info.kind, { ...info.data, ...data }, file);
              modal(null);
              info.after?.();
            }}
          />
        )}
      </div>
    </dialog>
  );
}
export function Art() {
  return (
    <svg className="art" viewBox="0 0 390 240" aria-hidden="true">
      <defs>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#216553" opacity=".24" />
        </pattern>
        <linearGradient id="rise" x2="0" y2="1">
          <stop stopColor="#36917a" />
          <stop offset="1" stopColor="#16433d" />
        </linearGradient>
      </defs>
      <path fill="url(#dots)" d="M0 0h390v240H0z" />
      <g fill="none" stroke="#5bad8c" opacity=".54">
        {[60, 88, 116, 144].map((r) => (
          <ellipse
            key={r}
            cx="237"
            cy="125"
            rx={r + 65}
            ry={r}
            transform="rotate(-30 237 125)"
          />
        ))}
      </g>
      {[
        [48, 169],
        [126, 125],
        [204, 81],
        [282, 37],
      ].map(([x, y], i) => (
        <g key={x} transform={"translate(" + x + " " + y + ")"}>
          <path
            d="M0 25l49-25 78 38-49 26Z"
            fill={i === 3 ? "#dcff91" : "#f1fff2"}
          />
          <path
            d="M0 25l78 39v190H0Z"
            fill={i === 3 ? "#b3e65f" : "url(#rise)"}
          />
          <path
            d="M78 64l49-26v230H78Z"
            fill={i === 3 ? "#79b943" : "#123e38"}
          />
        </g>
      ))}
      <g className="float">
        <circle cx="210" cy="55" r="34" fill="#163f39" />
        <path
          d="M197 68l26-26m-22 0h22v22"
          stroke="#cefa81"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M55 49v30m-15-15h30M124 17v14m-7-7h14M322 150v34m-17-17h34"
        stroke="#175246"
        strokeWidth="3"
      />
      <circle cx="91" cy="117" r="7" fill="#fa876d" />
    </svg>
  );
}
