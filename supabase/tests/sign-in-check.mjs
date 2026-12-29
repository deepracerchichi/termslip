// Drives the real login form of a running app. Run `npm run build && npm start`, then:
// npm run check:sign-in
import { check, env, failed, get, jar, sentAway, submit } from "./app.mjs";

check(sentAway(await get("/")), "a visitor is sent to the login page");
check(sentAway(await get("/", "sb-fake-auth-token=base64-forged")), "a forged cookie is refused");

const wrong = await submit("/login", "signin", { email: env.SEED_SALESPERSON_EMAIL, password: "not-the-password" });
check((await wrong.text()).includes("Email or password is incorrect"), "a wrong password is refused");

for (const [prefix, label] of [["SEED_SALESPERSON", "Salesperson"], ["SEED_DIRECTOR", "Sales Director"]]) {
  const login = await submit("/login", "signin", { email: env[`${prefix}_EMAIL`], password: env[`${prefix}_PASSWORD`] });
  const cookie = jar(login);
  const flags = login.headers.getSetCookie().filter((c) => c.includes("auth-token="));
  check(login.status === 303 && cookie !== "", `${label} can sign in`);
  check(flags.length > 0 && flags.every((c) => /httponly/i.test(c)), `${label} session cookie is HttpOnly`);
  const home = await get("/", cookie);
  const html = (await home.text()).replaceAll("<!-- -->", "");
  check(home.status === 200 && html.includes(`· ${label}`), `${label} sees their own view`);
  const out = await submit("/", "signout", {}, cookie);
  check(sentAway(out), `${label} can sign out`);
  check(sentAway(await get("/", cookie)), `${label} old cookie stops working after sign-out`);
}
process.exitCode = failed ? 1 : 0;
