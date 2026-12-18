# Adding a feature

This is the route a developer takes to get a new addon into XRP and into
the running product.

## The one rule that catches people

**A new addon lives in `/opt/repository/A-L-L-A-H/.rebrand-xrp/addons/`,
not in the tree.**

The tree at `/opt/repository/A-L-L-A-H/mw-xrp` is emptied and refilled from
the upstream clone on every build. Anything that lives only in the tree does
not survive it. This is not a convention; it is what the build does:

```python
# build_slim.py
if DEST.exists():
    for entry in sorted(DEST.iterdir()):
        if entry.name == ".git":
            continue
        if entry.is_dir() and not entry.is_symlink():
            shutil.rmtree(entry)
        else:
            entry.unlink()
```

So the product's own addons live next to the build scripts, and
`install_local_addons()` copies every directory it finds there into the
tree:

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

The addons that are already there:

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

## The shape of an addon

An addon is a directory under `addons/` with a manifest, an `__init__.py`,
and whatever it needs:

```
addons/
  xrp_bulk/
    __init__.py
    __manifest__.py
    models/
      __init__.py
      xrp_bulk.py
    static/
      src/
        js/
          bulk.js
        scss/
          bulk.scss
        xml/
          bulk.xml
    data/
      ir_cron_data.xml
    views/
      xrp_bulk_views.xml
    security/
      ir.model.access.csv
    i18n/
      id.po
```

## The manifest

```python
{
    "name": "XRP Bulk Actions",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
    What the addon does, and why it is the way it is.
    """,
    "assets": {
        "web.assets_backend": [
            "xrp_bulk/static/src/scss/bulk.scss",
            "xrp_bulk/static/src/xml/bulk.xml",
            "xrp_bulk/static/src/js/bulk.js",
        ],
    },
}
```

`category: "Hidden"` keeps the addon out of the Apps menu, which is what
the product's own addons want. An addon that a person should be able to
install from the Apps menu gets a real category.

The `depends` list has to be closed: if the addon imports `xrp.addons.<name>`
without declaring it, the build's dependency closure will not see it, and
the addon will fail to import in an install that does not happen to have
that other module.

## The server side

The Python imports are from the `xrp` package, not from `flectra`:

```python
from xrp import api, fields, models, tools, _
from xrp.osv import expression
```

The model is an ordinary ORM model:

```python
class XrpBulk(models.Model):
    _name = "xrp.bulk"
    _description = "XRP Bulk"

    name = fields.Char(string="Name", required=True, translate=True)
    partner_id = fields.Many2one("res.partner", string="Contact")
    amount = fields.Monetary(string="Amount")
```

**Every field a person reads is translatable.** The `translate=True`
attribute is what puts the label into the `.po` catalogue, and the
Indonesian wording has to be in the catalogue before the views pick it up
(see below).

## The client side

The JavaScript imports are from the `@xrp/` namespace, not from `@flectra/`:

```javascript
/** @xrp-module **/

import { Component, onMounted, useState } from "@xrp/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
```

The `@xrp-module` directive at the top is the transpiler directive. It is
what the build's own transpiler reads, and it is the renamed form of
`@flectra-module`.

### The templates are QWeb, compiled by OWL

The template goes in an XML file under `static/src/xml/`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<templates id="template" xml:space="preserve">
    <t t-name="xrp_bulk.BulkSheet">
        <div class="o_xrp_bulk">
            <t t-if="state.open">
                <span t-esc="state.message"/>
            </t>
        </div>
    </t>
</templates>
```

**OWL reaches a child component by a tag whose name starts with a capital.**
`t-component` is for a component that is only known at runtime, and it is
not what a static child is:

```xml
<t t-name="xrp_shell.Shell">
    <div class="xrp-shell">
        <CommandPalette/>
        <ToastContainer/>
    </div>
</t>
```

**A component's `props` is an array of names, never an object:**

```javascript
XrpShell.template = "xrp_shell.Shell";
XrpShell.props = [];
```

The component is bound to its template by name, and the name is the one in
the `t-name` attribute:

```javascript
CommandPalette.template = "xrp_shell.CommandPalette";
CommandPalette.props = [];
```

### The template has to be in the bundle the client loads

The templates go in the backend bundle itself, `web.assets_backend`. A
separate `web.assets_qweb` bundle is not one this product has — it was
never created, so the templates in it were never loaded and the component
had no template to draw.

```python
"assets": {
    "web.assets_backend": [
        "xrp_shell/static/src/xml/palette.xml",
        "xrp_shell/static/src/xml/toast.xml",
        "xrp_shell/static/src/xml/shell.xml",
    ],
},
```

### The stylesheet order matters

The stylesheets come last in the list, so they draw over the application's
own styles rather than under them. And the theme itself has to come after
the upstream's own stylesheets, which are registered late in the bundle and
paint some of the navbar with `!important`.

If a rule in the theme is being overridden by something in the upstream's
`style.scss`, the fix is not a stronger selector. It is a separate file
registered after it — which is what `xrp_layout_fixes.scss` is.

## Registering the addon

The addon needs to be in the keep-set, or the build will copy it but the
closure will not know about it.

The keep-set lives in `keep-final.json`:

```json
{
  "kept": [ "...", "xrp_bulk", "..." ],
  "dropped": [ "..." ],
  "seeds": [ "..." ],
  "total_modules": 625
}
```

The set is computed, not hand-picked. `dep_closure.py` walks the `depends`
graph to closure and `find_code_deps.py` resolves the code-level imports
on top of it. When a new addon is added, the closure is recomputed rather
than the list edited by hand — otherwise the set stops being closed and
something fails to import in an install nobody tested.

The addon's name in the keep-set is this product's name, not the upstream's.
`rename_map.py` maps between the two, and the build, the keep-set and the
closure tool all import it, so the three cannot drift apart:

```python
RENAMED_ADDONS = {
    "web_flectra": "web_xrp",
}
```

## Building and installing

Build the tree:

```bash
cd /opt/repository/A-L-L-A-H/.rebrand-xrp
python3 run.py
```

The build is idempotent, so running it twice produces the same tree.

Install the addon into the running database:

```bash
cd /opt/repository/A-L-L-A-H/mw-xrp
/opt/xrp-runtime/venv/bin/python setup/xrp -c /opt/xrp-runtime/xrp.conf \
    -d xrplive -i xrp_bulk --stop-after-init
```

Then restart the service:

```bash
systemctl restart xrp
```

## The translations

Two things have to be true for an interface to be in Indonesian, and the
second one is the one people miss.

### The entry has to carry a marker

The compiler only takes a term from a `.po` when the entry carries one of
two markers: `openerp-web` or `xrp-javascript`. The upstream's modern
catalogues carry neither, so without the marking the login page is in
English even with the language activated.

`mark_web_translations.py` adds the marker to the entries that are rendered
by the client — the ones that reference a view, a template or a script. It
rewrites the file entry by entry rather than line by line, because a
marker's place in an entry matters:

```python
def mark(entry):
    last_comment = -1
    for i, line in enumerate(entry):
        if line.startswith("#."):
            last_comment = i
    entry.insert(last_comment + 1, f"#. {marker_for(entry)}")
    return entry
```

The marker belongs with the entry's other extractor comments — after the
`#.` comments that say which module the term belongs to and before the
references. An entry that has been through here before must not pick up a
second marker.

A new addon's own catalogue has to be written with the markers already in
it, or it has to go through the marking pass.

Every entry also needs a module comment — `#. module: xrp_bulk` — and a
reference. An entry without the module comment is read but thrown away,
because the importer needs to know which module a term belongs to.

### A view's translated arch has to be pushed

**A view's translated arch is written once, when the module is updated, and
kept afterwards.**

So a word changed in a catalogue has to be pushed into the views afterwards,
or the view keeps the wording it was translated with the first time round.
This is why the login page can say "Email" on a screen that is otherwise in
Indonesian, even after the catalogue was changed to say "Surel".

`apply_indonesian.py` drops the stored arch for the language and
re-translates the views from the catalogue:

```sql
UPDATE ir_ui_view
   SET arch_db = arch_db - %s
 WHERE arch_db ? %s
```

**The order matters.** The catalogues are filled in first, because the views
are translated from them. Do it the other way round and the views keep the
old wording.

So the sequence after changing a word in a catalogue is:

1. Fill in the catalogue.
2. Push it into the views.

## A note on the server header

Every source file carries the upstream's header:

```python
# Part of Odoo, XRP. See LICENSE file for full copyright and licensing details.
```

The `# Part of Odoo, Flectra.` line upstream ships becomes `# Part of Odoo,
XRP.` in this tree, because the build's rewrite treats it as ordinary text.
The attribution that matters — the `LICENSE`, the `COPYRIGHT`, the
`.mailmap`, and every upstream URL — is preserved byte-identical and must
stay that way.

## Checking the work

`verify.py` checks the tree and exits non-zero if anything fails:

```bash
python3 verify.py
```

It checks, in order:

1. no path carries the upstream product name
2. no text file carries it, except the preserved upstream references
3. every Python file compiles
4. every XML file is well formed (except the fixtures upstream also breaks)
5. every addon manifest parses
6. every asset path a manifest lists exists on disk
7. every upstream URL is byte-identical to the upstream tree

Check 6 is the one that catches a mistyped asset path, and check 7 is the
one that catches an accidental rewrite of somebody else's URL.
