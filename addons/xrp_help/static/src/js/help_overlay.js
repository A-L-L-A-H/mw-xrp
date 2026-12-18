/** @xrp-module **/

import { Component, mount, onPatched, onWillUnmount, reactive, useRef, useState } from "@xrp/owl";
import { templates } from "@web/core/assets";
import { registry } from "@web/core/registry";
import { useBus, useService } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { WebClient } from "@web/webclient/webclient";

/**
 * The event the shell's keyboard fires when the person asks for help.
 *
 * The keyboard belongs to the shell, and the shell is mounted into the
 * document rather than into the client's tree, so the two cannot reach
 * each other by calling. The bus is what crosses that line.
 */
const HELP_EVENT = "XRP_SHORTCUT_HELP";

/**
 * A shortcut, as the keyboard describes it.
 *
 * @typedef {{
 *   keys: string,
 *   label: string,
 *   group: string,
 *   run: () => void,
 *   chord?: boolean,
 *   allowInInput?: boolean,
 * }} Shortcut
 */

/**
 * Split a shortcut's keys into the keys that are pressed, one after the
 * other.
 *
 * A chord is written as two keys separated by a space — "g i" — and it
 * is shown as two keycaps, because it is two presses and a person has
 * to be able to see that in order to learn it.
 *
 * @param {string} keys
 * @returns {string[]}
 */
export function splitKeys(keys) {
    return String(keys || "")
        .split(" ")
        .map((key) => key.trim())
        .filter((key) => key.length);
}

/**
 * Turn a key into what a keycap should say.
 *
 * The names the keyboard uses are the names the browser uses: "Escape",
 * "ArrowUp", "?" — and a keycap that says "Escape" says too much for
 * the space it has. The ones worth shortening are shortened here, so
 * the list stays scannable.
 *
 * @param {string} key
 * @returns {string}
 */
export function keycapLabel(key) {
    switch (key) {
        case " ":
            return "Space";
        case "Escape":
            return "Esc";
        case "ArrowUp":
            return "↑";
        case "ArrowDown":
            return "↓";
        case "ArrowLeft":
            return "←";
        case "ArrowRight":
            return "→";
        case "Enter":
            return "↵";
        default:
            return key.length === 1 ? key.toUpperCase() : key;
    }
}

/**
 * Group the shortcuts for the list.
 *
 * The groups keep the order they were first seen in, because that is
 * the order the shell registered them in and it is the order a person
 * already knows. The shortcuts inside a group keep their own order for
 * the same reason.
 *
 * @param {Shortcut[]} shortcuts
 * @returns {{ name: string, shortcuts: Shortcut[] }[]}
 */
export function groupShortcuts(shortcuts) {
    const groups = [];
    const byName = new Map();
    for (const shortcut of shortcuts || []) {
        // A shortcut without keys or without a label is not something a
        // person can be shown, so it is dropped rather than drawn blank.
        if (!shortcut || !shortcut.keys || !shortcut.label) {
            continue;
        }
        const name = shortcut.group || "";
        if (!byName.has(name)) {
            const group = { name, shortcuts: [] };
            byName.set(name, group);
            groups.push(group);
        }
        byName.get(name).shortcuts.push(shortcut);
    }
    return groups;
}

/**
 * The help overlay's own state.
 *
 * The overlay is a sheet of information rather than a dialog: it does
 * not take the keyboard away from the person, it only takes the pointer
 * and the escape key while it is up.
 */
class HelpService {
    constructor() {
        /**
         * Whether the overlay is on screen.
         *
         * It is reactive, so that whichever way it is opened — by the
         * bus, by the keyboard, by code — the overlay redraws.
         */
        this.state = reactive({ open: false });

        /**
         * The environment the client was started with.
         *
         * @type {object|null}
         */
        this.env = null;
    }

    /**
     * Whether the overlay is on screen.
     *
     * @returns {boolean}
     */
    get isOpen() {
        return this.state.open;
    }

    /**
     * The keyboard, if there is one.
     *
     * The keyboard belongs to the shell. The help is worth having on
     * its own, so a shell that is not there is not a reason to fail:
     * the overlay simply has no shortcuts to show.
     *
     * @returns {object|null}
     */
    get keyboard() {
        if (!this.env || !this.env.services) {
            return null;
        }
        return this.env.services.keyboard || null;
    }

    /**
     * Every shortcut the keyboard knows about.
     *
     * @returns {Shortcut[]}
     */
    get shortcuts() {
        const keyboard = this.keyboard;
        return keyboard && keyboard.shortcuts ? keyboard.shortcuts : [];
    }

    /**
     * The shortcuts, grouped.
     *
     * @returns {{ name: string, shortcuts: Shortcut[] }[]}
     */
    get groups() {
        return groupShortcuts(this.shortcuts);
    }

    /**
     * Whether there is anything to show.
     *
     * @returns {boolean}
     */
    get hasShortcuts() {
        return this.shortcuts.length > 0;
    }

    /**
     * Show the overlay.
     */
    open() {
        this.state.open = true;
    }

    /**
     * Hide the overlay.
     */
    close() {
        this.state.open = false;
    }

    /**
     * Show the overlay if it is hidden, hide it if it is shown.
     */
    toggle() {
        this.state.open = !this.state.open;
    }
}

export const helpService = new HelpService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the overlay it holds is the one on
 * screen, so there is one of them and it is shared.
 *
 * @param {object} env
 * @returns {HelpService} the service itself
 */
helpService.start = (env) => {
    helpService.env = env;
    return helpService;
};

registry.category("services").add("xrp_help", helpService);

/**
 * The overlay itself.
 *
 * It is mounted into the document, next to the shell, so that it draws
 * over the application the way the palette does.
 */
export class ShortcutHelp extends Component {
    setup() {
        this.help = useService("xrp_help");

        // The service's state is the state of the overlay. It is
        // bridged into the component with useState so that reading it
        // here subscribes the overlay to it: the service can open the
        // overlay from anywhere and the overlay redraws.
        this.state = useState(this.help.state);

        // The shell's keyboard fires the event on the bus. Listening
        // for it is what makes the "?" key open this overlay.
        useBus(this.env.bus, HELP_EVENT, () => this.toggle());

        this.panelRef = useRef("panel");

        // Whether the panel should take the focus when it opens. It
        // should not when the person was typing: the "?" shortcut
        // works while typing, and pulling the focus out of a field
        // mid-word is worse than a panel that is not focused.
        this.shouldFocus = false;

        // Whether the panel has already been focused for this opening,
        // so that a later redraw does not take the focus back.
        this.focused = false;

        this.boundKeydown = (ev) => this.onKeydown(ev);

        // The overlay is a layer of its own, so it watches the document
        // rather than a field: the escape key has to work wherever the
        // person's attention happens to be.
        //
        // The listener is registered here, by hand, and taken off when
        // the component goes away. The engine's hooks are functions, and
        // a method of the same name is never called by them.
        document.addEventListener("keydown", this.boundKeydown, true);
        onWillUnmount(() => {
            document.removeEventListener("keydown", this.boundKeydown, true);
        });

        // The panel takes the focus when it opens, and the engine says
        // when it has been drawn.
        onPatched(() => this.focusPanel());
    }

    /**
     * Take the focus when the panel opens.
     *
     * The panel is drawn by the engine and the engine says when it has
     * been drawn, so this is a hook rather than a method: a method of
     * the same name is never called.
     */
    focusPanel() {
        if (!this.state.open) {
            this.focused = false;
            return;
        }
        if (this.focused || !this.shouldFocus) {
            return;
        }
        if (this.panelRef.el) {
            this.panelRef.el.focus();
            this.focused = true;
        }
    }

    /**
     * Show the overlay.
     */
    open() {
        this.shouldFocus = !this.isTyping();
        this.focused = false;
        this.help.open();
    }

    /**
     * Hide the overlay.
     */
    close() {
        this.help.close();
    }

    /**
     * Show the overlay if it is hidden, hide it if it is shown.
     */
    toggle() {
        if (this.state.open) {
            this.close();
            return;
        }
        this.open();
    }

    /**
     * Whether the person is typing.
     *
     * @returns {boolean}
     */
    isTyping() {
        const el = document.activeElement;
        if (!el) {
            return false;
        }
        if (el.isContentEditable) {
            return true;
        }
        const tag = el.tagName;
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    }

    /**
     * The escape key closes the overlay.
     *
     * @param {KeyboardEvent} ev
     */
    onKeydown(ev) {
        if (!this.state.open) {
            return;
        }
        if (ev.key !== "Escape") {
            return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        this.close();
    }

    /**
     * The keys of a shortcut, one keycap each.
     *
     * @param {Shortcut} shortcut
     * @returns {string[]}
     */
    keysOf(shortcut) {
        return splitKeys(shortcut.keys);
    }

    /**
     * What a keycap should say for a key.
     *
     * @param {string} key
     * @returns {string}
     */
    labelOf(key) {
        return keycapLabel(key);
    }

    /**
     * The groups to draw.
     *
     * @returns {{ name: string, shortcuts: Shortcut[] }[]}
     */
    get groups() {
        return this.help.groups;
    }

    /**
     * Whether there is anything to show.
     *
     * @returns {boolean}
     */
    get hasShortcuts() {
        return this.help.hasShortcuts;
    }
}

ShortcutHelp.template = "xrp_help.ShortcutHelp";
ShortcutHelp.props = [];

/**
 * The host the overlay is mounted into.
 *
 * @type {HTMLElement|null}
 */
let host = null;

/**
 * @type {Promise<any>|null}
 */
let root = null;

/**
 * Mount the overlay into the document.
 *
 * The overlay lives in the shell's layer: it is appended to the body,
 * with the same templates the client already has, so it draws over the
 * application rather than inside it.
 *
 * @param {object} env the owl environment
 */
export function mountHelp(env) {
    if (host) {
        return root;
    }
    host = document.createElement("div");
    host.id = "xrp_help_root";
    host.className = "xrp-help-root";
    host.setAttribute("data-xrp-help", "mounting");
    document.body.appendChild(host);
    try {
        root = mount(ShortcutHelp, host, {
            env,
            props: {},
            templates,
            name: "XRP Shortcut Help",
        });
        host.setAttribute("data-xrp-help", "mounted");
    } catch (error) {
        // An overlay that fails to mount must not take the client down
        // with it: the product still works, it just has no cheatsheet.
        console.error("the XRP help overlay failed to mount", error);
        host.remove();
        host = null;
    }
    return root;
}

// The client is where the environment is, and the environment is what
// the overlay is mounted with. The patch is on the client rather than
// on a timer so that the overlay is there before the first screen is
// painted: a cheatsheet that appears a moment after the page does
// reads as a flash rather than as a thing that was always there.
patch(WebClient.prototype, {
    setup() {
        super.setup(...arguments);
        try {
            mountHelp(this.env);
        } catch (error) {
            console.error("the XRP help overlay failed to start", error);
        }
    },
});
