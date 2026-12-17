/** @xrp-module **/

/**
 * The tokens, as JavaScript.
 *
 * The stylesheet publishes the design tokens as CSS custom properties,
 * and this module reads them back out of the computed style of the
 * document. That is the whole point: a colour that is written down in
 * JavaScript is a colour that has to be changed in two places when the
 * palette changes. Reading it back means there is only one.
 *
 * The values are read from the document rather than from a table held
 * in this file, so the dark palette is not a second table either. The
 * stylesheet decides what a token is worth on screen, and this module
 * reports it.
 *
 * The reading is done through `getComputedStyle`, which resolves the
 * cascade: the light values on `:root`, and the dark ones on
 * `body.f_dark_mode` when that class is on the body. So the answer
 * depends on the mode, and it is asked again every time.
 */

/**
 * The class the dark mode is written with.
 *
 * It is the same class the brand theme's own dark rules read, and the
 * same one the theme service writes, so there is one switch rather
 * than two.
 */
export const DARK_CLASS = "f_dark_mode";

/**
 * The prefix every token carries.
 *
 * It is used to find the tokens among the other custom properties of
 * the document, so that only the design tokens are reported and not
 * the thousands of properties the framework and Bootstrap define.
 */
const TOKEN_PREFIX = "--xrp-";

/**
 * The style declarations the values are read from.
 *
 * Two, because the tokens are declared in two places: the light values
 * are on the root element, and the dark values are on the body. Both
 * are read and the body wins, because the body's declaration is the
 * one that is in effect for the content.
 *
 * The root element is read as well because it is the one that is
 * available before the body exists, and because a custom property that
 * is only inherited is not always enumerated on the element that
 * inherits it.
 *
 * @returns {Array<CSSStyleDeclaration>} the live declarations, in the
 *   order they are to be read
 */
function tokenStyles() {
    if (typeof document === "undefined" || typeof window === "undefined") {
        return [];
    }
    if (typeof window.getComputedStyle !== "function") {
        return [];
    }
    const styles = [];
    const root = document.documentElement;
    if (root) {
        styles.push(window.getComputedStyle(root));
    }
    const body = document.body;
    if (body) {
        styles.push(window.getComputedStyle(body));
    }
    return styles;
}

/**
 * Read every token out of one style declaration.
 *
 * A property the browser does not know is not reported, so a token
 * that was removed from the stylesheet simply stops being in the
 * object rather than being there with a wrong value in it.
 *
 * The values are the computed ones, so a colour comes back as the
 * colour the browser resolved it to. A property that was declared but
 * is not valid comes back as the empty string, which is left as it is:
 * an empty string is what the browser says, and pretending otherwise
 * would be a lie the caller cannot see.
 *
 * @param {CSSStyleDeclaration} style the declaration to read
 * @param {Object<string, string>} tokens the object to fill
 */
function readTokens(style, tokens) {
    for (let index = 0; index < style.length; index++) {
        const name = style.item(index);
        if (!name.startsWith(TOKEN_PREFIX)) {
            continue;
        }
        tokens[name.slice(TOKEN_PREFIX.length)] = style.getPropertyValue(name).trim();
    }
}

/**
 * The tokens on screen right now.
 *
 * Every custom property whose name starts with the token prefix is
 * read and returned with the prefix taken off, so the object is keyed
 * by the token's name: `gray-500`, `canvas`, `text`, `space-md`.
 *
 * @returns {Object<string, string>} the resolved tokens
 */
export function getTokens() {
    const tokens = {};
    for (const style of tokenStyles()) {
        readTokens(style, tokens);
    }
    return tokens;
}

/**
 * The value of one token.
 *
 * A convenience over `getTokens()`, for the common case of wanting a
 * single colour without reading the whole set.
 *
 * @param {string} name the token's name, without the prefix
 * @returns {string} the resolved value, or the empty string when the
 *   token is not on screen
 */
export function getToken(name) {
    const styles = tokenStyles();
    // The declarations are read backwards, because the last one is the
    // body, and the body is the one that is in effect for the content.
    for (let index = styles.length - 1; index >= 0; index--) {
        const value = styles[index].getPropertyValue(`${TOKEN_PREFIX}${name}`).trim();
        if (value) {
            return value;
        }
    }
    return "";
}

/**
 * Whether the client is dark right now.
 *
 * @returns {boolean}
 */
export function isDark() {
    if (typeof document === "undefined" || !document.body) {
        return false;
    }
    return document.body.classList.contains(DARK_CLASS);
}

/**
 * The observer that watches the body's class.
 */
let themeObserver = null;

/**
 * The callbacks that are waiting to hear about a change.
 */
let themeWatchers = [];

/**
 * The class list as it was when the watcher started.
 *
 * The observer fires for any change of the class attribute, and a class
 * that is added and removed in the same turn would fire twice for one
 * change. The last state is kept, so the callback is called only when
 * the mode itself actually changed.
 */
let lastDarkState = isDark();

/**
 * The body's class changed.
 *
 * The observer is called with a list of mutations, but the list is not
 * used: the only thing that matters is whether the mode is different
 * from what it was, which is read from the body itself.
 */
function onBodyClassChanged() {
    const dark = isDark();
    if (dark === lastDarkState) {
        return;
    }
    lastDarkState = dark;
    // A copy is taken, because a callback may remove itself — or
    // another one — while the list is being walked.
    for (const callback of themeWatchers.slice()) {
        callback(dark);
    }
}

/**
 * Watch for the mode changing.
 *
 * The mode is a class on the body, so the class attribute is what has
 * to be watched. A `MutationObserver` on the attribute is the cheapest
 * way to hear about it: it fires when the class is added or removed,
 * and not when something else on the body changes.
 *
 * The callback is called with the new state, so the caller does not
 * have to read the class itself:
 *
 *     onThemeChange((dark) => {
 *         // repaint whatever depends on the mode
 *     });
 *
 * It is called when the mode changes, and not before: a caller that
 * wants the state now reads it with `isDark()`, and a caller that
 * wants it after every change subscribes here.
 *
 * The observer is created once and shared: every caller gets the same
 * observer, and the callback is called for each of them. A caller that
 * is no longer interested returns a function that takes its callback
 * off again.
 *
 * @param {Function} callback called with `true` when the client is
 *   dark and `false` when it is not
 * @returns {Function} a function that stops watching
 */
export function onThemeChange(callback) {
    if (typeof document === "undefined" || !document.body) {
        return () => {};
    }
    if (typeof MutationObserver === "undefined") {
        return () => {};
    }

    // The observer and the callbacks are kept together, so that one
    // observer serves every caller and each caller can be removed
    // without touching the others.
    if (!themeObserver) {
        themeObserver = new MutationObserver(onBodyClassChanged);
        themeObserver.observe(document.body, {
            attributes: true,
            attributeFilter: ["class"],
        });
    }

    themeWatchers.push(callback);

    return () => {
        const index = themeWatchers.indexOf(callback);
        if (index !== -1) {
            themeWatchers.splice(index, 1);
        }
        // The observer is only worth keeping while somebody is
        // watching, so it is stopped when the last one leaves.
        if (themeWatchers.length === 0 && themeObserver) {
            themeObserver.disconnect();
            themeObserver = null;
        }
    };
}
