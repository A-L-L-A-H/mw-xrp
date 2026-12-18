# Design tokens

The token system lives in one file:
`addons/web_xrp/static/src/scss/theme/xrp_theme.scss`, installed by
`apply_visual_transform.py` at build time.

The tokens and the component rules are in the same file rather than in two,
because the asset compiler resolves an `@import` against the first file in
the bundle rather than against the file that asks for it. A cross-file
import would look for its target inside the bootstrap directory. One file
also means the light theme, the dark theme and the customer portal share
the same tokens, which is what keeps them one product.

## The three layers

The system follows a three-layer contract.

| Layer | What it is | Examples |
|---|---|---|
| **Primitives** | The raw ramps. A colour with no meaning attached | `$xrp-gray-500`, `$xrp-accent-300` |
| **Semantics** | What a role is, in one theme | `$xrp-surface-canvas`, `$xrp-text-secondary`, `$xrp-danger` |
| **Components** | What a specific control uses | `$xrp-row-height`, `$xrp-control-height` |

A component reaches for a semantic, never for a primitive. That is what
makes the dark theme possible: the dark theme redefines the semantics, and
the component rules do not change.

## Primitives

### The neutral ramp

Warm-tinted neutrals. The hue matches the accent, so the greys read as part
of the same family rather than as default grey.

| Token | Value | Where it is used |
|---|---|---|
| `$xrp-gray-50` | `#f7f9f8` | The canvas, the zebra stripe |
| `$xrp-gray-100` | `#eff3f2` | The sunken plane, the app background tint |
| `$xrp-gray-200` | `#e2e8e7` | The subtle border |
| `$xrp-gray-300` | `#cbd4d3` | The default border |
| `$xrp-gray-400` | `#9aa6a5` | The strong border, the muted text |
| `$xrp-gray-500` | `#6f7d7c` | The tertiary text |
| `$xrp-gray-600` | `#52605f` | The secondary text |
| `$xrp-gray-700` | `#3c4847` | |
| `$xrp-gray-800` | `#28312f` | The navbar's border |
| `$xrp-gray-900` | `#161d1c` | The primary text, the inverse surface |

### The accent ramp

The brand is `#0e7c66`. These are its steps.

| Token | Value | Where it is used |
|---|---|---|
| `$xrp-accent-50` | `#eaf5f2` | The selected row, the facet fill |
| `$xrp-accent-100` | `#cbe9e1` | The focus ring, the selected row on hover |
| `$xrp-accent-200` | `#97d4c4` | The facet border |
| `$xrp-accent-300` | `#5cbba5` | The app card border on hover; the dark theme's accent |
| `$xrp-accent-400` | `#2ea18a` | |
| `$xrp-accent-500` | `#0e7c66` | The brand colour; the primary button's border |
| `$xrp-accent-600` | `#0b6353` | The primary button's fill |
| `$xrp-accent-700` | `#094c40` | The primary button on hover |
| `$xrp-accent-800` | `#07372f` | |
| `$xrp-accent-900` | `#05231e` | |

The brand colour is `#0e7c66` — a deep teal-green. It reads as ledger ink
rather than as a dashboard, and it clears WCAG AA for body text on white at
5.13:1. The upstream's blue was 2.88:1, which fails.

## Semantics

### The surface stack

Five planes, each one step apart. This is what replaces the upstream's
shadow-and-card separation.

| Token | Value | What it is |
|---|---|---|
| `$xrp-surface-canvas` | `$xrp-gray-50` | The app background |
| `$xrp-surface-raised` | `#ffffff` | The content plane |
| `$xrp-surface-overlay` | `#ffffff` | Menus, dialogs, popovers |
| `$xrp-surface-sunken` | `$xrp-gray-100` | Table headers, wells, inactive tabs |
| `$xrp-surface-inverse` | `$xrp-gray-900` | The navbar |

### Text

| Token | Value | What it is |
|---|---|---|
| `$xrp-text-primary` | `$xrp-gray-900` | The content |
| `$xrp-text-secondary` | `$xrp-gray-600` | The table headers, the secondary buttons |
| `$xrp-text-tertiary` | `$xrp-gray-500` | The field labels, the notebook tabs |
| `$xrp-text-muted` | `$xrp-gray-400` | The least important text |
| `$xrp-text-inverse` | `#ffffff` | The text on the inverse surface |

### Borders

| Token | Value | What it is |
|---|---|---|
| `$xrp-border-subtle` | `$xrp-gray-200` | The content plane's edge, the row separators |
| `$xrp-border-default` | `$xrp-gray-300` | The default control border |
| `$xrp-border-strong` | `$xrp-gray-400` | The hovered control border |
| `$xrp-border-accent` | `$xrp-accent-500` | The focused control border |

### Status

Subdued, so a screen can be read for eight hours without the status
colours shouting.

| Token | Value |
|---|---|
| `$xrp-success` | `#1f7a4d` |
| `$xrp-warning` | `#9a6b01` |
| `$xrp-danger` | `#b3261e` |
| `$xrp-info` | `#1d5f8a` |

### Radius

Sharp. This is the single most visible change from the stock theme.

| Token | Value |
|---|---|
| `$xrp-radius-sm` | 2px |
| `$xrp-radius` | 3px |
| `$xrp-radius-lg` | 4px |

A 4px radius on a 40px row is a rounded pill. At this density it reads as a
bubble. The radius goes to 2px, and only form fields keep 3px.

### Spacing

A 4px scale. The dense surfaces use the small steps.

| Token | Value |
|---|---|
| `$xrp-space-xs` | 4px |
| `$xrp-space-sm` | 8px |
| `$xrp-space-md` | 12px |
| `$xrp-space-lg` | 16px |
| `$xrp-space-xl` | 24px |
| `$xrp-space-2xl` | 32px |
| `$xrp-space-3xl` | 48px |

### Elevation

One hairline, not a stack of shadows. A shadow is used only where an
element genuinely floats over the page.

```scss
$xrp-shadow-overlay: 0 1px 2px rgba(22, 29, 28, .06), 0 8px 24px rgba(22, 29, 28, .10);
```

### Type

```scss
$xrp-font-sans: 'Rubik', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
$xrp-font-mono: 'JetBrains Mono', 'SF Mono', Menlo, Monaco, Consolas, monospace;
```

| Token | Value |
|---|---|
| `$xrp-size-xs` | 11px |
| `$xrp-size-sm` | 12px |
| `$xrp-size-base` | 13px |
| `$xrp-size-md` | 14px |
| `$xrp-size-lg` | 16px |
| `$xrp-size-xl` | 20px |
| `$xrp-size-2xl` | 26px |

## Components

The values a component uses, named for the role they play.

| Token | Value | What it is |
|---|---|---|
| `$xrp-row-height` | 32px | A list row |
| `$xrp-control-height` | 30px | A button or an input |
| `$xrp-navbar-height` | 48px | The app bar |
| `$xrp-sidebar-width` | 232px | The sidebar |

The row height is the one that matters most. 40px is the upstream default;
32px fits a third more rows on screen, and the row is the unit an operator
actually works in.

## The type

Rubik is the UI face. It is a geometric humanist: distinct at 12px in a
dense table, and not the Lato or system-font default every other ERP looks
like.

JetBrains Mono is the mono face the money columns want. It is shipped as
one variable file covering every weight, under the SIL Open Font License
1.1, so it can be redistributed.

**The numerals are tabular**, so money and quantities line up in a column:

```scss
.o_list_view .o_list_table td.o_list_number,
.o_list_view .o_list_table td[data-field-type='monetary'],
.o_form_view .o_field_widget[name='amount_total'],
.o_form_view .o_field_widget[name='price_unit'],
.o_form_view .o_field_widget[name='amount_untaxed'],
.o_form_view .o_field_widget[name='amount_tax'] {
    font-family: $xrp-font-mono;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
}
```

## Dark mode

The dark theme is a real second set of colours, not a filter and not an
inverted picture of the light one. Every surface, every text step and every
border is given its own value, and the dark values are lifted where the
light ones would fall below the contrast floor on a near-black ground.

### The dark surfaces

| Token | Value |
|---|---|
| `$xrp-dark-canvas` | `#101614` |
| `$xrp-dark-raised` | `#161e1b` |
| `$xrp-dark-overlay` | `#1c2522` |
| `$xrp-dark-sunken` | `#131a18` |
| `$xrp-dark-inverse` | `#0b100f` |

The surfaces carry the brand hue. They are tinted near-blacks, not `#111`
and not pure grey, so the dark theme belongs to the same product.

### The dark text and borders

| Token | Value |
|---|---|
| `$xrp-dark-text-primary` | `#e8efec` |
| `$xrp-dark-text-secondary` | `#a7b5b1` |
| `$xrp-dark-text-tertiary` | `#7d8c88` |
| `$xrp-dark-text-muted` | `#5c6a66` |
| `$xrp-dark-border-subtle` | `#232e2b` |
| `$xrp-dark-border-default` | `#2f3b37` |
| `$xrp-dark-border-strong` | `#43514d` |

### The dark accent

| Token | Value |
|---|---|
| `$xrp-dark-accent` | `#5cbba5` |
| `$xrp-dark-accent-hover` | `#7bc9b6` |
| `$xrp-dark-accent-fg` | `#08110e` |
| `$xrp-dark-accent-tint` | `#17302a` |
| `$xrp-dark-accent-line` | `#2d5a4e` |

**The accent gets lighter, not darker.** `#0e7c66` is 3.4:1 on near-black,
which is unreadable for body text; `#5cbba5` is 7.1:1. The accent ramp is
walked up rather than down.

### The dark status colours

| Token | Value |
|---|---|
| `$xrp-dark-success` | `#52b788` |
| `$xrp-dark-warning` | `#d9a441` |
| `$xrp-dark-danger` | `#e8776d` |
| `$xrp-dark-info` | `#62a9d6` |

The same reasoning lifts the status colours, which invert badly at their
light-theme values: the light-theme values sit at 4.5:1 on white, and
inverting that on a near-black ground puts them below the floor.

Links are the same story. The upstream dark theme keeps the light blue,
which is 3.2:1 on near-black; the accent is used instead, so a link reads as
a link.

### How the mode is applied

The mode is a per-user preference, stored in `ir.config_parameter` under
`xrp.dark_mode`. The value in the database is `"1"` or `"0"`; the mode in
memory is one of three names, because `system` is a third thing and neither
`1` nor `0` describes it.

The theme is applied by putting a class on the body. The class is
`f_dark_mode`, which is the class the brand theme already uses for its own
dark rules, so the two agree about what dark means instead of fighting over
it.

```javascript
apply() {
    const body = document.body;
    if (!body) {
        return;
    }
    const dark = this.isDark;
    body.classList.toggle(DARK_CLASS, dark);
    // The mode itself is also published, because the stylesheet can
    // then tell "dark because asked" from "dark because the machine
    // says so", which is the difference between a person who chose
    // and a person who did not.
    body.dataset.xrpTheme = this.state.mode;
    body.dataset.xrpThemeResolved = this.state.resolved;
}
```

`system` is not a third palette but a rule: the page follows the operating
system, and the operating system is watched through
`(prefers-color-scheme: dark)`. A person who turns their machine to dark at
dusk gets the client with them, without having to think about it.

The toggle button lives in the navbar, in the system tray. The convention
every product uses is followed: the button shows the sun when the page is
dark, because clicking it brings the light back, and the moon when the page
is light. The glyph is the thing on the other side of the click, not the
thing on the screen now.

## The mark

The brand colour is `#0e7c66` and the wordmark is cut from Rubik, so the
mark and the interface are one typeface.

The wordmark is drawn as vector paths from the typeface, so it needs no
webfont at runtime and stays sharp at every size.

**The letter spacing is optical** — measured between the outlines, not
between the glyph origins. Rubik's `X` has almost no side bearing (10 units
on each side) while `R` and `P` have a lot (68 and 68 on the left, 30 and 25
on the right). Spacing by advance would render the name as "X RP".

The gap is 0.075 of the cap height:

```python
GAP = 0.075
```

**The mark on its own is the app icon.** It is scaled by the cap height
rather than by the glyph's bounding box, so the mark is not clipped at the
top.

The wordmark is 178×56. The mark is set slightly larger than the letters
(`MARK_CAP = 34` against `CAP = 30`), which gives the name a centre of
gravity without splitting it into two words.

## What was overridden, and why

The client is the same software it was forked from, but it is not meant to
look like it. The transform overrides the traits that make the upstream
recognisable. Nothing in the upstream markup changed: the transform only
overrides classes.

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
| Form sheet title | centred on a large white field | left-aligned on a tinted plane | The record's identity reads as a header, not as a hero |
| Field label gutter | wide | tightened | The value column starts sooner, which matters on a 13-inch screen |
| Notebook tabs | large and floaty | compact strip with an underline | |
| Scrollbar | stock | visible and thin | A long list reads as a list with more below it |
| First row | inset shadow | hairline | The shadow is a scroll-affordance trick |

### The public surfaces

The login page and the customer portal are the first thing an outside person
sees, and they get the same treatment as the backend: a bordered plane
instead of a floating card, the brand colour instead of the stock blue,
square corners, and the same density rules.

The portal is a separate addon from the brand one and does not depend on
it, so its stylesheet carries its own copy of the tokens and is registered
in the portal's own asset bundle, by `apply_portal_theme.py`.

## The order the stylesheets load in

The theme has to load after the other theme files, so it overrides them
rather than being overridden by them. `apply_visual_transform.py` inserts
its entry into the manifest at an anchor and refuses to run if the anchor
has moved:

```python
BACKEND_MANIFEST_ANCHOR = "            'web_xrp/static/src/scss/sidebar.scss',\n"
```

The layout corrections are a file of their own rather than a continuation
of the theme, because they have to load after the theme *and* after the
upstream's own `style.scss`. That file is registered late in the bundle and
paints the navbar's entries with `!important`, so a rule in the theme loses
to it.

The corrections land at the very end of the backend bundle, after
`preloader.scss`.

## Where the colour is defined

The brand colour is defined once per layer and the layers agree:

- `addons/web/static/src/scss/primary_variables.scss` — the core variables
- `addons/web_xrp/static/src/scss/theme_primary_variables.scss` — the
  theme's own copy, which is loaded after the core and therefore wins
- `addons/web_xrp/data/colors.scss` — the runtime value the theme
  customizer reads and rewrites when a person picks a different accent

**Vendored libraries are left as upstream shipped them.** Bootstrap's own
variables are part of its public API, and patching a colour into them
breaks the promise that the file is the upstream release.

The upstream blue was hardcoded in 31 files — stylesheets, mail templates,
the login page, the mail client and a couple of Python defaults.
`apply_brand_colour.py` replaces it, and skips anything under a `lib`,
`node_modules`, `dist` or `vendor` directory, and every binary suffix.
