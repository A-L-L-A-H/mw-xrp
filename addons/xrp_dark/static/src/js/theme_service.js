/**
 * @xrp-module
 *
 * The theme.
 *
 * The client has one theme at a time, and this service is what decides
 * which. It holds the mode — "light", "dark" or "system" — persists it,
 * and paints it.
 *
 * The mode is a per-user preference, so it is stored in
 * `ir.config_parameter` under `xrp.dark_mode`. The value in the database
 * is "1" or "0"; the mode in memory is one of three names, because
 * "system" is a third thing and neither 1 nor 0 describes it.
 *
 * The theme is applied by putting a class on the body. The class is
 * `f_dark_mode`, which is the class the brand theme already uses for its
 * own dark rules, so the two agree about what dark means instead of
 * fighting over it.
 *
 * "system" is not a third palette but a rule: the page follows the
 * operating system, and the operating system is watched. A person who
 * turns their machine to dark at dusk gets the client with them, without
 * having to think about it.
 */

import { registry } from "@web/core/registry";
import { reactive } from "@xrp/owl";

/**
 * The parameter the preference is stored under.
 */
export const THEME_PARAM = "xrp.dark_mode";

/**
 * The class the brand theme reads, and this one writes.
 */
export const DARK_CLASS = "f_dark_mode";

/**
 * The three modes. "system" is the default: a person who has never
 * expressed a preference should get the one that matches their machine.
 */
export const MODES = ["light", "dark", "system"];

/**
 * The mode query that reports what the operating system is doing.
 */
const DARK_QUERY = "(prefers-color-scheme: dark)";

class ThemeService {
    constructor() {
        /**
         * The mode, as a reactive object so that a component reading it
         * re-renders when it changes.
         */
        this.state = reactive({ mode: "system", resolved: "light" });

        /**
         * The media query that watches the operating system. It is only
         * live while the mode is "system".
         */
        this.mediaQuery = null;

        /**
         * The listener on that query, kept so it can be taken off again.
         */
        this.mediaListener = null;
    }

    /**
     * The mode, as it is right now.
     *
     * @returns {string} "light", "dark" or "system"
     */
    get mode() {
        return this.state.mode;
    }

    /**
     * The mode that is actually on screen.
     *
     * "system" resolves to one of the two others, so this is the only
     * value that describes what a person is looking at.
     *
     * @returns {string} "light" or "dark"
     */
    get resolved() {
        return this.state.resolved;
    }

    /**
     * Whether the client is dark right now.
     *
     * @returns {boolean}
     */
    get isDark() {
        return this.state.resolved === "dark";
    }

    /**
     * Build the service and read the stored preference.
     *
     * The launcher calls this with the environment and the services it
     * depends on. The ORM is only needed to read and write the
     * preference.
     *
     * @param {Object} env
     * @param {{ orm: Object }} deps
     * @returns {ThemeService} the service itself
     */
    start(env, { orm }) {
        this.orm = orm;
        this.env = env;
        // The stored preference is read without blocking the client: the
        // page paints in the mode the operating system asks for, and
        // corrects itself if the person has chosen otherwise.
        this.readPreference();
        return this;
    }

    /**
     * Read the stored preference and apply it.
     *
     * A read that fails is not worth a broken client, so the error is
     * swallowed and the mode is left where the operating system put it.
     */
    async readPreference() {
        let stored = null;
        try {
            stored = await this.orm.call("ir.config_parameter", "get_param", [THEME_PARAM]);
        } catch (error) {
            stored = null;
        }
        if (stored === "1") {
            this.setMode("dark");
        } else if (stored === "0") {
            this.setMode("light");
        } else {
            // No preference stored, or one that cannot be read: follow
            // the machine.
            this.setMode("system");
        }
    }

    /**
     * Set the mode, and paint it.
     *
     * The stored preference is not changed here: setting the mode is a
     * local act, and persisting it is a separate one, so that a caller
     * can preview a mode without committing to it.
     *
     * @param {string} mode "light", "dark" or "system"
     */
    setMode(mode) {
        if (!MODES.includes(mode)) {
            return;
        }
        this.state.mode = mode;
        if (mode === "system") {
            this.watchSystem();
        } else {
            this.unwatchSystem();
        }
        this.apply();
    }

    /**
     * Flip between light and dark.
     *
     * This is what the button in the system tray does. From "system" it
     * goes to the opposite of what is on screen, because that is what
     * the person means when they press it: they want the other one.
     */
    toggle() {
        const next = this.isDark ? "light" : "dark";
        this.setMode(next);
        this.persist(next);
    }

    /**
     * Store the mode for next time.
     *
     * A write that fails is not worth breaking the toggle over: the theme
     * has already changed on screen, and the person is looking at it. The
     * preference simply does not stick until the server is willing.
     *
     * @param {string} mode
     */
    async persist(mode) {
        try {
            await this.orm.call("ir.config_parameter", "set_param", [THEME_PARAM, mode === "dark" ? "1" : "0"]);
        } catch (error) {
            // The theme is already on screen; only the memory of it is
            // missing.
        }
    }

    /**
     * Put the mode on the body.
     *
     * The body is the one element every surface is inside, so one class
     * there reaches all of them.
     */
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

    /**
     * Start following the operating system.
     */
    watchSystem() {
        if (typeof window.matchMedia !== "function") {
            // Without matchMedia there is nothing to follow, so the mode
            // resolves to light and stays there.
            this.state.resolved = "light";
            return;
        }
        if (!this.mediaQuery) {
            this.mediaQuery = window.matchMedia(DARK_QUERY);
        }
        if (this.mediaListener) {
            return;
        }
        this.mediaListener = () => {
            this.state.resolved = this.mediaQuery.matches ? "dark" : "light";
            this.apply();
        };
        // The listener is added the old way as well, because Safari
        // before 14 only knows addListener.
        if (this.mediaQuery.addEventListener) {
            this.mediaQuery.addEventListener("change", this.mediaListener);
        } else if (this.mediaQuery.addListener) {
            this.mediaQuery.addListener(this.mediaListener);
        }
        this.mediaListener();
    }

    /**
     * Stop following the operating system.
     */
    unwatchSystem() {
        if (!this.mediaQuery || !this.mediaListener) {
            return;
        }
        if (this.mediaQuery.removeEventListener) {
            this.mediaQuery.removeEventListener("change", this.mediaListener);
        } else if (this.mediaQuery.removeListener) {
            this.mediaQuery.removeListener(this.mediaListener);
        }
        this.mediaListener = null;
    }
}

export const themeService = new ThemeService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the mode it holds is the mode on screen,
 * so there is one of them and it is shared.
 */
themeService.start = () => themeService;

registry.category("services").add("xrp_theme", themeService);
