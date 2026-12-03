import fs from "node:fs";
const re = /https:\/\/www\.sap\.com\/[^"'\s>)]+/g;
const dirs = ["content/pages/mena/services-support", "content/pages/mena"];
const set = new Set();
for (const d of dirs) {
  for (const f of fs.readdirSync(d)) {
    if (!f.endsWith(".html")) continue;
    const t = fs.readFileSync(d + "/" + f, "utf8");
    let m; while ((m = re.exec(t))) set.add(m[0].replace(/&amp;/g, "&"));
  }
}
const media = [...set].filter((u) => /media_|\.(png|jpg|jpeg|svg|webp|gif|mp4)(\?|\/|$)/i.test(u));
fs.writeFileSync(process.env.TEMP + "/sap-media-urls.txt", media.join("\n"));
console.log("total sap.com urls", set.size, "media", media.length);
console.log(media.slice(0, 12).join("\n"));
