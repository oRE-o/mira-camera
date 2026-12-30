// Isolated inputs only. The production site and APK contain no example portraits.
import { basename } from "node:path";

export async function testMedia(page) {
  await page.route("**/assets/*.webp", (route) => {
    const name = basename(new URL(route.request().url()).pathname);
    return route.fulfill({ path: "tests/fixtures/" + name, contentType: "image/webp" });
  });
}

export async function chooseFile(page, name = "rose") {
  await page.setInputFiles("#photoFile", "tests/fixtures/" + name + ".webp");
  await page.waitForSelector('body[data-page="studio"][data-sample="-1"] #preview');
}
