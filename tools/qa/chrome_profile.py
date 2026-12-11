"""chrome_profile.py: start the installed Chrome or Edge from Python WITHOUT making Windows count a failed sign-in.
The Python twin of chrome_launch.cjs (same slots, lock files, seeds and rules). First version 2026-11-30 (Windows 11 workstation);
hardened the same day on a second Windows 11 PC (first use, stale answers, leasing, crashes, your own folder: see "The rules").

Why: Google Chrome and Microsoft Edge, started on a brand-new profile, ask Windows once whether the signed-in account
has a blank password. Windows records a failed sign-in; ten in ten minutes lock the account. Any automation that
starts them on a temporary profile pays one attempt per launch. Measured on Windows 11 with the account's
BadPasswordAttempts counter:
    installed Chrome, new profile (puppeteer, Playwright channel/executable_path, or the chrome.exe command)   +1
    installed Edge, new profile (Playwright channel="msedge")                                                 +1
    Playwright's own Chromium and its headless shell; HyperFrames' chrome-headless-shell                       0
    Chrome or Edge on a profile that already holds the cached answer                                           0
The answer is cached in the profile's "Local State": password_manager.os_password_blank and
password_manager.os_password_last_changed (Windows' password-change time plus one second, in microseconds since 1601,
as a string; checked on a second Windows 11 PC against NetUserGetInfo). The browser asks Windows again only when the password changed
after that time.

Three ways to use it.

1. Playwright (sync API), one line changed:
       import sys; sys.path.insert(0, r"<STUDIO_ROOT>\\tools\\qa")
       from chrome_profile import launch
       browser = launch(p.chromium, channel="msedge", headless=True)      # was: p.chromium.launch(channel="msedge", headless=True)
       page = browser.new_page(viewport={"width": 1600, "height": 900})   # or browser.new_context(...).new_page()
       ...
       browser.close()
   launch() returns a small stand-in for Browser: new_page(), new_context(), close(), contexts, version. Each context is
   its own browser process on its own clean slot (Playwright only allows a chosen profile through a persistent
   context). For a browser that does not make the check (Playwright's own builds) it simply calls the normal launch.

2. Anything else (the chrome.exe command, selenium, a subprocess):
       from chrome_profile import lease
       with lease("chrome") as profile_dir:          # or lease("msedge")
           subprocess.run([CHROME, "--headless", f"--user-data-dir={profile_dir}", ...])

3. A profile folder of your own (kept between runs):
       from chrome_profile import prepared_dir
       with prepared_dir(r"C:\\work\\edge-profile", "msedge") as d:
           ctx = p.chromium.launch_persistent_context(d, channel="msedge", headless=True)

The rules (chrome_launch.cjs follows the same ones):
- A browser is only started on a profile holding a CURRENT answer: its time is checked against Windows' own
  password-change time (NetUserGetInfo: a query, not a sign-in). Where the answer comes from, in order: the seed
  (seed.json / seed-msedge.json in this root, then in the standard root), then the user's regular Chrome or Edge
  "Local State" (read only; only those two fields are taken, and only when current).
- First use, or after a Windows password change (no current answer anywhere): one worker per Windows account and
  browser takes the first-use lock and makes the one start that pays the check; the others wait for the answer it
  saves. If that start gives no answer, no further unprepared start is made for 15 minutes: callers raise instead.
- Slots are leased by holding the slot's .lease file open so that nobody else can open it. Windows closes it when the
  holder dies, so a crashed worker's slot frees itself. A slot where a browser still runs (its "lockfile" cannot be
  removed) is never handed out.
- Your own folder: never the user's regular browser profile, never one a browser is running on; a missing answer is
  written into its Local State (other settings kept). Nothing ever falls back to an unprepared start: it raises.
- Every lease empties its slot and writes only the cached answer, so a run starts as clean as a new profile.
"""
import contextlib, json, os, re, shutil, threading, time
from pathlib import Path

ROOT = Path(os.environ.get("STUDIO_CHROME_PROFILES") or (Path.home() / "video-toolkit" / ".chrome-profiles"))
HOME_ROOT = Path.home() / "video-toolkit" / ".chrome-profiles"   # the standard root; also holds the first-use lock
MAX_SLOTS = 64
FIRST_USE_WAIT = 180          # seconds a worker waits for another worker's first start to save the answer
PROBE_WAIT = 60               # seconds the first start is watched for its answer (after that: when it closes)
PROBE_COOLDOWN = 15 * 60      # after a first start that gave no answer, no other unprepared start for this long
REGULAR = {"chrome": ("Google", "Chrome"), "msedge": ("Microsoft", "Edge")}
LC = "os_password_last_changed"
_EPOCH_1601_US = 11644473600 * 1_000_000


def _seed_name(family):
    return "seed.json" if family == "chrome" else f"seed-{family}.json"


def _seed_path(family):
    return ROOT / _seed_name(family)


def _read_json(p):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return None


def _write_json(p, obj):
    """Atomic (a reader never sees half a file). -> True when written."""
    p = Path(p)
    try:
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(f"{p.name}.{os.getpid()}.{threading.get_ident()}.tmp")
        tmp.write_text(json.dumps(obj), encoding="utf-8")
    except OSError:
        return False
    for _ in range(10):
        try:
            os.replace(tmp, p)
            return True
        except OSError:                                   # a reader has it open this instant
            time.sleep(0.05)
    with contextlib.suppress(OSError):
        tmp.unlink()
    return False


def _norm(pm):
    if not isinstance(pm, dict) or LC not in pm:
        return None
    return {"os_password_blank": bool(pm.get("os_password_blank")), LC: str(pm[LC])}


def _pm_of(d):
    """The cached answer in a profile folder's Local State (only the two fields), or None."""
    j = _read_json(Path(d) / "Local State")
    return _norm(j.get("password_manager")) if isinstance(j, dict) else None


# ------------------------------------------------------------------ is an answer current?

_changed = [0.0, None]


def _windows_changed_us():
    """When this account's Windows password last changed, in the browser's unit (microseconds since 1601): the same
    NetUserGetInfo query the browser makes before deciding whether to ask. A query, not a sign-in. None if unknown."""
    if os.name != "nt":
        return None
    if time.time() - _changed[0] < 30:
        return _changed[1]
    val = None
    try:
        import ctypes
        from ctypes import wintypes as wt

        class UI1(ctypes.Structure):
            _fields_ = [("name", wt.LPWSTR), ("password", wt.LPWSTR), ("password_age", wt.DWORD), ("priv", wt.DWORD),
                        ("home_dir", wt.LPWSTR), ("comment", wt.LPWSTR), ("flags", wt.DWORD), ("script_path", wt.LPWSTR)]

        n, name = wt.DWORD(257), ctypes.create_unicode_buffer(257)
        if ctypes.windll.advapi32.GetUserNameW(name, ctypes.byref(n)):
            buf = ctypes.POINTER(UI1)()
            if ctypes.windll.netapi32.NetUserGetInfo(None, name.value, 1, ctypes.byref(buf)) == 0:
                age = int(buf.contents.password_age)
                ctypes.windll.netapi32.NetApiBufferFree(buf)
                val = time.time_ns() // 1000 + _EPOCH_1601_US - age * 1_000_000
    except Exception:
        val = None
    _changed[:] = [time.time(), val]
    return val


def _fresh(pm):
    """Whether the browser would take this answer without asking Windows: its time is not older than the password's
    last change. If Windows cannot be asked, any answer is taken (the first version's rule)."""
    if not pm:
        return False
    now = _windows_changed_us()
    if now is None:
        return True
    try:
        return int(pm[LC]) >= now
    except (KeyError, TypeError, ValueError):
        return False


def _roots():
    same = os.path.normcase(os.path.abspath(ROOT)) == os.path.normcase(os.path.abspath(HOME_ROOT))
    return [ROOT] if same else [ROOT, HOME_ROOT]


def _seed_raw(family):
    for r in _roots():
        pm = _norm(_read_json(r / _seed_name(family)))
        if pm:
            return pm
    return None


def _seed(family):
    """A current answer from a seed file: this root's, else the standard root's (a temporary root starts seeded)."""
    for r in _roots():
        pm = _norm(_read_json(r / _seed_name(family)))
        if pm and _fresh(pm):
            return pm
    return None


def _save_seed(family, pm):
    for r in _roots():
        _write_json(r / _seed_name(family), pm)


def _regular_answer(family):
    """The answer the user's regular Chrome or Edge has cached for this account, if it is current. Read only; the two
    fields and nothing else. Not used when Windows cannot be asked (it could not be checked)."""
    if _windows_changed_us() is None or family not in REGULAR or not os.environ.get("LOCALAPPDATA"):
        return None
    j = _read_json(Path(os.environ["LOCALAPPDATA"], *REGULAR[family], "User Data", "Local State"))
    pm = _norm(j.get("password_manager")) if isinstance(j, dict) else None
    return pm if _fresh(pm) else None


def _refresh_seed(d, family):
    """Keep the seed current from a browser that ran on d (the first start, or after a Windows password change)."""
    pm = _pm_of(d)
    if not pm or not _fresh(pm):
        return
    cur = _seed_raw(family)
    if cur and _fresh(cur) and int(pm[LC]) <= int(cur[LC]) + 2_000_000:
        return                                            # the seed is current already (times jitter by a second)
    _save_seed(family, pm)


# ------------------------------------------------------------------ locks that free themselves when the holder dies

_k32 = None


def _win_open_exclusive(path):
    """Open (create) path so that no other handle can write it; Windows closes it if this process dies. -> fd or None."""
    global _k32
    import ctypes, msvcrt
    from ctypes import wintypes as wt
    if _k32 is None:
        k = ctypes.WinDLL("kernel32", use_last_error=True)
        k.CreateFileW.restype = wt.HANDLE
        k.CreateFileW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD, ctypes.c_void_p, wt.DWORD, wt.DWORD, wt.HANDLE]
        _k32 = k
    # GENERIC_READ|GENERIC_WRITE, FILE_SHARE_READ only (the first version can still read who holds it), OPEN_ALWAYS
    h = _k32.CreateFileW(str(path), 0xC0000000, 0x1, None, 4, 0x80, None)
    if h is None or h == wt.HANDLE(-1).value:
        err = ctypes.get_last_error()
        if err in (5, 32, 33):                            # access denied (being deleted), sharing or lock violation
            return None
        raise ctypes.WinError(err)
    return msvcrt.open_osfhandle(h, os.O_RDWR)


class _Hold:
    """A lock file held open. `prior` is what the last holder wrote ("v2 <pid>", or a bare pid from the first version)."""

    def __init__(self, fd, prior):
        self.fd, self.prior = fd, prior

    def stamp(self):
        os.lseek(self.fd, 0, 0)
        os.ftruncate(self.fd, 0)
        os.write(self.fd, f"v2 {os.getpid()}".encode())

    def close(self):
        fd, self.fd = self.fd, None
        if fd is not None:
            with contextlib.suppress(OSError):
                os.ftruncate(fd, 0)
            with contextlib.suppress(OSError):
                os.close(fd)


def _hold(path):
    """-> _Hold, or None while someone else holds it."""
    if os.name == "nt":
        fd = _win_open_exclusive(path)
        if fd is None:
            return None
    else:                                                 # elsewhere (not the machines this is for): an flock
        import fcntl
        fd = os.open(str(path), os.O_RDWR | os.O_CREAT, 0o644)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            os.close(fd)
            return None
    try:
        prior = os.read(fd, 256).decode("utf-8", "replace").strip()
    except OSError:
        prior = ""
    return _Hold(fd, prior)


def _alive(pid):
    if os.name != "nt":
        try:
            os.kill(pid, 0); return True
        except ProcessLookupError:
            return False
        except PermissionError:
            return True
    import ctypes
    from ctypes import wintypes as wt
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.OpenProcess.restype = wt.HANDLE
    k.OpenProcess.argtypes = [wt.DWORD, wt.BOOL, wt.DWORD]
    k.GetExitCodeProcess.argtypes = [wt.HANDLE, ctypes.POINTER(wt.DWORD)]
    k.CloseHandle.argtypes = [wt.HANDLE]
    h = k.OpenProcess(0x1000, False, int(pid))            # PROCESS_QUERY_LIMITED_INFORMATION; never os.kill on Windows
    if not h:
        return ctypes.get_last_error() == 5               # access denied: it exists
    code = wt.DWORD()
    ok = k.GetExitCodeProcess(h, ctypes.byref(code))
    k.CloseHandle(h)
    return bool(ok) and code.value == 259                 # STILL_ACTIVE


def _old_lease_alive(prior):
    """A lease written by the first version (a bare pid, no open handle) is honoured while that process lives."""
    if not prior or prior.startswith("v2"):
        return False
    try:
        pid = int(prior)
    except ValueError:
        return False
    return pid > 0 and _alive(pid)


def _browser_running(d):
    """A browser running on folder d holds its "lockfile" open; it cannot be removed while it does."""
    lf = Path(d) / "lockfile"
    try:
        lf.unlink()
    except FileNotFoundError:
        return False
    except OSError:
        return True
    return False


# ------------------------------------------------------------------ first use

class _Probe:
    """The first-use lock for one browser, held while the one start that pays the check finds the answer."""

    def __init__(self, family, hold, marker, prev):
        self.family, self._hold, self._marker, self._prev, self._mu = family, hold, marker, prev, threading.Lock()

    def _try(self, d):
        pm = _pm_of(d)
        if pm and _fresh(pm):
            _save_seed(self.family, pm)
            _write_json(self._marker, {"started": time.time(), "answered": time.time(), "pid": os.getpid()})
            return True
        return False

    def watch(self, d):
        """Save the answer as soon as the browser writes it, and let the waiting workers go."""
        def run():
            end = time.time() + PROBE_WAIT
            while time.time() < end:
                with self._mu:
                    if self._hold is None:
                        return
                    if self._try(d):
                        self._let_go()
                        return
                time.sleep(0.25)
        threading.Thread(target=run, daemon=True, name="chrome_profile-first-use").start()

    def finish(self, d=None):
        with self._mu:
            if self._hold is None:
                return
            if d is not None:
                with contextlib.suppress(Exception):
                    self._try(d)
            self._let_go()

    def abandon(self):
        """No browser was started after all: put the first-use record back as it was."""
        with self._mu:
            if self._hold is None:
                return
            if self._prev:
                _write_json(self._marker, self._prev)
            else:
                with contextlib.suppress(OSError):
                    Path(self._marker).unlink()
            self._let_go()

    def _let_go(self):
        h, self._hold = self._hold, None
        if h:
            h.close()


def _ready(family):
    """-> (answer, None), or (None, probe) when no current answer exists anywhere: then this caller holds the first-use
    lock and may make the one start that pays the check (it calls probe.watch(dir) once started, probe.finish(dir)
    when done). Raises rather than make a second unprepared start."""
    pm = _seed(family)
    if pm:
        return pm, None
    HOME_ROOT.mkdir(parents=True, exist_ok=True)
    end = time.time() + FIRST_USE_WAIT
    while True:
        h = _hold(HOME_ROOT / f"first-use-{family}.lock")
        if h:
            break
        pm = _seed(family)
        if pm:
            return pm, None
        if time.time() > end:
            raise RuntimeError(f"chrome_profile: waited {FIRST_USE_WAIT}s for another worker's first {family} start to "
                               "save the cached answer; not starting the browser on an unprepared profile")
        time.sleep(0.25)
    try:
        h.stamp()
        pm = _seed(family) or _regular_answer(family)
        if pm:
            _save_seed(family, pm)
            h.close()
            return pm, None
        marker = HOME_ROOT / f"first-use-{family}.json"
        prev = _read_json(marker)
        if isinstance(prev, dict) and not prev.get("answered"):
            since = time.time() - float(prev.get("started") or 0)
            if 0 <= since < PROBE_COOLDOWN:
                raise RuntimeError(
                    f"chrome_profile: a first {family} start {since / 60:.0f} min ago gave no cached answer; no other "
                    f"start on an unprepared profile until {PROBE_COOLDOWN // 60} min have passed (each costs a failed "
                    f"Windows sign-in). Record: {marker}")
        if not _write_json(marker, {"started": time.time(), "pid": os.getpid()}):
            raise RuntimeError(f"chrome_profile: could not record the first {family} start in {marker}; not starting it")
    except BaseException:
        h.close()
        raise
    return None, _Probe(family, h, marker, prev if isinstance(prev, dict) else None)


# ------------------------------------------------------------------ slots

def _prepare(d, family, pm):
    """Empty the slot (all but its .lease) and leave only the cached answer: as clean as a new profile."""
    for item in Path(d).iterdir():
        if item.name == ".lease":
            continue
        if item.is_dir() and not item.is_symlink():
            shutil.rmtree(item)
        else:
            item.unlink()
    if pm:
        (Path(d) / "Local State").write_text(json.dumps({"password_manager": pm}), encoding="utf-8")
    (Path(d) / ".family").write_text(family)


def _take(family, pm):
    ROOT.mkdir(parents=True, exist_ok=True)
    for i in range(MAX_SLOTS):
        d = ROOT / f"slot-{i:02d}"
        d.mkdir(exist_ok=True)
        h = _hold(d / ".lease")
        if h is None:
            continue                                      # leased by a live worker
        if _old_lease_alive(h.prior) or _browser_running(d):
            h.close()                                     # the first version's live lease, or a browser still on it
            continue
        try:
            h.stamp()
            _prepare(d, family, pm)
        except OSError:                                   # files still held by an orphan browser: next slot
            h.close()
            continue
        return d, h
    raise RuntimeError(f"chrome_profile: no free profile slot in {ROOT}")


def _done(d, hold, family, probe):
    if probe:
        probe.finish(d)
    with contextlib.suppress(Exception):
        _refresh_seed(d, family)
    hold.close()


@contextlib.contextmanager
def lease(family="chrome"):
    """A clean profile folder for one run of the installed Chrome ("chrome") or Edge ("msedge")."""
    pm, probe = _ready(family)
    try:
        d, hold = _take(family, pm)
    except BaseException:
        if probe:
            probe.abandon()
        raise
    if probe:
        probe.watch(d)
    try:
        yield str(d)
    finally:
        _done(d, hold, family, probe)


# ------------------------------------------------------------------ a folder of the caller's own

_REGULAR_DIR = re.compile(r"(google|microsoft[\\/]+edge[^\\/]*)([\\/]|$)")


def _own_dir(path):
    """The caller's folder, refused if it is (inside) the user's regular browser profile or a browser runs on it."""
    d = Path(path).resolve()
    la = os.environ.get("LOCALAPPDATA")
    if la:
        try:
            rel = os.path.normcase(os.path.relpath(d, Path(la).resolve()))
        except ValueError:                                # another drive
            rel = ".."
        if not rel.startswith("..") and _REGULAR_DIR.match(rel):
            raise RuntimeError(f"chrome_profile: {d} is the user's regular browser profile; automation never runs on it")
    d.mkdir(parents=True, exist_ok=True)
    if _browser_running(d):
        raise RuntimeError(f"chrome_profile: a browser is already running on {d}")
    return d


def _put_answer(d, pm):
    """Write the answer into d's Local State, keeping everything else in it."""
    ls = Path(d) / "Local State"
    j = {}
    if ls.exists():
        j = _read_json(ls)
        if not isinstance(j, dict):
            raise RuntimeError(f"chrome_profile: {ls} is not readable JSON; not touching it")
    if not isinstance(j.get("password_manager"), dict):
        j["password_manager"] = {}
    j["password_manager"].update(pm)
    if not _write_json(ls, j):
        raise RuntimeError(f"chrome_profile: could not write the cached answer into {ls}")


@contextlib.contextmanager
def prepared_dir(path, family="chrome"):
    """Your own profile folder, made safe for the installed Chrome or Edge: the same rule as chrome_launch.cjs's
    launch(puppeteer, {userDataDir}). Its contents are kept; only a missing or old answer is written in."""
    d = _own_dir(path)
    probe = None
    if not _fresh(_pm_of(d)):
        pm, probe = _ready(family)
        if pm:
            _put_answer(d, pm)
        else:
            probe.watch(d)
    try:
        yield str(d)
    finally:
        if probe:
            probe.finish(d)
        with contextlib.suppress(Exception):
            _refresh_seed(d, family)


# ------------------------------------------------------------------ Playwright

def family_of(channel=None, executable_path=None, **_):
    """Which installed browser a Playwright launch means, or None when it is one that does not make the check."""
    exe = str(executable_path or "").replace("\\", "/").lower()
    if channel and str(channel).startswith("msedge") or exe.endswith("msedge.exe"):
        return "msedge"
    if channel and str(channel).startswith("chrome"):
        return "chrome"
    if exe.endswith("chrome.exe") and "/google/chrome" in exe:
        return "chrome"
    return None


class SafeBrowser:
    """Stands in for a Playwright Browser: every context is a persistent context on its own leased slot."""

    def __init__(self, browser_type, family, launch_kwargs):
        self._bt, self._family, self._kw, self._open = browser_type, family, launch_kwargs, []

    def new_context(self, **context_kwargs):
        pm, probe = _ready(self._family)
        try:
            d, hold = _take(self._family, pm)
        except BaseException:
            if probe:
                probe.abandon()
            raise
        try:
            ctx = self._bt.launch_persistent_context(str(d), **self._kw, **context_kwargs)
        except BaseException:
            _done(d, hold, self._family, probe)           # it may have paid the check: the record stays
            raise
        if probe:
            probe.watch(d)
        entry = [ctx, d, hold, False, probe]
        self._open.append(entry)
        with contextlib.suppress(Exception):
            ctx.on("close", lambda *_: self._done(entry))
        return ctx

    def new_page(self, **context_kwargs):
        ctx = self.new_context(**context_kwargs)
        return ctx.pages[0] if ctx.pages else ctx.new_page()

    def _done(self, entry):
        if not entry[3]:
            entry[3] = True
            _done(entry[1], entry[2], self._family, entry[4])

    def close(self):
        for entry in list(self._open):
            with contextlib.suppress(Exception):
                entry[0].close()
            self._done(entry)
        self._open = []

    @property
    def contexts(self):
        return [e[0] for e in self._open if not e[3]]

    @property
    def version(self):
        for e in self._open:
            if not e[3] and e[0].browser:
                return e[0].browser.version
        return ""

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()


def launch(browser_type, **launch_kwargs):
    """Use instead of p.chromium.launch(...). Same arguments."""
    fam = family_of(**launch_kwargs)
    if fam is None:
        return browser_type.launch(**launch_kwargs)
    return SafeBrowser(browser_type, fam, launch_kwargs)
