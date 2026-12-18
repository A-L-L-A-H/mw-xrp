# Architecture

How the XRP tree is put together, what the build does to it, and how the
runtime is laid out on the machine.

Three separate things live here, and it is worth keeping them apart:

- the **tree** at `/opt/repository/A-L-L-A-H/mw-xrp` — the application code,
  produced by the build
- the **build** at `/opt/repository/A-L-L-A-H/.rebrand-xrp` — the scripts that
  produce the tree, plus the addons this product writes itself
- the **runtime** at `/opt/xrp-runtime` — the virtualenv, the configuration
  and the launcher, all outside the tree so the checkout can be rebuilt
  without losing the running install

## The tree

```
/opt/repository/A-L-L-A-H/mw-xrp/
  xrp/                    the core server package (renamed from flectra/)
    addons/base/          the foundation module: models, the ORM base, the registry seed
    cli/                  the command line entry points
    conf/                 the configuration reader
    modules/              addon loading, the dependency graph, the registry
    osv/                  the ORM: models, fields, expressions
    service/              the HTTP server, the JSON-RPC dispatcher, security
    tools/                config, translate, js_transpiler, mail, pdf, ...
    upgrade/              the schema migration engine
  addons/                 the kept addons, plus the ones this product writes
  setup/                  packaging: the launcher, the rpm/deb/win32 recipes
  scripts/                the operational scripts the build installs
  COPYRIGHT
  LICENSE
  .mailmap                the upstream contributor map — attribution, and it stays
```

The tree is a git working copy. `build_slim.py` empties it on every build
and refills it from the upstream clone, keeping `.git` so the history
survives.

### How big it is, and why that matters

| | Upstream | This tree |
|---|---|---|
| Size, excluding bytecode | 957.5 MB | 125.8 MB |
| Addons | 595 | 101 |
| Translation catalogues (`.po`) | 19,473 | 97 |

About 700 MB of the upstream's bulk is translation catalogues in languages
this product does not speak. Removing them is most of the difference; the
rest is the addons that were kept out.

Inside the tree, the size is not evenly spread: `addons/web` alone is about
43 MB, largely because it carries the vendored libraries and the fonts.

### The kept set

The keep-set lives in `keep-final.json` and is computed, not hand-picked.
`dep_closure.py` walks the `depends` graph in every `__manifest__.py` to
closure, and `find_code_deps.py` resolves the code-level imports on top of
it — a few addons import `from xrp.addons.<name>` without declaring the
dependency, so the closure has to catch those too.

The result is closed under dependencies in both directions: nothing in the
set can fail to import, and nothing outside it is required by something
inside it.

`build_slim.py` writes what it kept to `.slim-manifest.json` in the tree,
which is the record of what a build actually produced.

## The build

The build lives in `/opt/repository/A-L-L-A-H/.rebrand-xrp/` and runs with:

```bash
cd /opt/repository/A-L-L-A-H/.rebrand-xrp
python3 run.py
```

`run.py` runs thirteen steps in order. The order is not a matter of taste:
steps 3 to 5 have to run before step 6, because the branding patterns match
the rewritten text rather than the upstream text.

| # | Script | What it does |
|---|---|---|
| 1 | `build_slim.py` | Copies the dependency-closed addon set and the core package from the upstream clone |
| 2 | `trim_and_rename.py` | Trims the locales to `id.po` only and renames the package directories |
| 3 | `rebrand.py` | Rewrites the product name in the text, in five coupled namespaces at once |
| 4 | `rename_paths.py` | Renames the paths that still carry the old name |
| 5 | `restore_upstream_urls.py` | Puts back the upstream URLs the rewrite touched, because they are attribution |
| 6 | `apply_branding.py` | The visual pass: colour, mail footers, the wordmark, the raster assets |
| 7 | `install_brand_locale.py` | Installs the brand addon's Indonesian catalogue |
| 8 | `mark_web_translations.py` | Marks the catalogue entries the client renders, so the pre-session chrome is in Indonesian |
| 9 | `apply_visual_transform.py` | Installs the theme and the layout corrections, and registers them in the asset bundle |
| 10 | `apply_navbar_brand.py` | The wordmark in the navbar |
| 11 | `apply_portal_theme.py` | The customer portal's theme |
| 12 | `apply_modern_pass.py` | The fonts |
| 13 | `strip_credentials.py` | Takes the upstream's test credentials out of the repository |

The build is idempotent: running it twice produces the same tree. Every
step is written to be safe to run again — the trimming finds nothing left
to trim, the renaming finds no `flectra/` directory to rename, and the
manifest edits check for their own entry before inserting it.

### Step 1: the copy

`build_slim.py` copies from the upstream clone at
`/opt/repository/A-L-L-A-H/.upstream-flectra`.

The clone used to live in `/tmp`, which is not a safe place for a build
dependency: `/tmp` gets cleaned, and a build that ran against a missing
clone emptied the tree and copied nothing. The clone is now a stable path
beside the repository.

Two things about the copy are deliberate:

**The tree is emptied rather than removed and recreated.** A running server
holds the tree as its working directory. If the directory itself were
replaced, the process would keep a handle on the deleted inode: its working
directory becomes unresolvable and anything that asks for it fails.
Emptying it in place keeps the inode.

**The build refuses to run when the clone is missing.** The check happens
before anything is touched:

```python
if not (CLONE / CORE_PKG).is_dir():
    raise SystemExit(
        f"the upstream clone is missing: {CLONE} has no {CORE_PKG}/.\n"
        "The tree has not been touched. Clone it first:\n"
        "  git clone --depth 1 --branch 3.0 "
        "https://gitlab.com/flectra-hq/flectra.git " + str(CLONE)
    )
```

### Step 2: the trim and the rename

`trim_and_rename.py` keeps only `id.po` under every `i18n/` directory. The
`.pot` templates are kept — they are the extraction targets for new
translations, not bulk data.

It then renames the package directories: `flectra/` becomes `xrp/`,
`addons/web_flectra/` becomes `addons/web_xrp/`, and the server launcher
`setup/flectra` becomes `setup/xrp`.

The mapping between the two naming schemes lives in one file,
`rename_map.py`, and is imported by the build, the keep-set and the closure
tool, so the three cannot drift apart.

### Step 3: the rebrand

`rebrand.py` rewrites the product name across the five coupled namespaces.
The rules are ordered, most specific first, because the name appears in
every shape an identifier can take — at the start of a word, inside a word,
closing a word, and hyphenated:

```python
text = text.replace("@flectra-module", "@xrp-module")
text = text.replace("@flectra/", "@xrp/")
text = re.sub(r"\bweb_flectra\b", "web_xrp", text)
text = re.sub(r"(?<![A-Za-z])FLECTRA(?=[A-Za-z0-9_])", "XRP", text)
text = re.sub(r"(?<=[A-Za-z0-9])flectra(?=[A-Za-z0-9_])", "xrp", text)
text = re.sub(r"\bflectra\b", "xrp", text)
```

**What is deliberately preserved.** The `LICENSE` and `COPYRIGHT` are
protected files and are never opened for writing. The `# Part of Odoo,
Flectra.` header stays on every source file, because the LGPL requires the
attribution to stay visible. `FlectraHQ` stays as the author. And every URL
on the upstream host is preserved whole, path included.

The preservation is not done with "do not touch these files" alone. The
literals are stashed into placeholders before the rewrite and restored
after, so no rule can touch them by accident:

```python
def stash_preserved(text: str):
    placeholders = {}
    # Whole URLs on the upstream host, path included.
    for match in URL_RE.finditer(text):
        text = text.replace(match.group(0), take(match.group(0)))
    for literal in PRESERVE_LITERAL:
        if literal in text:
            text = text.replace(literal, take(literal))
    return text, placeholders
```

### Step 5: the URLs

`restore_upstream_urls.py` is the guarantee behind the promise. It walks
every URL on the upstream host in the tree and, if upstream has the same
URL with the product name put back, restores it verbatim.

```python
candidate = url.replace("xrp", "flectra").replace("XRP", "Flectra")
if candidate in upstream:
    counters["restored"] += 1
    return candidate
```

### Steps 6 to 12: the visual pass

`apply_branding.py` runs four scripts in order: the colour, the mail
footers, the wordmark, and the raster assets. The order matters, because
the colour and the footers rewrite text, the wordmark writes the vector
assets, and the raster pass renders the PNGs from that vector mark.

The wordmark is worth a note. The letters are cut from Rubik — the typeface
the product already uses — so the wordmark and the interface are one voice.
The outlines are extracted to SVG paths, which means the wordmark needs no
webfont at runtime and stays sharp at every size.

Two things the naive version got wrong:

**The spacing.** A glyph's advance includes its side bearings, and Rubik's
`X` has almost none (10 units on each side) while `R` and `P` have a lot
(68 and 68 on the left, 30 and 25 on the right). Placing the letters by
their advances therefore leaves a visible gap after the `X`, and the name
renders as "X RP". The spacing here is optical: the gap between two letters
is measured between their outlines, not between their origins.

**The proportion.** The mark is scaled by the cap height rather than by the
glyph's bounding box, so it is not clipped at the top.

The theme is installed by `apply_visual_transform.py`, which copies
`xrp_theme.scss` into the brand addon and registers it in the asset bundle.
The tokens and the component rules live in the same file rather than in two,
because the asset compiler resolves an `@import` against the first file in
the bundle rather than against the file that asks for it — a cross-file
import would look for its target inside the bootstrap directory. One file
also means the light theme, the dark theme and the portal share the same
tokens, which is what keeps them one product.

### Step 8: the translation markers

`mark_web_translations.py` exists because of a specific failure. The web
client loads its translations from two places: once a session exists, the
translated views come from the database, and those are already translated.
But the login page is rendered before there is a session, so its strings
come from the `.po` catalogues.

The compiler only takes a term from a `.po` when the entry carries one of
two markers: `openerp-web` or `xrp-javascript`. The upstream's modern
catalogues carry neither, so without the marking the login page is in
English even with the language activated.

The marker goes with the entry's other extractor comments — after the `#.`
comments that say which module the term belongs to and before the
references:

```python
def mark(entry):
    last_comment = -1
    for i, line in enumerate(entry):
        if line.startswith("#."):
            last_comment = i
    entry.insert(last_comment + 1, f"#. {marker_for(entry)}")
    return entry
```

An entry that has been through here before must not pick up a second
marker, so the check comes first.

## The local addons

The addons this product writes itself live in
`/opt/repository/A-L-L-A-H/.rebrand-xrp/addons/`, not in the tree.

**This is a build rule, not a preference.** The tree is emptied and refilled
from the upstream clone on every build, so anything that lives only in the
tree does not survive it. That is why the product's own addons live next to
the build scripts and are installed from there.

`build_slim.py`'s `install_local_addons()` copies every directory it finds
into the tree:

```python
def install_local_addons():
    if not LOCAL_ADDONS.is_dir():
        return
    installed = 0
    for addon in sorted(LOCAL_ADDONS.iterdir()):
        if not addon.is_dir():
            continue
        target = DEST / "addons" / addon.name
        copy_tree(addon, target)
        installed += 1
```

The directory is the source of truth: what is in it is what the build
produces.

| Addon | What it is |
|---|---|
| `web_xrp` | The brand addon: the theme, the wordmark, the customizer panel, the home menu |
| `xrp_shell` | The shell layer: the command palette, the toasts, the keyboard |
| `xrp_tokens` | The design token layer |
| `xrp_bulk` | The bulk action sheet |
| `xrp_dark` | The native dark mode |
| `xrp_pwa` | The installable app |
| `xrp_store` | The reactive record store |
| `xrp_help` | The keyboard cheatsheet |
| `xrp_quick` | The global search and quick create |

`build_slim.py` also installs the project's own files — the `README.md`,
the `NOTICE`, the `.gitignore` — and the operational scripts, which are
described under the runtime below.

## The runtime

### The containers

Two containers back the server. Both are bound to localhost, so only the
HTTP port is exposed.

| Container | What it is | Ports |
|---|---|---|
| `xrp-pg` | PostgreSQL 15 | `127.0.0.1:5432` |
| `xrp-mail` | Mailpit | `127.0.0.1:1025` (SMTP), `127.0.0.1:8025` (web UI) |

Nothing is sent out. The mail is caught at the Mailpit web UI, and
`ir.mail_server` points at the local SMTP port.

### The service

The server runs under systemd as `xrp.service`:

```ini
[Service]
Type=simple
WorkingDirectory=/opt/repository/A-L-L-A-H/mw-xrp
Environment=TZ=UTC
Environment=PYTHONUNBUFFERED=1
ExecStart=/opt/xrp-runtime/run-server.sh
Restart=always
RestartSec=10
```

The unit lives in the build directory as `xrp.service` and is installed into
the tree by `build_slim.py`.

The launcher at `/opt/xrp-runtime/run-server.sh` starts the database
container if it is not already running, waits for it to accept connections,
and then execs the server:

```bash
exec "$VENV/bin/python" setup/xrp -c "$CONFIG" --http-port="$PORT"
```

### The configuration

`/opt/xrp-runtime/xrp.conf` holds the server's configuration. It is mode
600 because it holds the database password.

```ini
[options]
db_host = 127.0.0.1
db_port = 5432
db_user = xrp
db_password = <the password>
db_name = xrplive
list_db = False
without_demo = all
http_port = 8069
```

`list_db = False` and `without_demo = all` mean the database selector does
not appear on the login page and no demonstration data is loaded.

### The database

The PostgreSQL configuration is tuned for the machine, not for the
container's defaults:

| Setting | Value | Why |
|---|---|---|
| `shared_buffers` | 12GB | The container's default is 160MB, which is nothing on a machine with this much memory |
| `effective_cache_size` | 40GB | Tells the planner how much of the memory is likely to be cache |
| `work_mem` | 16MB | Per operation, not per connection |
| `maintenance_work_mem` | 2GB | Index builds and vacuum |
| `max_connections` | 200 | |
| `random_page_cost` | 1.1 | The default of 4 assumes spinning disks; this is SSD |
| `effective_io_concurrency` | 200 | Same reason |
| `default_statistics_target` | 200 | Better plans, slower analyse |
| `jit` | off | The JIT costs more than it saves on this workload |
| `wal_compression` | lz4 | |
| `max_wal_size` | 8GB | Fewer checkpoints |
| `checkpoint_completion_target` | 0.9 | Spread the checkpoint's work out |
| `checkpoint_timeout` | 15min | |
| `shared_preload_libraries` | `pg_stat_statements` | So the server's own profiler can see the queries |
| `listen_addresses` | `*` | The container's own binding; Docker still publishes it to localhost only |

### The PDF renderer

The server shells out to a `wkhtmltopdf` binary to turn a report into a
PDF. wkhtmltopdf is unmaintained, its rendering engine is a decade-old
WebKit, and it executes the report's own JavaScript and fetches its
sub-resources.

A shim of the same name takes its place and renders with WeasyPrint, which
runs no JavaScript and makes no network requests. The server's report code
is untouched; the swap is one file on the PATH:

```
/usr/local/bin/wkhtmltopdf        -> exec wkhtmltopdf.real "$@"
/usr/local/bin/wkhtmltopdf.real   -> the Python shim
```

The shim translates the command line the server builds:

| wkhtmltopdf | WeasyPrint |
|---|---|
| `--page-size A4` | WeasyPrint's A4 |
| `--page-width` / `--page-height` | explicit sizes |
| `--margin-*` | the same, in millimetres |
| `--orientation Landscape` | a landscape page |
| `--zoom` | a scale factor |
| `--dpi` | ignored; WeasyPrint is vector |
| `--header-html` / `--footer-html` | the margin boxes |
| `--disable-local-file-access` | the default here, and enforced |

Arguments with no equivalent are skipped rather than treated as an error,
so an argument upstream starts sending does not break the renderer.

### The language

The catalogues are in the tree already — the upstream's Indonesian ones are
kept, and the brand addon's own are installed by `apply_brand_locale.py`.
`scripts/apply_indonesian.py` does the wiring: the language is activated,
the users and the company are set to it, the timezone is `Asia/Jakarta`,
and the date and number formats are the ones the locale expects.

The brand addon's catalogue is checked before it is installed. A catalogue
the parser cannot read takes the whole language import down with it, and
the failure shows up as a traceback rather than as a missing translation:

```python
if "#. module: " not in entry:
    problems.append(f"entry {number} has no module comment")
```

### The data

The runtime database holds enough to judge the product without it being an
empty shell.

The accounting chart is the Indonesian one, from `l10n_id`, on the local
code format.

## Two things that bite

### A view's translated arch is written once

A view's translated arch is written when the module is updated, and kept
afterwards. So a word changed in a catalogue has to be pushed into the views
afterwards, or the view keeps the wording it was translated with the first
time round.

`apply_indonesian.py` drops the stored arch for the language and
re-translates the views from the catalogue:

```sql
UPDATE ir_ui_view
   SET arch_db = arch_db - %s
 WHERE arch_db ? %s
```

The order matters: the catalogues are filled in first, because the views are
translated from them. Do it the other way round and the views keep the old
wording.

### The templates are QWeb but compiled by OWL

OWL reaches a child component by a tag whose name starts with a capital.
`t-component` is for a component that is only known at runtime, and it is
not what a static child is.

```xml
<t t-name="xrp_shell.Shell">
    <div class="xrp-shell">
        <CommandPalette/>
        <ToastContainer/>
    </div>
</t>
```

A component's `props` is an array of names, never an object:

```javascript
XrpShell.template = "xrp_shell.Shell";
XrpShell.props = [];
```

## The namespace map

The rename has to stay consistent across all of these, because the server,
the browser bundle and the translation extractor all have to agree:

| Namespace | Upstream | This product |
|---|---|---|
| Python package | `flectra` | `xrp` |
| JavaScript global | `globalThis.flectra` | `globalThis.xrp` |
| JS module namespace | `@flectra/owl` | `@xrp/owl` |
| Transpiler directive | `@flectra-module` | `@xrp-module` |
| QWeb document root | `<flectra>` | `<xrp>` |
| Environment variables | `FLECTRA_*` | `XRP_*` |
| Config file | `~/.flectrarc` | `~/.xrprc` |
| Translation tags | `flectra-python` | `xrp-python` |
| Brand addon | `web_flectra` | `web_xrp` |
| Editor class | `FlectraEditor` | `XrpEditor` |
| Server launcher | `setup/flectra` | `setup/xrp` |

## One addition to upstream

`xrp/addons/base/data/ir_module_category_enterprise_data.xml` declares the
seven application categories that upstream creates inside addons this
edition does not ship.

`base/data/ir_module_module.xml` lists every commercial application and
points each one at a category such as
`base.module_category_services_timesheets`. Without the categories
declared inside `base` itself, loading `base` fails with a missing external
ID. No upstream file was changed: the build installs a new file and adds one
line to the manifest.
