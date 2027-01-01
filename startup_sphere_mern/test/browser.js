import { chromium } from "playwright";
import { fixture } from "./harness.js";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const app = await fixture();
let browser;
const errors = [],
  overflow = [];
try {
  await mkdir(".local/screens", { recursive: true });
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  async function login(role) {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 900 },
    });
    page.setDefaultTimeout(6500);
    page.on("pageerror", (err) => {
      console.log(err.message);
      errors.push(err.message);
    });
    await page.goto(app.origin + "/#login");
    await page.getByLabel("Email or username").fill(role);
    await page.locator("input[name=password]").fill(app.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByText(/Welcome back,/).waitFor();
    return page;
  }
  const landing = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  landing.on("pageerror", (err) => {
    console.log(err.message);
    errors.push(err.message);
  });
  await landing.goto(app.origin);
  await landing
    .getByRole("heading", { name: /Take your idea/ })
    .waitFor({ timeout: 6000 });
  await landing.evaluate(() => document.fonts.ready);
  await landing.screenshot({ path: ".local/screens/landing.png" });
  await landing.setViewportSize({ width: 375, height: 800 });
  assert(
    await landing.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await landing.getByText("Mentor", { exact: true }).click();
  await landing
    .getByText("Review ideas", { exact: true })
    .waitFor({ timeout: 5000 });
  await landing.close();
  const pages = {};
  for (const role of ["founder", "mentor", "applicant", "investor", "admin"]) {
    const page = await login(role);
    pages[role] = page;
    const nav = await page
      .locator(".rail nav a")
      .evaluateAll((nodes) =>
        nodes.map((x) => [x.hash, x.childNodes[1].textContent]),
      );
    for (const width of [1366, 1920, 1024, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const [path, name] of [
        ...nav,
        ["#profile", "My profile"],
        ["#alerts", "Notifications"],
        ["#search", "Search"],
      ]) {
        await page.goto(app.origin + "/" + path);
        await page.waitForFunction(
          ([path, name]) =>
            location.hash === path &&
            document.querySelector(".crumb b")?.textContent === name &&
            document.querySelector(".content h1,.content h2,.content .panel"),
          [path, name],
        );
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            ),
        );
        await page.evaluate(() => document.fonts.ready);
        if (
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          )
        )
          overflow.push(role + " " + path + " " + width);
        if (
          path === "#home" ||
          (role === "founder" &&
            ["#messages", "#network", "#jobs"].includes(path))
        )
          await page.screenshot({
            path: ".local/screens/" + role + width + path.slice(1) + ".png",
          });
      }
    }
    console.log("Verified pages for", role, nav.length + 3);
  }
  const f = pages.founder,
    m = pages.mentor;
  for (const p of [f, m]) {
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.goto(app.origin + "/#messages");
    await p
      .locator(".room")
      .filter({ hasText: p === f ? "Eli Brooks" : "Maya Chen" })
      .click();
  }
  await f
    .getByLabel("Message", { exact: true })
    .fill("Have you seen this update?");
  await f.getByRole("button", { name: "Send", exact: true }).click();
  await m
    .getByRole("log")
    .getByText("Have you seen this update?", { exact: true })
    .waitFor();
  await f.goto(app.origin + "/#ideas");
  await f.getByText("New idea", { exact: true }).click();
  for (const key of [
    "title",
    "body",
    "industry",
    "problem",
    "solution",
    "audience",
  ])
    await f.locator("[name=" + key + "]").fill("Pilot proposal " + key);
  await f.getByText("Save changes").click();
  const idea = f
    .locator("section.panel")
    .filter({ hasText: "Pilot proposal title" });
  await idea.getByText("Submit for review").click();
  await idea.getByText("Submitted", { exact: true }).waitFor();
  await f.goto(app.origin + "/#network");
  await f.getByText("Accept & chat").click();
  await f.getByText("Private conversation").waitFor();
  await f.getByLabel("Change theme").click();
  await f.setViewportSize({ width: 375, height: 810 });
  await f.getByLabel("Open menu").click();
  await f.locator(".rail").getByText("Overview").click();
  await f.getByText(/Welcome back,/).waitFor();
  await f.screenshot({ path: ".local/screens/dark.png" });
  console.log(
    "Verified live chat, drafting, submission, collaboration and mobile menu",
  );
  assert.deepEqual(overflow, []);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await app.stop();
}
