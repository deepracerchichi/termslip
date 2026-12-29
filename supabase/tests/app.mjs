// Helpers that drive the running app the way a browser without JavaScript would.
export const env = process.env;
export const base = env.APP_URL.replace(/\/$/, "");
export let failed = 0;
export const check = (ok, label) => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};

export const get = (path, cookie = "") => fetch(base + path, { headers: { cookie }, redirect: "manual" });
const unescape = (s) => s.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&");

// Submits a server-rendered form the way a browser without JavaScript would.
// `name` picks the form by its data-form attribute. `viewer` fetches the page as someone
// else, to replay a form a user was never shown.
export async function submit(path, name, fields, cookie = "", viewer = cookie, saved = null) {
  const page = saved ?? (await (await get(path, viewer)).text());
  const html = page.match(new RegExp(`<form[^>]*data-form="${name}"[\\s\\S]*?</form>`))?.[0];
  if (!html) throw new Error(`No "${name}" form on ${path}`);
  const form = new FormData();
  for (const [tag] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = tag.match(/name="([^"]*)"/)?.[1];
    if (name) form.set(unescape(name), unescape(tag.match(/value="([^"]*)"/)?.[1] ?? ""));
  }
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return fetch(base + path, { method: "POST", body: form, headers: { cookie, origin: base }, redirect: "manual" });
}

export const jar = (response) =>
  response.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ");
export const sentAway = (response) => response.status >= 300 && response.headers.get("location")?.includes("/login");
