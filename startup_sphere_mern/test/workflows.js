import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fixture } from "./harness.js";
const app = await fixture();
const root = app.origin + "/#",
  errors = [];
let browser;
const visit = (page, route) => page.goto(root + route);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const txt = (page, name) => page.getByText(name, { exact: true });
const field = (page, key) => page.locator('[name="' + key + '"]');
const view = async (p, width, file) => {
  await p.setViewportSize({ width, height: 900 });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: ".local/screens/" + file + ".png",
    fullPage: true,
    animations: "disabled",
  });
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    file + " overflow",
  );
};
async function form(page, fields, submit = "Save changes") {
  const dialog = page.getByRole("dialog");
  for (const [key, v] of Object.entries(fields)) {
    if (typeof v === "boolean") await field(dialog, key).setChecked(v);
    else if (key === "resolution") await field(dialog, key).selectOption(v);
    else await field(dialog, key).fill(v);
  }
  await button(dialog, submit).click();
  await dialog.waitFor({ state: "hidden" });
}
async function open(login) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("dialog", (d) => d.accept());
  if (login) {
    await visit(p, "login");
    await field(p, "login").fill(login);
    await field(p, "password").fill(app.password);
    await button(p, "Sign in").click();
    await p.getByText(/Welcome back,/).waitFor();
  }
  return p;
}
try {
  await mkdir(".local/screens", { recursive: true });
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  const guest = await open();
  await guest.goto(app.origin);
  await guest.getByRole("heading", { name: /Take your idea/ }).waitFor();
  for (const w of [320, 390, 768, 1024, 1920, 2560])
    await view(guest, w, "welcome" + w);
  await button(guest, "Investor").click();
  await guest.getByRole("link", { name: "Join as an investor" }).click();
  assert.equal(await field(guest, "role").inputValue(), "investor");
  console.log("Verified responsive home and role registration");
  const [founder, investor, employee, admin] = await Promise.all(
    ["founder", "investor", "applicant", "admin"].map(open),
  );
  await visit(investor, "profile");
  await button(investor, "Edit investor profile").click();
  await form(investor, { publish: true });
  await visit(guest, "investors/investor");
  await txt(guest, "Ava Martin").waitFor();
  assert(!(await guest.locator("body").innerText()).includes("@example.test"));
  await visit(employee, "investors");
  await employee.locator(".investorCard").click();
  await employee.getByText("Contact investor").waitFor();
  console.log("Verified publication and member directory");
  await visit(investor, "workspace");
  await txt(investor, "Helio Labs").click();
  await button(investor, "Make an offer").click();
  await form(
    investor,
    { amount: "25000", equity: "8.5", body: "I can support your pilot." },
    "Send offer",
  );
  await visit(founder, "mine");
  await txt(founder, "I can support your pilot.").waitFor();
  await button(founder, "Discuss offer").click();
  await founder.getByText("Open chat", { exact: true }).waitFor();
  await button(founder, "Accept offer").click();
  await txt(founder, "Founder 91.5%").waitFor();
  await visit(investor, "wallet");
  await txt(investor.locator(".balance"), "$975,000").waitFor();
  await view(investor, 390, "mobileWallet");
  await button(investor, "My portfolio").click();
  await txt(investor, "8.5% equity").waitFor();
  console.log("Verified offer, founder conversation and wallet debit");
  await button(founder, "Invite").click();
  await form(founder, {
    email: "applicant@example.test",
    position: "Designer",
  });
  await visit(employee, "workspace");
  await button(employee, "Join team").click();
  await button(founder, "Pay salary").click();
  await form(founder, { amount: "3456.78" }, "Pay salary");
  await visit(employee, "wallet");
  await txt(employee.locator(".balance"), "$53,456.78").waitFor();
  await view(founder, 390, "mobileStartup");
  await view(founder, 1440, "myStartup");
  console.log("Verified invitation, membership and salary receipt");
  await visit(employee, "workspace");
  await txt(employee, "Helio Labs").click();
  await button(employee, "Report startup").click();
  await form(employee, { body: "Test report for moderation" }, "Submit report");
  await visit(admin, "admin");
  await button(admin, "Reports").click();
  await button(admin, "Review report").click();
  await form(
    admin,
    { resolution: "Suspend", reason: "Sample decision", amount: "100" },
    "Apply decision",
  );
  await button(founder, "Pay fine & restore").click();
  await txt(founder, "Startup suspended").waitFor({ state: "hidden" });
  await button(admin, "History").click();
  await txt(admin, "Paid").waitFor();
  await visit(founder, "wallet");
  await txt(founder.locator(".balance"), "$71,443.22").waitFor();
  console.log("Verified report, suspension, fine, restoration and ledger");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await app.stop();
}
