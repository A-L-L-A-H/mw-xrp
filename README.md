# mw-xrp

**Repository:** `A-L-L-A-H/mw-xrp` · **Upstream:** [flectra-hq/flectra](https://gitlab.com/flectra-hq/flectra) (branch `3.0`, LGPLv3)

XRP is a slim, rebranded ERP and CRM server. It is a fork of
[Flectra](https://gitlab.com/flectra-hq/flectra), which is itself a fork of
Odoo. The code is upstream's; this repository holds the slice, the rename and
the operational notes.

## What it is

Accounting, sales, purchase, stock and manufacturing in one server, with a
web client, a JSON-RPC API and a PostgreSQL backend.

The upstream tree is 1.1 GB across 595 addons and 40,966 files. About 700 MB
of that is translation catalogues in 147 languages. This fork keeps the core
and drops the rest:

| | Upstream | This fork |
|---|---|---|
| Working tree | 1.1 GB | 144 MB |
| Files | 40,966 | 8,605 |
| Addons | 595 | 53 |
| Translations | 147 languages | 1 (Indonesian) |
| `.po` files | 19,473 | 51 |

English is the source language, so it needs no catalogue.

## What is kept

The 101 addons form the dependency-closed core of an ERP install:

- **Foundation** — `base`, `web`, `web_xrp`, `mail`, `bus`, `portal`
- **Contacts and products** — `contacts`, `product`, `uom`, `barcodes`
- **Sales and purchase** — `sale`, `sale_management`, `sales_team`,
  `purchase`, `purchase_stock`, `purchase_requisition`, `sale_margin`,
  `sale_expense`
- **Accounting** — `account`, `account_accountant`, `account_payment`,
  `analytic`, `base_setup`, `mrp_account`, `stock_landed_costs`,
  `mrp_landed_costs`
- **Stock and manufacturing** — `stock`, `stock_account`, `mrp`, `resource`
- **HR** — `hr`, `hr_contract`, `hr_work_entry`, `hr_work_entry_contract`,
  `hr_attendance`, `hr_presence`, `hr_timesheet`, `hr_expense`, `hr_holidays`,
  `hr_hourly_cost`
- **CRM and engagement** — `crm`, `crm_livechat`, `rating`,
  `portal_rating`, `mail_plugin`, `mail_group`, `survey`, `sms`,
  `sms_twilio`
- **Service and maintenance** — `maintenance`, `repair`, `project`
- **Authentication** — `auth_totp`, `auth_totp_mail`, `auth_totp_portal`,
  `auth_password_policy` and its portal and signup variants, `auth_oauth`,
  `auth_ldap`
- **Payment providers** — `payment` and the 15 providers it references
- **Indonesian accounting** — `l10n_id`, with `base_iban` and `base_vat`:
  108 accounts on the local code format (11110001), the tax templates, and
  the Indonesian names
- **Platform** — `iap`, `digest`, `web_editor`, `web_tour`, `onboarding`,
  `auth_signup`, `http_routing`, `utm`, `phone_validation`,
  `base_automation`, `base_import`, `base_sparse_field`, `board`,
  `web_hierarchy`, `spreadsheet`

The keep-set is computed, not hand-picked. The `depends` graph in every
`__manifest__.py` is walked to closure, and the code-level imports
(`from xrp.addons.<name>`, which a few addons use without declaring them) are
resolved on top of that. So the set is closed under dependencies in both
directions, and nothing in it can fail to import.

## Quick start

Requires Python 3.10+ and PostgreSQL 12+.

```bash
pip install -e .
createdb xrptest
python setup/xrp -d xrptest -i base --stop-after-init
python setup/xrp -d xrptest
```

The server reads `~/.xrprc` (the upstream name was `~/.flectrarc`). To keep
the database connection out of the file, use environment variables:

```bash
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=xrp PGPASSWORD=xrp
```

Then open the client:

```
http://127.0.0.1:8069
```

The admin login is `admin` / `admin` on a fresh database.

### Running it as a service

`scripts/run-server.sh` starts the server and the database container
together, and `xrp.service` runs it under systemd with a restart policy:

```bash
cp scripts/run-server.sh scripts/run-server.sh   # already executable
install -m 644 scripts/xrp.service /etc/systemd/system/xrp.service
systemctl daemon-reload
systemctl enable --now xrp.service
journalctl -u xrp -f
```

The service listens on `0.0.0.0:8069`, so the client is reachable from
outside the machine. The database stays on `127.0.0.1` and is never exposed:
only the HTTP port is public.

### Some data to look at

An empty install is hard to judge. The seed script puts in a customer, a
service product, a confirmed quotation and an invoice, and it is
idempotent, so running it twice does not make a second copy:

```bash
python scripts/seed-demo-data.py xrplive http://127.0.0.1:8069/jsonrpc admin <password>
```


### Installing the core applications

```bash
python setup/xrp -d xrptest -i \
  product,uom,contacts,sale_management,purchase,account,stock,mrp \
  --stop-after-init
```

### API

The JSON-RPC endpoint is the standard one. `uid` is the database row id of
the user, not 1:

```bash
curl -H "Content-Type: application/json" -d '{
  "jsonrpc":"2.0","method":"call","params":{"service":"object","method":"execute_kw",
  "args":["xrptest",2,"admin","ir.module.module","search_read",
          [[["state","=","installed"]],{"fields":["name"]}]},"id":1}}' \
  http://127.0.0.1:8069/jsonrpc
```

## What the rename covers

The product name appears in five coupled namespaces, and the server, the
browser bundle and the translation extractor all have to agree on them:

| Namespace | Before | After |
|---|---|---|
| Python package | `flectra` | `xrp` |
| JavaScript global | `globalThis.flectra` | `globalThis.xrp` |
| JS module namespace | `@flectra/owl` | `@xrp/owl` |
| Transpiler directive | `@flectra-module` | `@xrp-module` |
| QWeb document root | `<flectra>` | `<xrp>` |
| Environment variables | `FLECTRA_*` | `XRP_*` |
| Config file | `~/.flectrarc` | `~/.xrprc` |
| Translation tags | `flectra-python` | `xrp-python` |

Also renamed: the `web_flectra` addon became `web_xrp` (and its model name,
XML ids and asset paths with it), the `FlectraEditor` JS class became
`XrpEditor`, and every path on disk that carried the old name.

## The brand

### Colour

The brand colour is a deep teal-green, `#0e7c66`.

It reads as ledger ink rather than as a dashboard, and it clears WCAG AA for
body text on white at 5.13:1 — upstream's blue was 2.88:1, which fails. The
lighter sibling `#12907a` carries hover and active states.

It is defined once per layer and the two layers agree:

- `addons/web/static/src/scss/primary_variables.scss` — the core variables
- `addons/web_xrp/static/src/scss/theme_primary_variables.scss` — the theme's
  own copy, which is loaded after the core and therefore wins
- `addons/web_xrp/data/colors.scss` — the runtime value the theme customizer
  reads and rewrites when a user picks a different accent

Vendored libraries are left as upstream shipped them. Bootstrap's own
variables are part of its public API, and patching a colour into them breaks
the promise that the file is the upstream release.

### Type

Rubik, which the distribution already shipped for the web client. It is a
geometric humanist: distinct at 12px in a dense table, and not the Lato or
system-font default every other ERP looks like.

### The mark

The X is drawn from Rubik's own glyph, so the mark and the wordmark are one
typeface. The outlines are extracted to SVG paths at build time, which means
the wordmark needs no webfont at runtime and stays sharp at every size.

| Asset | What it is |
|---|---|
| `addons/web/static/img/xrp_logo.svg` | the 178x56 navbar wordmark |
| `addons/web/static/img/xrp_logo_dark.svg` | the same, in white |
| `addons/web/static/img/xrp-icon.svg` | the square app mark |
| `addons/web/static/img/xrp-icon-{192,512}x192.png` | browser and PWA icons |
| `addons/web/static/img/favicon.ico` | the favicon |
| `addons/mail/static/src/img/xrpbot.png` | the mail assistant's avatar |

### The look

The web client is the same software it was forked from, but it is not
meant to look like it. A visual transform overrides the traits that make
the upstream product recognisable:

| Trait | Upstream | XRP | Why |
|---|---|---|---|
| Surface separation | drop shadow | 1px hairline + tint | A shadow reads as "web app"; a border reads as "instrument" |
| Corner radius | 4–6px | 2–3px | At this density a rounded row is a bubble |
| List row height | 40px | 32px | An operator reads 200 rows, not 12 |
| Table header | flat `#eee`, uppercase | tinted plane, sentence case | Uppercase slows scanning; pure grey is the tell of a stock theme |
| Neutrals | pure grey | grey carrying the brand hue | Tinted neutrals read as designed, not defaulted-out |
| Primary button | filled blue | filled teal, 30px tall | Consistent with the accent ramp |
| Secondary button | grey block | outlined | Quieter in a dense toolbar |
| Money columns | proportional | mono + `tabular-nums` | Columns of numbers have to line up |

The transform lives in two files that the build installs into the brand
addon:

- `addons/web_xrp/static/src/scss/theme/xrp_tokens.scss` — the primitives,
  the semantics and the component values
- `addons/web_xrp/static/src/scss/theme/xrp_transform.scss` — the overrides

They are loaded after the other theme files, so they win. Nothing in the
upstream markup changed: the transform only overrides classes.

The theme is one file: the tokens, the light theme, the dark theme and the
public surfaces. The asset compiler resolves an `@import` against the first
file in the bundle rather than against the file that asks for it, so a
cross-file import looks for its target inside the bootstrap directory. One
file also means the light theme, the dark theme and the portal all share
the same tokens, which is what keeps them one product.

### Dark mode

The upstream dark mode is a patch job: a few hundred `!important`
declarations over hardcoded greys, which is why its dark screens look like
the light ones with the lights off.

XRP's is built the other way round. The dark surfaces are a separate set of
tokens, and the same component rules are re-pointed at them. Two decisions
matter:

- **The surfaces carry the brand hue.** They are tinted near-blacks, not
  `#111` and not pure grey, so the dark theme belongs to the same product.
- **The accent gets lighter, not darker.** The brand teal is 3.4:1 on
  near-black, which fails; the accent ramp is walked up to `#5cbba5`, which
  is 7.1:1. The same reasoning lifts the status colours, which invert badly
  at their light-theme values.

### The public surfaces

The login page and the customer portal are the first thing an outside
person sees, and they get the same treatment as the backend: a bordered
plane instead of a floating card, the brand colour instead of the stock
blue, square corners, and the same density rules.

### Type

Rubik is the UI face. JetBrains Mono is the mono face the money columns
want, shipped as one variable file covering every weight, under the SIL
Open Font License 1.1.

Upstream's logo was an Odoo logo with a base64 PNG embedded in an `<image>`
element. The new wordmark is real vector geometry.

### Mail

The mail footers no longer say "Powered by" and link to upstream's website.
They are XRP's own signature, with no outbound link, and they still take the
company's `email_secondary_color` when one is set.

## What was not renamed

The upstream attribution is intact. `# Part of Odoo, Flectra.` still heads
every source file, because the LGPL requires it to stay visible. The
upstream `.mailmap` is kept too: it maps contributor aliases to their real
names.

Every URL on the upstream host keeps its original path. A rewritten path on
somebody else's server would 404, so `https://www.flectrahq.com/flectra-enterprise/upgrade`
still says `flectra`, even though the product around it is XRP.

See [NOTICE](NOTICE) for the full list of preserved references, including the
upstream website, the font and image CDNs, and the upstream translation
project.

## Layout

```
xrp/              the core server package (renamed from flectra/)
  addons/base/    the foundation module
  tools/          config, translate, js_transpiler, ...
  modules/        addon loading and the registry
addons/           the 53 kept addons
setup/            packaging: the launcher, rpm/deb/win32 recipes
```

## The modern shell

Eleven local addons sit on top of the upstream client. They are in
`addons/xrp_*` in this repository and in the built tree, and they are
installed by default. Each one is small and each one does one thing.

| Addon | What it does |
|---|---|
| `xrp_shell` | The layer over the client: the command palette (Ctrl+K), the toasts with their undo, the keyboard chords, the help overlay (?) |
| `xrp_tokens` | The design tokens: the primitives, the semantics and the component values, in one file |
| `xrp_dark` | The dark mode: a second set of tokens, the button in the system tray, and the choice remembered on the server |
| `xrp_quick` | The global search (Ctrl+/), and the quick-create it offers |
| `xrp_bulk` | The bulk sheet: a bar that says how many rows are selected, and a sheet that slides up from the bottom |
| `xrp_bulk_actions` | The actions the sheet offers: arsipkan, hapus, salin, tandai selesai |
| `xrp_sheet` | The spreadsheet paste: Ctrl+V into a list, with a panel that says what would happen before anything is written |
| `xrp_live` | The presence: a strip that says when somebody else has the same record open |
| `xrp_store` | The client-side record store, with the writes that are in flight |
| `xrp_pwa` | The installable application: the manifest, the service worker, the install button |
| `xrp_help` | The shortcut overlay |

Every one of them is in Indonesian, because the product is in Indonesian and
a button that says "Archive" in a product that says everything else in
Indonesian is a button that was not written for this product.

### The three that needed the most care

**The bulk sheet.** The list's `selection` is a getter that counts the
ticked records, and nothing tells anybody when that count changes: the list
redraws itself, but a bar that lives outside the list is not redrawn with it.
The count is read as a dependency, the way the list controller reads it.

**The dark mode.** The palette for the dark tokens was published on the
body, and not on the body when it is in dark mode. The light mode therefore
had the dark colours. It also kept its choice: the service that holds it
asked the server for the stored preference, but the launcher took the
service's own `start` method away, so the preference was never read and
never written.

**The spreadsheet paste.** The panel was never mounted: it was put into the
list's markup with an inheritance that created a second template, and
nothing bound to that template.

### How they are checked

Three scripts, all in this repository:

```
python3 verify.py       the tree: the rename, the manifests, the assets,
                        the language, and the engine's mistakes
python3 audit_owl.py    the engine's ways of quietly doing nothing
python3 acceptance.py   the product: every feature, against the running
                        server, the way a person would use it
```

`acceptance.py` presses the keys, ticks the rows, pastes the text and
switches the mode. It also measures the contrast of every word on every
screen it opens: twenty-four words were below the floor before it was
written, and there are none now.

## One addition to upstream

`xrp/addons/base/data/ir_module_category_enterprise_data.xml` declares the
seven application categories that upstream creates inside addons this edition
does not ship (`hr_timesheet`, `stock`, `mrp`, `mass_mailing`, `sale`,
`project`, `website`). Without them, loading `base` fails with a missing
external ID, because `base/data/ir_module_module.xml` lists every commercial
application and points each one at a category. No upstream file was changed.

## Running it

The runtime lives outside the repository, so the checkout can be rebuilt
without losing the running install:

```
/opt/xrp-runtime/
  venv/          the virtualenv, with the package installed in editable mode
  xrp.conf       the server's configuration, including the database password
  run-server.sh  the launcher the systemd unit runs
```

Two containers back it:

| Container | What it is | Port |
|---|---|---|
| `xrp-pg` | PostgreSQL, with the tuned configuration | 127.0.0.1:5432 |
| `xrp-mail` | Mailpit, which catches the outgoing mail | 127.0.0.1:1025, 8025 |

Both are bound to localhost. Only the HTTP port is public.

### The database

`postgresql.conf` is sized for the machine it runs on, not for the container's
defaults: `shared_buffers` 12 GB rather than 160 MB, `random_page_cost` 1.1
rather than 4, `max_connections` 200, and `pg_stat_statements` loaded so the
server's own profiler can see the queries.

### The PDF renderer

The server shells out to a `wkhtmltopdf` binary. wkhtmltopdf is unmaintained,
its rendering engine is a decade-old WebKit, and it executes the report's own
JavaScript and fetches its sub-resources.

A shim of the same name takes its place and renders with WeasyPrint, which
runs no JavaScript and makes no network requests. The server's report code is
untouched; the swap is one file on the PATH.

### The language

The product speaks Indonesian. The catalogues are already there — 86 percent
of the strings are translated — and `apply_indonesian.py` does the wiring:
the language is activated, the users and the company are set to it, the
timezone is Asia/Jakarta, and the date and number formats are the ones the
locale expects.

### The mail

`ir.mail_server` points at the local Mailpit, so outgoing mail is caught
rather than lost. The web UI is at http://127.0.0.1:8025.

## Known limitations

- **Test suites are not runnable as-is.** A few kept addons' test files
  import test-only addons that this edition does not ship (`test_mail`,
  `website`). Those imports fail at collection time. The runtime is
  unaffected.
- **`backend_theme_customizer.js` has a syntax error** in upstream (an
  `import` statement inside a function body). It was carried over unchanged
  rather than silently patched.
- **The module descriptions still name upstream's authors.** The addon
  manifests carry `author: FlectraHQ` and the upstream website, which the
  LGPL requires to stay. The visible brand — logo, colour, mail — is XRP's.
- **The Indonesian catalogues are 86 percent complete.** What is missing is
  the descriptions of addons this edition does not ship, which nobody reads.


## Licence

LGPLv3, as upstream. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
