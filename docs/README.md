# XRP

XRP is an ERP and CRM server. It runs accounting, sales, purchase, stock and
manufacturing in one PostgreSQL-backed process, with a web client, a JSON-RPC
API and a customer portal.

It is a fork of [Flectra](https://gitlab.com/flectra-hq/flectra) (branch
`3.0`), which is itself a fork of Odoo 16. The code is upstream's, under the
LGPLv3. This repository holds the slice, the rename and the operational notes.

This page is the front door. It says what the product is, what is different
about it, how to run it and where to log in. The other pages go deeper:

| Page | What it covers |
|---|---|
| [architecture.md](architecture.md) | how the tree is put together, what the build does, how the runtime is laid out |
| [keyboard.md](keyboard.md) | the shortcuts, what each one does, how the chords work |
| [design-tokens.md](design-tokens.md) | the ramps, the semantics, light and dark |
| [adding-a-feature.md](adding-a-feature.md) | how a developer adds an addon and gets it into the build |

## Who it is for

An operator who lives in the interface eight hours a day, and the developer
who maintains it. The interface is built for the first person: dense tables,
a command palette, a keyboard that does not need the mouse, toasts that say
what happened and offer to take it back.

The second person maintains a fork, so the documentation says why things are
the way they are rather than restating what the code does.

## What is different from the upstream

Four things, and they are the reason this fork exists.

### It speaks Indonesian only

The upstream ships around 90 languages. This one ships `id.po` and nothing
else. Every other catalogue is removed at build time. The language is
activated, the users and the company are set to it, the timezone is
`Asia/Jakarta`, and the date and number formats are the ones the Indonesian
locale expects — `dd/MM/yyyy`, a comma for the decimal point, a dot for the
thousands separator. The currency is Indonesian rupiah.

### It is a slice, not a fork of everything

101 addons are kept out of the upstream's set. The tree is about 115 MB
rather than the upstream's much larger one, and about 700 MB of the
upstream's bulk is translation catalogues in languages this product does not
speak.

The keep-set is computed, not hand-picked: the `depends` graph in every
`__manifest__.py` is walked to closure, and the code-level imports are
resolved on top of that. The set is closed under dependencies in both
directions, so nothing in it can fail to import.

### It is renamed, in five coupled namespaces at once

The product name appears in five places that have to agree with each other,
because the server, the browser bundle and the translation extractor all
read them:

| Namespace | Before | After |
|---|---|---|
| Python package | `flectra` | `xrp` |
| JavaScript global | `globalThis.flectra` | `globalThis.xrp` |
| JS module namespace | `@flectra/owl` | `@xrp/owl` |
| Transpiler directive | `@flectra-module` | `@xrp-module` |
| QWeb document root | `<flectra>` | `<xrp>` |

The brand addon `addons/web_flectra/` became `addons/web_xrp/`.

**What was not renamed:** the upstream attribution. `LICENSE`, `COPYRIGHT`,
the `.mailmap` and every upstream URL are byte-identical to upstream. A URL
on somebody else's server keeps its own path — rewriting
`https://www.flectrahq.com/flectra-enterprise/upgrade` would produce a link
that 404s. The LGPL requires the attribution to stay, and it does.

### It looks like a different product

The brand colour is `#0e7c66`, a deep teal-green. The wordmark is cut from
Rubik as vector paths, so it needs no webfont at runtime and stays sharp at
every size.

The client is the same software it was forked from, but it is not meant to
look like it. The traits that make the upstream recognisable are overridden:
shadows become hairlines, 4–6px corners become 2–3px, 40px rows become 32px,
uppercase table headers become sentence case, and the pure greys become
neutrals that carry the brand hue.

Dark mode is a real second set of colours rather than a filter, and the
whole system is documented in [design-tokens.md](design-tokens.md).

## The shell

Three pieces sit above the application, in the `xrp_shell` addon:

- **The command palette**, opened with the modifier and `k` — the key every
  other application uses. It searches the menu, the client-side actions, and
  the records of the six models a person looks for most. It is a layer of
  its own, mounted into the document rather than into the application's tree,
  so it draws above the navbar, the dialogs and the overlay.
- **The toasts**, which confirm what happened and offer to take it back. A
  record that was archived and not taken back is gone; the toast is the
  difference between an interface that reports and one that is silent.
- **The keyboard**, which holds the shortcuts. A chord is two keys in a row:
  `g` says "I am going somewhere" and the second key says where. The first
  key is remembered for 1.5 seconds.

The full list is in [keyboard.md](keyboard.md).

Two upstream surfaces are hidden: the tour pointer and the onboarding panels.
They belong to the upstream's product tour, which this product does not run.

## How to run it

### The running system

The server runs under systemd as `xrp.service`:

```bash
systemctl status xrp
journalctl -u xrp -f
```

The unit's working directory is `/opt/repository/A-L-L-A-H/mw-xrp`. The
virtualenv and the configuration live outside the repository, so the checkout
can be rebuilt from scratch without losing the running install:

```
/opt/xrp-runtime/
  venv/          the virtualenv, with the package installed in editable mode
  xrp.conf       the server's configuration, including the database password
  run-server.sh  the launcher the systemd unit runs
```

`xrp.conf` is mode 600 because it holds the database password.

### The containers

Two containers back it. Both are bound to localhost.

| Container | What it is | Ports |
|---|---|---|
| `xrp-pg` | PostgreSQL 15, with the tuned configuration | `127.0.0.1:5432` |
| `xrp-mail` | Mailpit, which catches the outgoing mail | `127.0.0.1:1025` (SMTP), `127.0.0.1:8025` (web UI) |

Nothing is sent out. The mail is caught at the Mailpit web UI, and
`ir.mail_server` points at it.

### The application

The application runs on port 8069 and is reachable on the public address.
The database and the mail catcher are not: only the HTTP port is exposed.

```
http://<host>:8069
```

### Where the login is

The login page is at the root of the application:

```
http://<host>:8069/web/login
```

On a fresh database the administrator is `admin` / `admin`. The runtime
database has the password set separately, by
`scripts/reset_passwords.py`.

### Rebuilding from upstream

The tree at `/opt/repository/A-L-L-A-H/mw-xrp` is produced by the build in
`/opt/repository/A-L-L-A-H/.rebrand-xrp/`:

```bash
cd /opt/repository/A-L-L-A-H/.rebrand-xrp
python3 run.py
```

The build empties the tree and refills it from the upstream clone at
`/opt/repository/A-L-L-A-H/.upstream-flectra`. It is idempotent: running it
twice produces the same tree. It refuses to run when the clone is missing,
rather than emptying the tree and copying nothing.

The steps, what each one does and why the order matters, are in
[architecture.md](architecture.md).

## The data

The runtime database holds enough to judge the product without it being an
empty shell:

| | |
|---|---|
| Modules installed | 59 |
| Indonesian accounts | 115 |
| Invoices | 1 — `INV/2026/00001`, for 20,700,000 rupiah |
| Company language | Indonesian |
| Company timezone | `Asia/Jakarta` |
| Date format | `dd/MM/yyyy` |
| Decimal separator | `,` |
| Thousands separator | `.` |
| Currency | Indonesian rupiah (IDR) |

The accounting chart is the Indonesian one, from `l10n_id`, on the local
code format.

## Adding something to it

New work goes in an addon under
`/opt/repository/A-L-L-A-H/.rebrand-xrp/addons/`, never straight into the
tree. The tree is emptied on every build, so anything that lives only in the
tree does not survive it. `build_slim.py`'s `install_local_addons()` copies
every directory it finds there into the tree.

[adding-a-feature.md](adding-a-feature.md) walks through the whole thing:
the manifest, the module, the assets, the translations, and the step people
usually miss — a view's translated arch is written once and kept afterwards,
so a word changed in a catalogue has to be pushed into the views afterwards.

## Licence

LGPLv3, as upstream. The upstream attribution is preserved: the `LICENSE`,
the `COPYRIGHT`, the `.mailmap`, and every upstream URL.
