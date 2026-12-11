"""browser_launch_audit.py: find scripts that start the installed Chrome or Edge on a profile without its cached answer.

Each such launch makes Windows count one failed sign-in for the signed-in account (see chrome_launch.cjs); ten in ten
minutes lock the account. This scans folders for the launch forms that were measured to do it (measured on Windows 11):

  UNSAFE   puppeteer.launch(...) called directly (any alias, .default,
           an ES module's import, a call split over two lines)          -> use chrome_launch.cjs: launch(puppeteer, {...})
  UNSAFE   Playwright launch with channel "chrome"/"msedge", or with
           executable_path pointing at the installed Chrome or Edge     -> use chrome_profile.py: launch(p.chromium, ...)
  UNSAFE   the same as a persistent context on a NEW folder
           (tempfile.mkdtemp(), a temp or random path)                   -> use chrome_profile.py: prepared_dir(...)/lease(...)
  UNSAFE   a chrome.exe / msedge.exe command with --headless and no
           --user-data-dir, or one pointing at a new folder              -> use chrome_profile.py: lease(...)
  CHECK    Playwright launch whose executable_path is a variable         -> safe only if it is Playwright's own build
  CHECK    a persistent context or --user-data-dir on a named folder
           the launcher did not prepare                                   -> safe only while it holds a current answer
A folder counts as prepared when it comes from chrome_profile's lease() or prepared_dir() (directly, or through the
name a `with ... as name` gives it). Safe and not reported: Playwright's default launch (its own Chromium or headless
shell), HyperFrames (chrome-headless-shell), and anything going through chrome_launch.cjs or chrome_profile.py. A line
can be excused with the comment "browser-launch-ok" and a reason.

  python browser_launch_audit.py <folder> [<folder> ...] [--all] [--fix]    exit code 1 when anything UNSAFE is left
  --all also lists CHECK lines. --fix rewrites the one mechanical case (direct puppeteer.launch( in a CommonJS script)
  to go through chrome_launch.cjs; Playwright and command-line launches are changed by hand.
film_qa.py runs this on the project as its first check."""
import os, re, sys

EXTS = (".cjs", ".js", ".mjs", ".ts", ".py", ".sh", ".ps1", ".bat", ".cmd")
SKIP_DIRS = {"node_modules", ".git", "site-packages", "__pycache__", "renders", ".hyperframes", "dist", "build", ".next", "vendor"}
SELF = {"chrome_launch.cjs", "chrome_profile.py", "browser_launch_audit.py"}
SELF_TESTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tests")   # its own tests hold unsafe samples
INSTALLED = re.compile(r"google[\\/]+chrome[\\/]+application|msedge\.exe|microsoft[\\/]+edge", re.I)
PUP_IMPORT = re.compile(r"""(?:import\s+(?:\*\s+as\s+)?(\w+)\s+from|(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?(?:require|import)\s*\()\s*['"]puppeteer""")
PUP_DYNAMIC = re.compile(r"""puppeteer[\w-]*['"]\s*\)\s*\)?\s*(?:\.\s*default\s*)?\.\s*launch\s*\(""")
PW = re.compile(r"\b(?:chromium|browser_type|browserType|bt)\.launch(?:_persistent_context|PersistentContext)?\s*\(")
PW_CHANNEL = re.compile(r"channel\s*[=:]\s*['\"](?:chrome|msedge)[\w-]*['\"]")
PW_EXE = re.compile(r"executable_?[pP]ath\s*[=:]")
CLI = re.compile(r"(?:chrome|msedge)(?:\.exe)?['\"]?[\s,].{0,200}--headless|--headless.{0,200}(?:chrome|msedge)\.exe", re.I)
MANAGED = re.compile(r"\b(?:lease|prepared_dir)\s*\(")
NEW_DIR = re.compile(r"mkdtemp|TemporaryDirectory|gettempdir|tmpdir|mktemp|%te?mp%|\$env:te?mp|\$\{?te?mp|\$\{?tmpdir|"
                     r"(?<![a-z])te?mp(?![a-z])|uuid|random|Date\.now|time\.time|getpid|process\.pid", re.I)
IDENT = re.compile(r"[A-Za-z_$][\w$]*")


def _binding(lines, i, name):
    """The expression the name was last given before line i: (kind, text), kind "with" or "set"."""
    n = re.escape(name.lstrip("$"))
    for j in range(i, max(-1, i - 60), -1):
        ln = lines[j]
        m = re.search(r"\bwith\b.*\bas\s+" + n + r"\b", ln)
        if m:
            return "with", ln
        m = re.search(r"(?:^|[\s;(,])(?:const\s+|let\s+|var\s+|set\s+|\$)?" + n + r"\s*=(?!=)\s*(.+)$", ln, re.I)
        if m and j != i:
            return "set", m.group(1)
    return None, ""


def _dir_kind(expr, lines, i, depth=0):
    """How a profile folder expression looks: "managed" (lease/prepared_dir), "new" (temporary or random) or "named"."""
    if MANAGED.search(expr):
        return "managed"
    if NEW_DIR.search(expr):
        return "new"
    if depth < 3:
        kinds = set()
        for name in IDENT.findall(expr):
            kind, text = _binding(lines, i, name)
            if kind:
                kinds.add(_dir_kind(text, lines, i - 1, depth + 1))
        for k in ("managed", "new"):
            if k in kinds:
                return k
    return "named"


def _first_arg(text):
    """The first argument of the call whose "(" text starts after."""
    depth, out = 0, []
    for ch in text:
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            if depth == 0:
                break
            depth -= 1
        elif ch == "," and depth == 0:
            break
        out.append(ch)
    return "".join(out)


def _user_data_dir(ctx):
    """The expression given to --user-data-dir in a command, or None when there is none."""
    m = re.search(r"--user-data-dir", ctx)
    if not m:
        return None
    rest = ctx[m.end():]
    if rest[:1] == "=":
        val = re.split(r"\s--|['\"],|[\])]|\s\S+\.(?:html?|png|pdf)\b", rest[1:], maxsplit=1)[0]
        return val + (re.match(r"['\"]?\s*\+\s*[\w$.()\[\]'\"]+", rest[1 + len(val):]) or [""])[0]
    return _first_arg(re.sub(r"^['\"]?\s*,\s*", "", rest, count=1))   # list form: "--user-data-dir", d


def _pup_aliases(lines):
    names = {"puppeteer"}
    for ln in lines:
        for m in PUP_IMPORT.finditer(ln):
            names.add(m.group(1) or m.group(2))
    return names


def scan_file(path):
    """-> list of (line number, kind, reason, text)"""
    ap = os.path.normcase(os.path.abspath(path))
    if os.path.basename(path) in SELF or ".bak" in os.path.basename(path) or ap.startswith(os.path.normcase(SELF_TESTS) + os.sep):
        return []
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            lines = f.read().splitlines()
    except OSError:
        return []
    out = []
    pup = re.compile(r"\b(?:" + "|".join(re.escape(a) for a in _pup_aliases(lines)) + r")\w*(?:\s*\.\s*default)?\s*\.\s*launch\s*\(")
    pup_end = re.compile(r"\b(?:" + "|".join(re.escape(a) for a in _pup_aliases(lines)) + r")\w*(?:\s*\.\s*default)?\s*$")
    for i, line in enumerate(lines):
        if "browser-launch-ok" in line or (i and "browser-launch-ok" in lines[i - 1]):
            continue
        ctx = " ".join(lines[i:i + 4])                       # a launch call often runs over a few lines
        comment = line.lstrip().startswith(("#", "//", "*", "REM ", "rem ", "::"))
        nxt = lines[i + 1].lstrip() if i + 1 < len(lines) else ""
        split_call = pup_end.search(line) and re.match(r"\.\s*launch\s*\(", nxt)
        if (pup.search(line) or PUP_DYNAMIC.search(line) or split_call) and "chrome_launch" not in line and not comment:
            out.append((i + 1, "UNSAFE", "puppeteer.launch() called directly", line.strip()))
        elif PW.search(line) and "chrome_profile" not in line:
            installed = PW_CHANNEL.search(ctx) or (PW_EXE.search(ctx) and INSTALLED.search(ctx))
            if "_persistent_context" in line or "PersistentContext" in line:
                if not installed and not PW_EXE.search(ctx):
                    continue                                 # Playwright's own build on a chosen folder
                m = re.search(r"(?:_persistent_context|PersistentContext)\s*\(", ctx)
                kw = re.search(r"user_data_dir\s*=\s*", ctx)
                expr = _first_arg(ctx[kw.end():]) if kw else _first_arg(ctx[m.end():])
                kind = _dir_kind(expr, lines, i)
                if kind == "managed":
                    continue
                if installed and kind == "new":
                    out.append((i + 1, "UNSAFE", "Playwright starts the installed Chrome or Edge on a new profile folder", line.strip()))
                elif installed:
                    out.append((i + 1, "CHECK", "Playwright starts the installed Chrome or Edge on a named profile folder the launcher did not prepare", line.strip()))
                else:
                    out.append((i + 1, "CHECK", "Playwright persistent context with an executable path from a variable", line.strip()))
            elif installed:
                out.append((i + 1, "UNSAFE", "Playwright starts the installed Chrome or Edge on a new profile", line.strip()))
            elif PW_EXE.search(ctx):
                out.append((i + 1, "CHECK", "Playwright launch with an executable path from a variable", line.strip()))
        elif CLI.search(line) and "chrome-headless-shell" not in line and not comment:
            expr = _user_data_dir(ctx)
            if expr is None:
                out.append((i + 1, "UNSAFE", "browser command with --headless and no --user-data-dir", line.strip()))
                continue
            kind = _dir_kind(expr, lines, i)
            if kind == "new":
                out.append((i + 1, "UNSAFE", "browser command with --headless on a new profile folder (--user-data-dir)", line.strip()))
            elif kind == "named":
                out.append((i + 1, "CHECK", "browser command with --headless on a named profile folder the launcher did not prepare", line.strip()))
    return out


def scan(roots, max_depth=8):
    """-> list of (path, line number, kind, reason, text)"""
    found = []
    for root in roots:
        root = os.path.abspath(root)
        if os.path.isfile(root):
            found += [(root, *h) for h in scan_file(root)]
            continue
        base = root.rstrip("\\/").count(os.sep)
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".venv")]
            if d.count(os.sep) - base >= max_depth:
                dirs[:] = []
            for n in files:
                if n.lower().endswith(EXTS):
                    p = os.path.join(d, n)
                    found += [(p, *h) for h in scan_file(p)]
    return found


HELPER_JS = 'require("' + os.path.join(os.path.dirname(os.path.abspath(__file__)), "chrome_launch.cjs").replace("\\", "/") + '").launch(puppeteer, '


def fix_puppeteer(path):
    """Rewrite direct puppeteer.launch( calls in a CommonJS script to go through chrome_launch.cjs. -> lines changed"""
    if not path.lower().endswith((".cjs", ".js")):
        return 0
    with open(path, encoding="utf-8", errors="surrogateescape", newline="") as f:
        src = f.read()
    if re.search(r"^\s*import\s.+from\s", src, re.M) and "require(" not in src:
        return 0                                             # an ES module: needs createRequire, do it by hand
    new, n = re.subn(r"\bpuppeteer\.launch\s*\(", lambda m: HELPER_JS, src)
    if n:
        with open(path, "w", encoding="utf-8", errors="surrogateescape", newline="") as f:
            f.write(new)
    return n


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    show_all = "--all" in sys.argv
    if not args:
        print(__doc__); sys.exit(2)
    if "--fix" in sys.argv:                                  # only the mechanical case: direct puppeteer.launch( in CommonJS
        done = 0
        for path in sorted({h[0] for h in scan(args) if h[2] == "UNSAFE" and h[3].startswith("puppeteer")}):
            n = fix_puppeteer(path)
            done += 1 if n else 0
            print(("fixed  " if n else "by hand ") + path)
        print(f"{done} file(s) rewritten")
    hits = scan(args)
    unsafe = [h for h in hits if h[2] == "UNSAFE"]
    for p, ln, kind, why, text in hits:
        if kind == "UNSAFE" or show_all:
            print(f"{kind:6} {p}:{ln}  {why}\n         {text[:150]}")
    files = sorted({h[0] for h in unsafe})
    print(f"\n{len(unsafe)} unsafe launch line(s) in {len(files)} file(s); {sum(1 for h in hits if h[2] == 'CHECK')} to check by hand.")
    sys.exit(1 if unsafe else 0)


if __name__ == "__main__":
    main()
