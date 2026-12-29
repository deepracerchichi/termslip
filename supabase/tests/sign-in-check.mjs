// Drives the real login form of a running app. Run `npm run build && npm start`, then:
// npm run check:sign-in
const env = process.env;
const base = env.APP_URL.replace(/\/$/, "");
let failed = 0;
const check = (ok, label) => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};

const get = (path, cookie = "") => fetch(base + path, { headers: { cookie }, redirect: "manual" });
const unescape = (s) => s.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&");

// Submits a server-rendered form the way a browser without JavaScript would.
async function submit(path, fields, cookie = "") {
  const html = await (await get(path, cookie)).text();
  const form = new FormData();
  for (const [tag] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = tag.match(/name="([^"]*)"/)?.[1];
    if (name) form.set(unescape(name), unescape(tag.match(/value="([^"]*)"/)?.[1] ?? ""));
  }
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return fetch(base + path, { method: "POST", body: form, headers: { cookie, origin: base }, redirect: "manual" });
}

const jar = (response) =>
  response.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ");
const sentAway = (response) => response.status >= 300 && response.headers.get("location")?.includes("/login");

check(sentAway(await get("/")), "a visitor is sent to the login page");
check(sentAway(await get("/", "sb-fake-auth-token=base64-forged")), "a forged cookie is refused");

const wrong = await submit("/login", { email: env.SEED_SALESPERSON_EMAIL, password: "not-the-password" });
check((await wrong.text()).includes("Email or password is incorrect"), "a wrong password is refused");

for (const [prefix, label] of [["SEED_SALESPERSON", "Salesperson"], ["SEED_DIRECTOR", "Sales Director"]]) {
  const login = await submit("/login", { email: env[`${prefix}_EMAIL`], password: env[`${prefix}_PASSWORD`] });
  const cookie = jar(login);
  const flags = login.headers.getSetCookie().filter((c) => c.includes("auth-token="));
  check(login.status === 303 && cookie !== "", `${label} can sign in`);
  check(flags.length > 0 && flags.every((c) => /httponly/i.test(c)), `${label} session cookie is HttpOnly`);
  const home = await get("/", cookie);
  const html = (await home.text()).replaceAll("<!-- -->", "");
  check(home.status === 200 && html.includes(`· ${label}`), `${label} sees their own view`);
  const out = await submit("/", {}, cookie);
  check(sentAway(out), `${label} can sign out`);
  check(sentAway(await get("/", cookie)), `${label} old cookie stops working after sign-out`);
}
process.exitCode = failed ? 1 : 0;
