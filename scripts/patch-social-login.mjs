// Fix for @capgo/capacitor-social-login (Android): Google's GetGoogleIdOption defaults to
// "only accounts already used with this app". The plugin only ever sets the filter to true,
// so filterByAuthorizedAccounts: false was ignored and the account sheet hid other accounts.
// Runs after npm install (see "postinstall" in package.json). Safe to run more than once.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const file = "node_modules/@capgo/capacitor-social-login/android/src/main/java/ee/forgr/capacitor/social/login/GoogleProvider.java";
if (!existsSync(file)) process.exit(0);
const src = readFileSync(file, "utf8");
const before = /if \(filterByAuthorizedAccounts\) \{\s*googleIdOptionBuilder\.setFilterByAuthorizedAccounts\(true\);\s*\}/;
const after = "googleIdOptionBuilder.setFilterByAuthorizedAccounts(filterByAuthorizedAccounts); // patched by Wanderlap";
if (src.includes(after)) process.exit(0);
if (!before.test(src)) {
  console.warn("patch-social-login: code not found (plugin changed?) — check the account picker.");
  process.exit(0);
}
writeFileSync(file, src.replace(before, after));
console.log("patch-social-login: Google account sheet now lists every account on the phone.");
