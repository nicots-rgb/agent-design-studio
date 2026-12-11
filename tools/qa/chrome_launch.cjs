// chrome_launch.cjs: start headless Chrome for a check or a capture WITHOUT making Windows count a failed sign-in.
//
// Why (measured on Windows 11): the installed Chrome, started on a brand-new profile, asks Windows once whether the
// signed-in account has a blank password (it calls LogonUser with an empty password within half a second of starting).
// Windows records that as a bad password for the account. puppeteer.launch() with no userDataDir makes a new temporary
// profile every time, so every worker of every check counted as one bad password; ten inside ten minutes lock the
// account, causing Windows account lockouts during parallel headless runs.
// Chrome caches the answer in the profile's "Local State" (password_manager.os_password_blank and
// os_password_last_changed: Windows' password-change time plus one second, in microseconds since 1601, as a string)
// and asks again only when the password changed after that time.
// Measured on 11-30 with the account's BadPasswordAttempts counter: new profile +1 per launch; reused profile 0.
//
// What this does: every launch leases a slot folder under .chrome-profiles, empties it, and writes a "Local State"
// that holds only the cached answer. So each run is as clean as a new profile (no cookies, cache or storage carried
// over) and costs no sign-in attempt. Hardened the same day on a second Windows 11 PC; the rules are those of chrome_profile.py (the
// Python twin, same slots, lock files and seeds):
// - The browser is only started on a profile holding a CURRENT answer, checked first against Windows' own
//   password-change time (ADSI PasswordAge, the NetUserGetInfo value the browser itself reads: a query, not a sign-in).
//   Sources: the seed (seed.json / seed-msedge.json, this root then the standard root), then the user's regular Chrome
//   or Edge "Local State" (read only; only those two fields, only when current).
// - First use or after a password change (no current answer anywhere): one worker per Windows account and browser takes
//   the first-use lock and makes the one start that pays the check; the others wait for the answer it saves. If that
//   start gives no answer, no further unprepared start for 15 minutes: launch() rejects instead.
// - Slots are leased by holding the slot's .lease open with no sharing (libuv's UV_FS_O_EXLOCK); Windows closes it when
//   the holder dies, so a crashed worker's slot frees itself. A slot where a browser still runs (its "lockfile" cannot
//   be removed) is never handed out.
// - launch(puppeteer, { userDataDir }) prepares that folder instead of passing it through: never the user's regular
//   profile, never one a browser runs on; a missing or old answer is written into its Local State (the rest is kept).
// - Nothing ever falls back to an unprepared start: if preparation fails, launch() rejects.
//
// Use:   const { launch } = require("<STUDIO_ROOT>/tools/qa/chrome_launch.cjs");
//        const browser = await launch(puppeteer, { executablePath: CHROME, headless: true, args: [...] });
// Never call puppeteer.launch() directly with the installed Chrome. chrome-headless-shell (what `hyperframes render`
// uses) does not make the check and needs none of this.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const ROOT = process.env.STUDIO_CHROME_PROFILES || path.join(os.homedir(), "video-toolkit", ".chrome-profiles");
const HOME_ROOT = path.join(os.homedir(), "video-toolkit", ".chrome-profiles");   // also holds the first-use lock
const MAX_SLOTS = 64;
const EXLOCK = 0x10000000;                         // libuv UV_FS_O_EXLOCK (Windows): open with share mode 0
const REGULAR = { chrome: ["Google", "Chrome"], msedge: ["Microsoft", "Edge"] };
const LC = "os_password_last_changed";
// Timings, and the one outside query, live on T so that the tests can replace them.
const T = { FIRST_USE_WAIT: 180e3, PROBE_WAIT: 60e3, PROBE_COOLDOWN: 15 * 60e3, POLL: 250 };
const seedName = (family) => (family === "chrome" ? "seed.json" : "seed-" + family + ".json");
const familyOf = (opts) => { const e = String((opts && opts.executablePath) || "").toLowerCase(); return /msedge\.exe$/.test(e) || /^msedge/.test(String((opts && opts.channel) || "")) ? "msedge" : "chrome"; };
// The installed Chrome or Edge (the builds that make the check), or a launch that does not say which. Any other build
// (chrome-headless-shell, Chrome for Testing) still gets a clean slot, but never the first-use lock or its refusal.
const makesCheck = (opts) => { const e = String((opts && opts.executablePath) || ""); return !e || /google[\\/]+chrome[^\\/]*[\\/]+application[\\/]+chrome\.exe$|msedge\.exe$/i.test(e) || /^(chrome|msedge)/.test(String((opts && opts.channel) || "")); };
const held = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } }
// Atomic: a reader never sees half a file. -> true when written.
function writeJson(f, obj) {
  const tmp = f + "." + process.pid + "." + Math.random().toString(36).slice(2) + ".tmp";
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(obj)); } catch (e) { return false; }
  for (let i = 0; i < 10; i++) { try { fs.renameSync(tmp, f); return true; } catch (e) { sleepSync(50); } }   // a reader has it open this instant
  try { fs.unlinkSync(tmp); } catch (e) {}
  return false;
}
function norm(pm) {
  if (!pm || typeof pm !== "object" || pm[LC] === undefined) return null;
  return { os_password_blank: !!pm.os_password_blank, [LC]: String(pm[LC]) };
}
function pmOf(dir) { const j = readJson(path.join(dir, "Local State")); return norm(j && j.password_manager); }

// ------------------------------------------------------------------ is an answer current?
let changed = { at: 0, val: null };
// When this account's Windows password last changed, in the browser's unit (BigInt microseconds since 1601), or null.
T.windowsChangedUs = function () {
  if (process.platform !== "win32") return null;
  if (Date.now() - changed.at < 30e3) return changed.val;
  let val = null;
  try {
    const ps = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const r = cp.spawnSync(ps, ["-NoProfile", "-NonInteractive", "-Command",
      "$u = [ADSI]('WinNT://./' + [Environment]::UserName + ',user'); [int64]$u.PasswordAge.Value"],
      { encoding: "utf8", timeout: 20000, windowsHide: true });
    const m = /^\s*(\d+)\s*$/.exec(r.stdout || "");
    if (r.status === 0 && m) val = (BigInt(Date.now()) + 11644473600000n) * 1000n - BigInt(m[1]) * 1000000n;
  } catch (e) { val = null; }
  changed = { at: Date.now(), val };
  return val;
};
// Whether the browser would take this answer without asking Windows. If Windows cannot be asked, any answer is taken.
function fresh(pm) {
  if (!pm) return false;
  const now = T.windowsChangedUs();
  if (now === null || now === undefined) return true;
  try { return BigInt(pm[LC]) >= BigInt(now); } catch (e) { return false; }
}
const roots = () => (path.resolve(ROOT).toLowerCase() === path.resolve(HOME_ROOT).toLowerCase() ? [ROOT] : [ROOT, HOME_ROOT]);
function seedRaw(family) { for (const r of roots()) { const s = norm(readJson(path.join(r, seedName(family)))); if (s) return s; } return null; }
// A current answer from a seed file: this root's, else the standard root's (a temporary root starts seeded).
function seed(family) { for (const r of roots()) { const s = norm(readJson(path.join(r, seedName(family)))); if (s && fresh(s)) return s; } return null; }
function saveSeed(family, pm) { for (const r of roots()) writeJson(path.join(r, seedName(family)), pm); }
// The answer the user's regular Chrome or Edge has cached for this account, if current. Read only; two fields only.
function regularAnswer(family) {
  if (T.windowsChangedUs() === null || !REGULAR[family] || !process.env.LOCALAPPDATA) return null;
  const j = readJson(path.join(process.env.LOCALAPPDATA, ...REGULAR[family], "User Data", "Local State"));
  const pm = norm(j && j.password_manager);
  return fresh(pm) ? pm : null;
}
// Keep the seed current from a browser that ran on dir (the first start, or after a Windows password change).
function refreshSeed(dir, family) {
  const pm = pmOf(dir);
  if (!pm || !fresh(pm)) return;
  const cur = seedRaw(family);
  if (cur && fresh(cur) && BigInt(pm[LC]) <= BigInt(cur[LC]) + 2000000n) return;   // current already (times jitter by a second)
  saveSeed(family, pm);
}

// ------------------------------------------------------------------ locks that free themselves when the holder dies
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } }
// -> a held lock file ({ prior, stamp(), close() }), or null while someone else holds it.
function hold(file) {
  let fd, prior = "";
  if (process.platform === "win32") {
    try { fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_CREAT | EXLOCK); }
    catch (e) { if (["EBUSY", "EPERM", "EACCES"].includes(e.code)) return null; throw e; }
    const buf = Buffer.alloc(256); let n = 0; try { n = fs.readSync(fd, buf, 0, 256, 0); } catch (e) {}
    prior = buf.toString("utf8", 0, n).trim();
  } else {
    // Elsewhere (not the machines this is for) Node has no file lock: the holder's pid, best effort.
    try { prior = fs.readFileSync(file, "utf8").trim(); } catch (e) {}
    const pid = parseInt(prior.replace(/^v2\s+/, ""), 10);
    if (pid && pid !== process.pid && alive(pid)) return null;
    fd = fs.openSync(file, "w");
  }
  const h = {
    prior,
    stamp() { fs.ftruncateSync(fd, 0); fs.writeSync(fd, "v2 " + process.pid, 0); },
    close() { if (fd === null) return; try { fs.ftruncateSync(fd, 0); } catch (e) {} try { fs.closeSync(fd); } catch (e) {} fd = null; held.delete(h); },
  };
  held.add(h);
  return h;
}
// A lease written by the first version (a bare pid, no open handle) is honoured while that process lives.
function oldLeaseAlive(prior) { if (!prior || /^v2/.test(prior)) return false; const pid = parseInt(prior, 10); return pid > 0 && alive(pid); }
// A browser running on dir holds its "lockfile" open; it cannot be removed while it does.
function browserRunning(dir) { try { fs.unlinkSync(path.join(dir, "lockfile")); return false; } catch (e) { return e.code !== "ENOENT"; } }

// ------------------------------------------------------------------ first use
class Probe {
  constructor(family, h, marker, prev) { Object.assign(this, { family, h, marker, prev, timer: null }); }
  tryDir(dir) {
    const pm = pmOf(dir);
    if (!pm || !fresh(pm)) return false;
    saveSeed(this.family, pm);
    writeJson(this.marker, { started: Date.now() / 1000, answered: Date.now() / 1000, pid: process.pid });
    return true;
  }
  // Save the answer as soon as the browser writes it, and let the waiting workers go.
  watch(dir) {
    const end = Date.now() + T.PROBE_WAIT;
    this.timer = setInterval(() => {
      if (!this.h) return clearInterval(this.timer);
      if (this.tryDir(dir)) return this.letGo();
      if (Date.now() > end) clearInterval(this.timer);
    }, T.POLL);
    if (this.timer.unref) this.timer.unref();
  }
  finish(dir) { if (!this.h) return; if (dir) { try { this.tryDir(dir); } catch (e) {} } this.letGo(); }
  // No browser was started after all: put the first-use record back as it was.
  abandon() { if (!this.h) return; if (this.prev) writeJson(this.marker, this.prev); else { try { fs.unlinkSync(this.marker); } catch (e) {} } this.letGo(); }
  letGo() { if (this.timer) clearInterval(this.timer); const h = this.h; this.h = null; if (h) h.close(); }
}

// -> { pm } with a current answer, or { pm: null, probe } when there is none anywhere: then this caller holds the
// first-use lock and may make the one start that pays the check. Rejects rather than make a second unprepared start.
async function ready(family) {
  let pm = seed(family);
  if (pm) return { pm, probe: null };
  fs.mkdirSync(HOME_ROOT, { recursive: true });
  const end = Date.now() + T.FIRST_USE_WAIT;
  let h;
  while (!(h = hold(path.join(HOME_ROOT, "first-use-" + family + ".lock")))) {
    if ((pm = seed(family))) return { pm, probe: null };
    if (Date.now() > end) throw new Error("chrome_launch: waited " + T.FIRST_USE_WAIT / 1000 + "s for another worker's first " + family + " start to save the cached answer; not starting the browser on an unprepared profile");
    await sleep(T.POLL);
  }
  const marker = path.join(HOME_ROOT, "first-use-" + family + ".json");
  let prev;
  try {
    h.stamp();
    pm = seed(family) || regularAnswer(family);
    if (pm) { saveSeed(family, pm); h.close(); return { pm, probe: null }; }
    prev = readJson(marker);
    if (prev && typeof prev === "object" && !prev.answered) {
      const since = Date.now() / 1000 - Number(prev.started || 0);
      if (since >= 0 && since < T.PROBE_COOLDOWN / 1000)
        throw new Error("chrome_launch: a first " + family + " start " + Math.round(since / 60) + " min ago gave no cached answer; no other start on an unprepared profile until " + T.PROBE_COOLDOWN / 60e3 + " min have passed (each costs a failed Windows sign-in). Record: " + marker);
    }
    if (!writeJson(marker, { started: Date.now() / 1000, pid: process.pid })) throw new Error("chrome_launch: could not record the first " + family + " start in " + marker + "; not starting it");
  } catch (e) { h.close(); throw e; }
  return { pm: null, probe: new Probe(family, h, marker, prev && typeof prev === "object" ? prev : null) };
}

// ------------------------------------------------------------------ slots
// Empty the slot (all but its .lease) and leave only the cached answer: as clean as a new profile.
function prepare(dir, family, pm) {
  for (const name of fs.readdirSync(dir)) { if (name === ".lease") continue; fs.rmSync(path.join(dir, name), { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }); }
  if (pm) fs.writeFileSync(path.join(dir, "Local State"), JSON.stringify({ password_manager: pm }));
  fs.writeFileSync(path.join(dir, ".family"), family);
}

function lease(skip, family, pm) {
  fs.mkdirSync(ROOT, { recursive: true });
  for (let i = 0; i < MAX_SLOTS; i++) {
    const dir = path.join(ROOT, "slot-" + String(i).padStart(2, "0"));
    if (skip && skip.has(dir)) continue;
    fs.mkdirSync(dir, { recursive: true });
    const h = hold(path.join(dir, ".lease"));
    if (!h) continue;                                                   // leased by a live worker
    if (oldLeaseAlive(h.prior) || browserRunning(dir)) { h.close(); continue; }   // the first version's live lease, or a browser still on it
    try { h.stamp(); prepare(dir, family, pm); return { dir, hold: h, family }; }
    catch (e) { h.close(); }                                            // files still held by an orphan browser: next slot
  }
  throw new Error("chrome_launch: no free profile slot in " + ROOT);
}

function release(l) { try { refreshSeed(l.dir, l.family); } catch (e) {} l.hold.close(); }

// ------------------------------------------------------------------ a folder of the caller's own
// The caller's folder, refused if it is (inside) the user's regular browser profile or a browser runs on it.
function ownDir(d) {
  const dir = path.resolve(String(d));
  if (process.env.LOCALAPPDATA) {
    const rel = path.relative(path.resolve(process.env.LOCALAPPDATA), dir).toLowerCase();
    if (rel && !rel.startsWith("..") && !path.isAbsolute(rel) && /^(google|microsoft[\\/]+edge[^\\/]*)([\\/]|$)/.test(rel))
      throw new Error("chrome_launch: " + dir + " is the user's regular browser profile; automation never runs on it");
  }
  fs.mkdirSync(dir, { recursive: true });
  if (browserRunning(dir)) throw new Error("chrome_launch: a browser is already running on " + dir);
  return dir;
}
// Write the answer into dir's Local State, keeping everything else in it.
function putAnswer(dir, pm) {
  const ls = path.join(dir, "Local State");
  let j = {};
  if (fs.existsSync(ls)) { j = readJson(ls); if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("chrome_launch: " + ls + " is not readable JSON; not touching it"); }
  if (!j.password_manager || typeof j.password_manager !== "object") j.password_manager = {};
  Object.assign(j.password_manager, pm);
  if (!writeJson(ls, j)) throw new Error("chrome_launch: could not write the cached answer into " + ls);
}
// The same rule as chrome_profile.py's prepared_dir(): -> { dir, probe }.
async function prepareDir(userDataDir, family, checks = true) {
  const dir = ownDir(userDataDir);
  if (fresh(pmOf(dir))) return { dir, probe: null };
  const { pm, probe } = checks ? await ready(family) : { pm: seed(family), probe: null };
  if (pm) putAnswer(dir, pm);
  return { dir, probe };
}

function wire(b, fin) {
  let done = false; const once = () => { if (!done) { done = true; fin(); } };
  const close = b.close.bind(b);
  b.close = async (...a) => { try { return await close(...a); } finally { once(); } };
  b.on("disconnected", once);
}

async function launch(puppeteer, opts) {
  opts = opts || {};
  const family = familyOf(opts), checks = makesCheck(opts);
  if (opts.userDataDir) {                                                // the caller's own folder: prepared, not passed through
    const { dir, probe } = await prepareDir(opts.userDataDir, family, checks);
    let b;
    try { b = await puppeteer.launch(Object.assign({}, opts, { userDataDir: dir })); }
    catch (e) { if (probe) probe.finish(dir); throw e; }
    if (probe) probe.watch(dir);
    wire(b, () => { if (probe) probe.finish(dir); try { refreshSeed(dir, family); } catch (e) {} });
    b.__profileDir = dir;
    return b;
  }
  const skip = new Set();
  for (let attempt = 0; ; attempt++) {
    const { pm, probe } = checks ? await ready(family) : { pm: seed(family), probe: null };
    let l;
    try { l = lease(skip, family, pm); } catch (e) { if (probe) probe.abandon(); throw e; }
    let b;
    try { b = await puppeteer.launch(Object.assign({}, opts, { userDataDir: l.dir })); }
    catch (e) {
      if (probe) probe.finish(l.dir);                                     // it may have paid the check: the record stays
      release(l);
      if (!probe && attempt < 4 && /already running|userDataDir|SingletonLock|lockfile/i.test(String(e && e.message))) { skip.add(l.dir); continue; }
      throw e;
    }
    if (probe) probe.watch(l.dir);
    wire(b, () => { if (probe) probe.finish(l.dir); release(l); });
    b.__profileDir = l.dir;
    return b;
  }
}

process.on("exit", () => { for (const h of [...held]) h.close(); });

Object.assign(T, { ROOT, HOME_ROOT, lease, release, ready, prepareDir, hold, seed, fresh, regularAnswer, pmOf });
module.exports = { launch, ROOT, _t: T };
