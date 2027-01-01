import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  Sprout,
  Compass,
  ChartNoAxesCombined,
  BriefcaseBusiness,
  Check,
  Plus,
  Menu,
  X,
  MessagesSquare,
  Users,
  CalendarDays,
} from "lucide-react";
import { Brand } from "./ui";
import Landscape from "./landscape";
const roles = [
  [
    "Founder",
    Sprout,
    "Launch a startup",
    "Start with a pitch and turn it into a plan your team can follow.",
    [
      "Register your startup and invite your team",
      "Get feedback from assigned mentors",
      "Review equity offers and pay demo salaries",
    ],
  ],
  [
    "Mentor",
    Compass,
    "Review ideas",
    "Help founders test their assumptions and plan their next milestone.",
    [
      "Open the startups assigned to you",
      "Give feedback and score proposals",
      "Host workshops and record attendance",
    ],
  ],
  [
    "Investor",
    ChartNoAxesCombined,
    "Discover startups",
    "Meet founders in your focus areas and follow your portfolio.",
    [
      "Publish an investor profile on your terms",
      "Send a private note with funds and equity terms",
      "Track accepted offers in your demo wallet",
    ],
  ],
  [
    "Applicant",
    BriefcaseBusiness,
    "Find a role",
    "Find the people and projects that fit your skills.",
    [
      "Explore roles and upload your résumé",
      "Track applications and interviews",
      "Join the team and check your demo pay",
    ],
  ],
];
const scroll = (id) =>
  document.getElementById(id)?.scrollIntoView({ block: "start" });
export function Landing({ preview = false }) {
  const [index, select] = useState(0),
    [menu, toggle] = useState(false);
  const [role, Icon, title, description, steps] = roles[index];
  const join = "#register/" + role.toLowerCase();
  return (
    <main className="welcome">
      <header className="frontNav">
        <a className="brand" href="/">
          <img src="/mark.svg" alt="" />
          StartupSphere
        </a>
        <nav className={menu ? "show" : ""}>
          {[
            ["roles", "Explore roles"],
            ["platform", "How it works"],
            ["questions", "FAQ"],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                toggle(false);
                scroll(id);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="actions">
          {preview ? (
            <small>Preview</small>
          ) : (
            <>
              <a className="frontSign" href="#login">
                Sign in
              </a>
              <a className="primary" href="#register">
                Get started <ArrowUpRight />
              </a>
            </>
          )}
          <button
            className="frontMenu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <section className="summit">
        <Landscape />
        <div className="pitch">
          <div className="eyebrow">
            <span className="liveDot" /> Startup incubation platform
          </div>
          <h1>
            Take your idea
            <br />
            from first pitch
            <br />
            to <em>first hire.</em>
          </h1>
          <p>
            Find a mentor, meet investors and build your team. Keep every
            conversation and milestone in one workspace.
          </p>
          <div className="actions">
            {!preview && (
              <a href="#register" className="primary">
                Create your workspace <ArrowUpRight />
              </a>
            )}
            <button onClick={() => scroll("roles")}>
              Explore roles <ArrowDown />
            </button>
          </div>
        </div>
      </section>
      <section id="roles" className="frontBlock">
        <div className="spread">
          <h2>How will you use StartupSphere?</h2>
          <small>Choose a role to explore</small>
        </div>
        <div className="roleGrid">
          {roles.map(([name, Symbol], i) => (
            <button
              key={name}
              aria-pressed={index === i}
              onClick={() => select(i)}
            >
              <span className={"icon tint" + i}>
                <Symbol />
              </span>
              {name}
              <ArrowRight />
            </button>
          ))}
        </div>
        <article className="roleGuide" key={role} aria-live="polite">
          <div>
            <h3>{title}</h3>
            <p>{description}</p>
            {!preview && (
              <a className="link" href={join}>
                Join as{" "}
                {role === "Investor" || role === "Applicant" ? "an" : "a"}{" "}
                {role.toLowerCase()} <ArrowRight />
              </a>
            )}
          </div>
          <div className="guideList">
            {steps.map((s) => (
              <span key={s}>
                <Check />
                {s}
              </span>
            ))}
          </div>
        </article>
      </section>
      <section id="platform" className="frontBlock">
        <h2>From introduction to collaboration</h2>
        <div className="journey">
          {[
            [
              Users,
              "Find your people",
              "Explore startups and investors by their work, focus and goals. Send a collaboration request with a personal note.",
            ],
            [
              MessagesSquare,
              "Talk it through",
              "Start a private conversation after you connect. Discuss an offer, plan a pilot or bring your team into a group chat.",
            ],
            [
              CalendarDays,
              "Keep moving",
              "Set milestones, join workshops and schedule interviews. Your dashboard brings the next steps together.",
            ],
          ].map(([Symbol, label, copy], i) => (
            <div key={label}>
              <div className="spread">
                <Symbol />
                <small>0{i + 1}</small>
              </div>
              <h3>{label}</h3>
              <p>{copy}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="frontBlock questions" id="questions">
        <h2>Common questions</h2>
        <div>
          {[
            [
              "Who can see my startup?",
              "Signed-in members can see its profile, stage and equity split. Your team and administrators can review internal work. You can also choose to share a pitch deck with investors during an open round.",
            ],
            [
              "Do wallet balances represent real money?",
              "No. Investments, equity, salaries and fines are simulations. They do not move real money or grant legal ownership.",
            ],
            [
              "How do I speak to a founder?",
              "Open their startup and choose Contact founder. Investors can also send a note with an equity offer. The founder can open a private conversation before deciding.",
            ],
            [
              "Can I share an investor profile outside the platform?",
              "Yes. Investors can enable public sharing in My profile, then copy their investor profile link. Contact details and wallet balances stay private.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="spread">
        <a href="/" className="brand">
          <img src="/mark.svg" alt="" />
          StartupSphere
        </a>
        <small>Practice workspace · Simulated funds and equity</small>
        {!preview && <a href="#login">Sign in ↗</a>}
      </footer>
    </main>
  );
}
