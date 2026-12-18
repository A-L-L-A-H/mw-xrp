# Keyboard

The keyboard service lives in the `xrp_shell` addon, at
`addons/xrp_shell/static/src/js/keyboard/keyboard_service.js`. It holds the
shortcuts; the shell draws the things the shortcuts open.

## The shortcuts

| Keys | What it does |
|---|---|
| `Ctrl`/`Cmd` + `K` | Open the command palette |
| `?` | Show the keyboard cheatsheet |
| `g` then `d` | Go to the dashboard |
| `g` then `i` | Go to the invoices |
| `g` then `o` | Go to the sales orders |
| `g` then `c` | Go to the contacts |
| `g` then `p` | Go to the products |
| `g` then `t` | Go to the tasks |
| `c` then … | Create (the chord is registered; the second key is not bound yet) |

Inside the palette:

| Keys | What it does |
|---|---|
| `↑` / `↓` | Move the selection |
| `Enter` | Run the selected command |
| `Esc` | Close the palette |

## The palette

`Ctrl`/`Cmd` + `K` is the key every other application uses, so a person who
has typed it once will type it again. It is the only shortcut that carries a
modifier, and the keyboard service handles it itself rather than through the
shortcut list:

```javascript
if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && key.toLowerCase() === "k") {
    ev.preventDefault();
    ev.stopPropagation();
    this.openPalette();
    return;
}
```

It searches three kinds of thing:

- **The menu.** The menu is a tree of ids, so the service walks it and turns
  every node with an action into a command. The path to the node is shown
  beside its name, so a nested menu reads as `Sales ▸ Orders`.
- **The client-side actions.** The action registry holds the commands that
  are not a view but an instruction — opening a new tab, and the like.
- **The records of six models.** `res.partner`, `sale.order`,
  `account.move`, `product.product`, `project.task` and `crm.lead` — the
  ones a person looks for most. The search is on the display name and it is
  limited to eight rows per model, so it stays quick against a large table.

A model the person cannot read is not an error worth showing: the source
catches it and returns nothing, because the palette is not the place for it.

### The palette is a layer of its own

It is mounted into the document rather than into the application's tree, so
it draws above the navbar, the dialogs and the overlay. The host is a child
of the body, so the shell's own stacking context is the document's and not
the application's:

```javascript
const host = document.createElement("div");
host.id = "xrp_shell_root";
host.className = "xrp-shell-root";
document.body.appendChild(host);
```

The mount happens in the web client's `setup()`, rather than on mount,
because it has to happen before the client renders its first screen. A
palette that appears a moment after the page does reads as a flash rather
than as a thing that was always there.

### Ranking

The ranking is a small fuzzy matcher, in `palette/fuzzy.js`. The order of
the checks is what decides the result:

| Match | Score |
|---|---|
| The whole text, exactly | 1000 |
| The text starts with the query | 500 minus the length |
| The query appears in the text | 300, less the offset |
| The characters appear in order | A running score |

In the in-order case, a character that continues a run is worth more than
one that starts a new one, and a character at the start of a word is worth
the most. The earlier the match, the better; the shorter the text, the
better.

The keywords beside a command's name are searched too, but at 0.4 of the
weight: the name is worth more than the words that happen to be attached
to it.

A command that does not match is dropped. The rest keep their order among
themselves, because the source's order is the author's order and it is
usually the better one.

## The chords

A chord is two keys in a row. The first key says "I am going somewhere" and
the second key says where. `g` then `i` is the invoices, `g` then `d` is the
dashboard.

**The first key is remembered for 1.5 seconds.** After that the chord is
forgotten and the first key does nothing, so a person who wanders off
mid-chord does not find a stray `g` waiting for them later:

```javascript
this.pendingChord = key;
this.chordTimer = setTimeout(() => this.resetChord(), 1500);
```

**A chord that did not lead anywhere lets the key go back to whatever it
would normally do.** This is why the second key of a chord is consumed even
when there is no match for it:

```javascript
if (this.pendingChord) {
    const chord = this.pendingChord;
    this.resetChord();
    const shortcut = this.find(`${chord} ${key}`);
    if (shortcut) {
        ev.preventDefault();
        ev.stopPropagation();
        shortcut.run();
    }
    // A chord that did not lead anywhere lets the key go back to
    // whatever it would normally do.
    return;
}
```

**The chord does not hard-code a destination.** Which action a key stands
for depends on what is installed, so the chord goes through the palette's
own sources and takes the first match:

```javascript
async function openByKeyword(client, keywords) {
    const sources = commandSourceRegistry.getAll();
    const results = await Promise.all(
        sources.map(async (source) => {
            try {
                return await source.fetch();
            } catch (error) {
                return [];
            }
        })
    );
    const needle = keywords.toLowerCase().split(/\s+/);
    const all = results.flat();
    const match = all.find((command) => {
        const haystack = `${command.name || ""} ${command.keywords || ""}`.toLowerCase();
        return needle.some((word) => haystack.includes(word));
    });
    if (match) {
        await match.run();
    }
}
```

That is why `g` then `i` opens the invoices even though the invoice model's
name is localised: the keywords are matched against the command's name and
its keywords, and the first match wins.

## Shortcuts while typing

A shortcut must not fire while the person is in a field, except for the ones
that are meant to work there — the palette and the help are both useful
while typing.

```javascript
isTyping(ev) {
    const el = ev.target;
    if (!el) {
        return false;
    }
    if (el.isContentEditable) {
        return true;
    }
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return true;
    }
    return false;
}
```

A shortcut carries an `allowInInput` flag when it should fire anyway. The
cheatsheet does:

```javascript
keyboard.add({
    keys: "?",
    label: "Show the keyboard shortcuts",
    group: "General",
    allowInInput: true,
    run: () => client.env.bus.trigger("XRP_SHORTCUT_HELP"),
});
```

**Any other modifier means the person is doing something else.** A browser
shortcut, a copy, a paste — the service gets out of the way:

```javascript
if (ev.ctrlKey || ev.metaKey || ev.altKey) {
    return;
}
```

## The toasts

The toasts confirm what happened and, where the action can be taken back,
offer to take it back.

```javascript
toastService.success("Archived");
toastService.show("...", { undo: async () => { ... } });
```

| Method | Type | Timeout |
|---|---|---|
| `show(message, options)` | `info` | 5 seconds |
| `success(message, options)` | `success` | 5 seconds |
| `warning(message, options)` | `warning` | 5 seconds |
| `danger(message, options)` | `danger` | 8 seconds |

A danger toast lasts longer, because a person who has just lost something
needs longer to read it.

A toast that carries an `undo` callback shows a button that runs it. The
undo is guarded against being pressed twice: the toast goes into an
`undoing` state while the callback runs, and if the callback throws, the
state is cleared and the toast stays on screen so the person can try again.

**A record that was archived and not taken back is gone.** The toast is the
difference between an interface that reports and one that is silent.

## The bus

The shell is mounted into the document rather than into the client's tree,
so the two talk over the bus rather than through a component reference.

| Event | Who listens |
|---|---|
| `XRP_PALETTE_TOGGLE` | The palette, opens or closes it |
| `XRP_PALETTE_OPEN` | The palette, opens it |
| `XRP_SHORTCUT_HELP` | The cheatsheet |

The keyboard service reaches the palette through the bus for the same
reason:

```javascript
openPalette() {
    if (this.bus) {
        this.bus.trigger("XRP_PALETTE_TOGGLE");
    }
}
```

## Registering a shortcut

The service the client holds is the one that listens for the keys. The
registry hands each holder its own instance, so the shortcuts have to be
registered on the client's copy, not on the module's:

```javascript
patch(WebClient.prototype, {
    setup() {
        super.setup(...arguments);
        this.keyboard = useService("keyboard");
        registerShortcuts(this);
    },
});

function registerShortcuts(client) {
    const keyboard = client.keyboard;
    keyboard.add({
        keys: "?",
        label: "Show the keyboard shortcuts",
        group: "General",
        allowInInput: true,
        run: () => client.env.bus.trigger("XRP_SHORTCUT_HELP"),
    });
}
```

The `keys` string is the literal key, or the two keys of a chord separated
by a space: `"g i"`. A shortcut that opens a chord carries `chord: true` and
an empty `run`, because the first key of a chord does not do anything on its
own:

```javascript
const chords = [
    { key: "g", label: "Go somewhere" },
    { key: "c", label: "Create" },
];
for (const chord of chords) {
    keyboard.add({
        keys: chord.key,
        label: chord.label,
        group: "General",
        chord: true,
        run: () => {},
    });
}
```
