/** @xrp-module **/

import { registry } from "@web/core/registry";

/**
 * @typedef {{
 *   keys: string,
 *   label: string,
 *   group: string,
 *   run: () => void,
 *   chord?: boolean,
 *   allowInInput?: boolean,
 * }} Shortcut
 */

class KeyboardService {
    constructor() {
        /** @type {Shortcut[]} */
        this.shortcuts = [];
        /** @type {string|null} */
        this.pendingChord = null;
        this.chordTimer = null;
        this.enabled = true;
        this.bound = (ev) => this.onKeydown(ev);
    }

    start(env) {
        // The bus is how the service reaches the shell, which is mounted
        // into the document rather than into the client's tree.
        this.bus = env ? env.bus : null;
        document.addEventListener("keydown", this.bound, true);
    }

    stop() {
        document.removeEventListener("keydown", this.bound, true);
        this.resetChord();
    }

    /**
     * Register a shortcut.
     *
     * @param {Shortcut} shortcut
     */
    add(shortcut) {
        this.shortcuts.push(shortcut);
    }

    /**
     * Whether the person is typing.
     *
     * A shortcut must not fire while the person is in a field, except
     * for the ones that are meant to work there — the palette and the
     * help are both useful while typing.
     *
     * @param {KeyboardEvent} ev
     * @returns {boolean}
     */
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

    resetChord() {
        this.pendingChord = null;
        if (this.chordTimer) {
            clearTimeout(this.chordTimer);
            this.chordTimer = null;
        }
    }

    onKeydown(ev) {
        if (!this.enabled) {
            return;
        }
        const key = ev.key;

        // The palette is opened with the modifier every other
        // application uses, so a person who has typed it once will type
        // it again. It is the one shortcut that carries a modifier.
        if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && key.toLowerCase() === "k") {
            ev.preventDefault();
            ev.stopPropagation();
            this.openPalette();
            return;
        }

        // Any other modifier means the person is doing something else
        // with the keyboard — a browser shortcut, a copy, a paste.
        if (ev.ctrlKey || ev.metaKey || ev.altKey) {
            return;
        }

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


        // A chord's first key.
        const opener = this.find(key, true);
        if (opener && opener.chord) {
            // A chord that is opened while the person is typing is not a
            // chord: the letter is a letter. The key would be taken back
            // by preventDefault, and the person would be typing "g" and
            // nothing would appear.
            if (this.isTyping(ev) && !opener.allowInInput) {
                return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            this.pendingChord = key;
            this.chordTimer = setTimeout(() => this.resetChord(), 1500);
            return;
        }

        const shortcut = this.find(key);
        if (!shortcut) {
            return;
        }
        if (this.isTyping(ev) && !shortcut.allowInInput) {
            return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        shortcut.run();
    }

    /**
     * Open the command palette.
     *
     * The palette lives in the shell, which is mounted into the document
     * rather than into the client's tree, so it is reached through the
     * bus rather than through a component.
     */
    openPalette() {
        if (this.bus) {
            this.bus.trigger("XRP_PALETTE_TOGGLE");
        }
    }

    /**
     * Find a shortcut by its keys.
     *
     * @param {string} keys
     * @param {boolean} [chordOnly] only look among the chord openers
     * @returns {Shortcut|undefined}
     */
    find(keys, chordOnly = false) {
        for (const shortcut of this.shortcuts) {
            if (chordOnly && !shortcut.chord) {
                continue;
            }
            if (shortcut.keys === keys) {
                return shortcut;
            }
        }
        return undefined;
    }
}

export const keyboardService = new KeyboardService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the shortcuts it holds are the ones the
 * keyboard listens for, so there is one of them and it is shared.
 */
keyboardService.start = (env) => {
    KeyboardService.prototype.start.call(keyboardService, env);
    return keyboardService;
};

registry.category("services").add("keyboard", keyboardService);
