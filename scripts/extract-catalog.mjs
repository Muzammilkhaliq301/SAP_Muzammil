import fs from 'node:fs';

function extract(file, urlPrefix) {
  const html = fs.readFileSync(file, 'utf8');
  const re = new RegExp(`<a href="(${urlPrefix}[^"?]+)[^"]*"[^>]*>[\\s\\S]{0,3000}?<h3[^>]*title="([^"]+)"`, 'g');
  const out = new Map();
  let m;
  while ((m = re.exec(html)) !== null) {
    if (!out.has(m[1])) out.set(m[1], { url: m[1], title: m[2].trim() });
  }
  return [...out.values()];
}

const certs = extract('public/captured/training/pages/learning/certifications.html', '/learning/certifications/');
const courses = extract('public/captured/training/pages/learning/courses.html', '/learning/courses/');
const journeys = extract('public/captured/training/pages/learning/learning-journeys.html', '/learning/learning-journeys/');

// Enrich the course catalog with real instructor-led course pages from the
// captured training site.
const courseDir = 'public/captured/training/pages/course';
let added = 0;
for (const name of fs.readdirSync(courseDir).sort()) {
  if (added >= 30) break;
  if (!name.endsWith('.html')) continue;
  const html = fs.readFileSync(`${courseDir}/${name}`, 'utf8');
  const t = html.match(/<title>([^<|]+)\| SAP Training<\/title>/);
  if (!t) continue;
  const title = t[1].trim();
  if (title.includes('404') || title.length < 8) continue;
  courses.push({ url: `/course/${name.replace(/\.html$/, '')}`, title });
  added++;
}

console.log('certs:', certs.length, '| courses:', courses.length, '| journeys:', journeys.length);
fs.writeFileSync('scripts/_catalog-data.json', JSON.stringify({ certifications: certs, courses, journeys }, null, 1));
console.log('sample course:', JSON.stringify(courses[0]));
console.log('sample cert:', JSON.stringify(certs[0]));
