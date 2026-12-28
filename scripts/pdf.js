import { chromium } from "playwright";
import { printPages } from "./pages.js";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage();
  const url = process.env.MIRA_URL || "http://127.0.0.1:4173/";
  await page.goto(url + "plan.html");
  await page.emulateMedia({ media: "print" });
  await page.setContent(printPages(), { waitUntil: "load" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  const margins = await page.locator(".paper").evaluateAll((pages) =>
    pages.map((p) => {
      const foot = p.querySelector(".foot");
      return Math.round(
        foot.getBoundingClientRect().top - foot.previousElementSibling.getBoundingClientRect().bottom,
      );
    }),
  );
  console.log("Space above page footers", margins);
  mkdirSync("output/pdf", { recursive: true });
  await page.pdf({ path: "output/pdf/Mira.pdf", preferCSSPageSize: true, printBackground: true });
  if (margins.some((n) => n < 0)) process.exitCode = 1;
} finally {
  await browser.close();
}
