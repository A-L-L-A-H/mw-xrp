/** @xrp-module **/

/**
 * The progressive web application.
 *
 * This module turns the XRP server into something that can be installed on a
 * desktop or a phone, so that it opens in its own window, with its own
 * icon, and keeps working when the network does not.
 *
 * There are three parts to it, and they are deliberately kept apart:
 *
 *  - the *shell* is the set of things the browser needs before the
 *    application starts: the manifest, the theme colour, the service
 *    worker. These are done on the document, not on a component, because
 *    they have to be in place before anything is drawn.
 *
 *  - the *install button* is a component in the system tray. It only shows
 *    itself when the browser says the application can be installed, which
 *    is a thing the browser decides and the page is told about.
 *
 *  - the *standalone mode* is a class on the body, so that the stylesheet
 *    can tell the difference between a tab and an installed application.
 *    An installed application has no browser chrome, so it has no address
 *    bar, and it can have a notch.
 *
 * The module is loaded by the backend asset bundle. That matters: a module
 * that nothing imports is only defined and never executed, but a module
 * whose dependencies are all in the same bundle is started by the loader
 * as soon as those dependencies are ready, which is before the client is
 * ever mounted.
 */

import { Component, onWillUnmount, useState, xml } from "@xrp/owl";
import { patch } from "@web/core/utils/patch";
import { registry } from "@web/core/registry";
import { WebClient } from "@web/webclient/webclient";

/**
 * Where the manifest lives.
 *
 * The manifest is a static file in the addon rather than a route of its
 * own: it has to be reachable before anybody is logged in, because the
 * browser fetches it while it decides whether the application can be
 * installed. A static file is served without a session, which a route
 * would not be.
 */
const MANIFEST_URL = "/xrp_pwa/static/src/manifest.webmanifest";

/**
 * The service worker.
 *
 * XRP already ships one, at `/web/service-worker.js`, and it already
 * serves the offline page. It is scoped to `/web`, which is where the
 * backend lives, so it is the right one to use: writing a second worker
 * would mean maintaining a second offline page and a second cache.
 */
const SERVICE_WORKER_URL = "/web/service-worker.js";
const SERVICE_WORKER_SCOPE = "/web";

/**
 * The colour of the installed application's title bar.
 *
 * It is the colour of the navbar, because the title bar and the navbar
 * are the same thing as far as the person is concerned: the application
 * they installed should not change colour between the browser tab and the
 * window on the home screen.
 */
const THEME_COLOR = "#161d1c";

/**
 * The class put on the body when the application runs on its own.
 *
 * The name says what it is, so that the stylesheet that reads it can be
 * found by grepping for it.
 */
const STANDALONE_CLASS = "xrp_pwa_standalone";

/**
 * The state of the installation, shared by the module and the button.
 *
 * This is a plain object rather than a reactive one, because it lives
 * outside of any component: the browser is the only thing that writes to
 * it, and it does so at times that have nothing to do with the render
 * cycle of the client. The button subscribes to it, and copies what it
 * needs into a state of its own, which is what Owl can actually watch.
 */
const pwaState = {
    // The event the browser handed us. It is what actually shows the
    // install dialog, and it can only be used once.
    promptEvent: null,
    // Whether the button should be drawn at all.
    canInstall: false,
    // Whether the application is running as an installed application.
    standalone: false,
};

/**
 * The listeners that want to know when the state changes.
 *
 * A plain list rather than a bus, because there is exactly one kind of
 * event here — the state changed — and a bus would be a lot of machinery
 * for one signal.
 */
const listeners = new Set();

/**
 * Whether the document-level work has already been done.
 *
 * The client is created again when the session is renewed, and the
 * registration is called again each time. The document listeners must
 * only be attached once, or every event would be handled once per
 * session.
 */
let shellInstalled = false;

/**
 * The listener that puts the standalone class back on the body.
 *
 * It is kept so that it can be taken off the bus it was put on: the
 * client is created again when the session is renewed, and each
 * re-creation would otherwise leave another listener behind.
 */
let readyListener = null;
let readyBus = null;

/**
 * Tell the listeners that the state has changed.
 *
 * The listeners are copied before they are called, because one of them
 * may unsubscribe while it is being called.
 */
function notify() {
    for (const listener of [...listeners]) {
        try {
            listener(pwaState);
        } catch (error) {
            // One broken listener must not stop the others, and must not
            // stop the browser's own event from being handled.
        }
    }
}

/**
 * Whether the application is running as an installed application.
 *
 * There are two ways to find out, and they do not always agree: the
 * display mode is what the browser says now, and the platform-specific
 * query is what iOS in a browser tab reports. iOS has no
 * `beforeinstallprompt` at all — the user adds the application from the
 * share sheet — so on iOS the standalone check is the only thing that
 * tells us the application is installed, and we take it at face value.
 *
 * @returns {boolean}
 */
function detectStandalone() {
    if (typeof window === "undefined") {
        return false;
    }
    if (window.matchMedia) {
        try {
            if (window.matchMedia("(display-mode: standalone)").matches) {
                return true;
            }
            // The minimal-ui mode is what some browsers use for an
            // installed application with a very small title bar.
            if (window.matchMedia("(display-mode: minimal-ui)").matches) {
                return true;
            }
        } catch (error) {
            // A browser that does not know the query throws on it. The
            // application is still perfectly usable without this.
        }
    }
    // iOS: the application is a standalone one when it is not running
    // inside Safari's tab.
    return Boolean(window.navigator && window.navigator.standalone === true);
}

/**
 * Put the standalone class on the body.
 *
 * The body is the thing the stylesheet can test, and it is also the thing
 * that grows to fill the window, so it is the right place for it.
 */
function applyStandaloneClass() {
    if (typeof document === "undefined" || !document.body) {
        return;
    }
    document.body.classList.toggle(STANDALONE_CLASS, pwaState.standalone);
}

/**
 * Add the manifest link to the head.
 *
 * XRP's own layout already links a manifest, at `/web/manifest.webmanifest`,
 * and a page may only have one. This one replaces it, because it carries
 * the icons of this addon and the scope of the whole server, rather than
 * only of `/web`.
 *
 * The link is only added if there is none: if something else in the page
 * already declares a manifest, that one is used. Two manifests on a page
 * make the browser pick one at random, and the one it picks is not
 * necessarily the one anybody meant.
 */
function injectManifestLink() {
    if (typeof document === "undefined" || !document.head) {
        return;
    }
    const existing = document.querySelector('link[rel="manifest"]');
    if (existing) {
        existing.setAttribute("href", MANIFEST_URL);
        return;
    }
    const link = document.createElement("link");
    link.setAttribute("rel", "manifest");
    link.setAttribute("href", MANIFEST_URL);
    document.head.appendChild(link);
}

/**
 * Add the theme colour to the head.
 *
 * The layout declares one too, with the colour of the older brand. The
 * value is replaced rather than a second one added, because the browser
 * reads the first one it finds, and two theme colours means the one that
 * is used is the one nobody expected.
 */
function injectThemeColor() {
    if (typeof document === "undefined" || !document.head) {
        return;
    }
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "theme-color");
        document.head.appendChild(meta);
    }
    meta.setAttribute("content", THEME_COLOR);
}

/**
 * Let the layout reach under the notch.
 *
 * The `env(safe-area-inset-*)` values are only non-zero when the viewport
 * is told to cover the whole screen, which is what `viewport-fit=cover`
 * does. Without it the safe-area rules in the stylesheet would always
 * measure zero and the top of the application would sit under the notch
 * of a phone that has one.
 *
 * The viewport the layout declares is edited rather than replaced, so
 * that `user-scalable` and the rest of it are left alone.
 */
function applyViewportFit() {
    if (typeof document === "undefined" || !document.head) {
        return;
    }
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
        return;
    }
    const content = meta.getAttribute("content") || "";
    if (content.includes("viewport-fit=")) {
        return;
    }
    meta.setAttribute("content", `${content}, viewport-fit=cover`.replace(/^,\s*/, ""));
}

/**
 * Register the service worker.
 *
 * This is what makes the application work offline: the worker caches the
 * offline page, and the browser serves it when the network is gone.
 *
 * A browser that does not support service workers, or a browser that
 * refuses the registration — an insecure origin, a private window, a user
 * who said no — is not a failure of the application. The client works
 * exactly as it did before; it simply does not work offline. So the
 * rejection is swallowed rather than raised.
 *
 * @returns {Promise<void>}
 */
function registerServiceWorker() {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
        return Promise.resolve();
    }
    return navigator.serviceWorker
        .register(SERVICE_WORKER_URL, { scope: SERVICE_WORKER_SCOPE })
        .then(() => undefined)
        .catch((error) => {
            // The registration failing is not fatal: the application
            // works without it, it just cannot be started offline. But
            // it is worth saying, because a silent failure looks like
            // the feature working when it does not.
            console.warn("the service worker could not be registered", error);
        });
}

/**
 * Listen for the browser saying the application can be installed.
 *
 * The event carries the thing that actually opens the install dialog, and
 * it is held onto until the person clicks the button. The browser will
 * not fire it again, and the event cannot be manufactured, so this is the
 * only way to install the application from inside the page.
 */
function listenForInstallPrompt() {
    if (typeof window === "undefined") {
        return;
    }
    window.addEventListener("beforeinstallprompt", (event) => {
        // The default is a browser banner that appears at its own pace.
        // The button in the system tray is the deliberate way to install,
        // so the banner is suppressed here.
        if (event.preventDefault) {
            event.preventDefault();
        }
        pwaState.promptEvent = event;
        pwaState.canInstall = true;
        notify();
    });

    // The application is installed: there is nothing left to offer.
    window.addEventListener("appinstalled", () => {
        pwaState.promptEvent = null;
        pwaState.canInstall = false;
        notify();
    });
}

/**
 * Watch for the application being started as an installed one.
 *
 * The display mode does not change while the page is open, but the
 * `display-mode` media query is the only way to hear about it in the
 * browsers that support it, and it costs nothing to listen.
 */
function watchDisplayMode() {
    if (typeof window === "undefined" || !window.matchMedia) {
        return;
    }
    const query = window.matchMedia("(display-mode: standalone)");
    const onChange = () => {
        pwaState.standalone = detectStandalone();
        applyStandaloneClass();
        notify();
    };
    if (query.addEventListener) {
        query.addEventListener("change", onChange);
    } else if (query.addListener) {
        // Safari before 14 only has the older interface.
        query.addListener(onChange);
    }
}

/**
 * The install button.
 *
 * It is a component in the system tray, so it sits in the navbar next to
 * the user menu, where the other actions of the application are.
 */
export class PwaInstallButton extends Component {
    setup() {
        // This is a copy of what the shared state says, because this is
        // what Owl watches. The shared state itself is not reactive: it
        // lives outside of any component, and the browser writes to it at
        // times that have nothing to do with the render cycle.
        this.state = useState({
            canInstall: pwaState.canInstall,
        });
        this.onStateChange = (state) => {
            this.state.canInstall = state.canInstall;
        };
        // The subscription is made after the state has been read, and
        // both happen in the same synchronous run, so there is no window
        // in which a change could be missed.
        listeners.add(this.onStateChange);
        onWillUnmount(() => {
            listeners.delete(this.onStateChange);
        });
    }

    /**
     * Whether the button should be drawn.
     *
     * @returns {boolean}
     */
    get isVisible() {
        return this.state.canInstall;
    }

    /**
     * The label of the button.
     *
     * @returns {string}
     */
    get label() {
        return "Pasang XRP sebagai aplikasi";
    }

    /**
     * Install the application.
     *
     * The browser refuses a second prompt on the same event, so the event
     * is dropped as soon as it has been used. A refusal by the person is
     * not an error either: the browser says so in the result, and the
     * button is hidden, because the person has already answered.
     */
    async onClick() {
        const event = pwaState.promptEvent;
        if (!event) {
            return;
        }
        // The event is used up, whether the prompt is shown or not.
        pwaState.promptEvent = null;
        pwaState.canInstall = false;
        notify();
        try {
            await event.prompt();
            if (event.userChoice) {
                await event.userChoice;
            }
        } catch (error) {
            // The browser refused to show the prompt. Nothing to do: the
            // button is already hidden and the application still works.
        }
    }
}

// The root of the template is always drawn and the condition sits
// inside it. A root that is itself conditional produces no node at all
// when the condition is false, and a component whose first render
// produces nothing never runs its effects — so the button could never
// come back once the browser had said no.
PwaInstallButton.template = xml`
    <span class="xrp-pwa-install-root">
        <button
            t-if="isVisible"
            type="button"
            class="btn btn-link xrp_pwa_install"
            t-att-title="label"
            t-att-aria-label="label"
            t-on-click="() => this.onClick()"
        >
            <i class="fa fa-download"/>
        </button>
    </span>
`;
PwaInstallButton.props = [];

/**
 * The system tray entry.
 *
 * The tray is a category of components, so registering the button is what
 * puts it in the navbar. It is given a sequence of its own so that it
 * sits in a known place rather than wherever the registration order puts
 * it.
 */
registry.category("systray").add(
    "xrp_pwa_install",
    {
        Component: PwaInstallButton,
    },
    { sequence: 2, force: true }
);

/**
 * Register the application.
 *
 * This is the whole of the PWA: the manifest, the theme colour, the
 * service worker, the install prompt and the standalone mode. It is
 * written so that it can be called more than once — the client is
 * re-created when the session changes — and does nothing the second time.
 *
 * @param {Object} [env] the environment of the client, when there is one
 * @returns {void}
 */
export function registerPwa(env) {
    if (typeof document === "undefined") {
        return;
    }
    if (!shellInstalled) {
        shellInstalled = true;
        injectManifestLink();
        injectThemeColor();
        applyViewportFit();
        registerServiceWorker();
        listenForInstallPrompt();
        watchDisplayMode();
    }

    pwaState.standalone = detectStandalone();
    applyStandaloneClass();

    // The body class is put on the body, but the body of the web client
    // is replaced when the session changes. The class is put back on it
    // then, so that the styles still apply.
    //
    // The listener is taken off the bus it was put on before another one
    // is put on. The client is re-created when the session changes, and
    // each re-creation would otherwise leave another listener behind —
    // and the bus outlives the client.
    if (env && env.bus) {
        if (readyListener && readyBus) {
            readyBus.removeEventListener("WEB_CLIENT_READY", readyListener);
        }
        readyBus = env.bus;
        readyListener = () => {
            pwaState.standalone = detectStandalone();
            applyStandaloneClass();
            notify();
        };
        env.bus.addEventListener("WEB_CLIENT_READY", readyListener);
    }
}

// The standalone class is applied to the body as soon as there is a body
// to apply it to. The module may be loaded before the document is parsed
// to the end, so this waits for it if it has to.
if (typeof document !== "undefined") {
    if (document.body) {
        pwaState.standalone = detectStandalone();
        applyStandaloneClass();
    } else if (document.addEventListener) {
        document.addEventListener("DOMContentLoaded", () => {
            pwaState.standalone = detectStandalone();
            applyStandaloneClass();
        });
    }
}

/**
 * Patch the web client.
 *
 * The client is the one that lives for as long as the session does, so
 * it is the right place to register the application: the registration
 * survives a change of action, a change of menu, and the client being
 * re-created when the session is renewed.
 *
 * The patch is applied to the prototype rather than to the instance
 * because the client is created by the core, and there is no other hook
 * into it that is guaranteed to run.
 */
patch(WebClient.prototype, {
    setup() {
        super.setup(...arguments);
        try {
            registerPwa(this.env);
        } catch (error) {
            // The application is a bonus, not a requirement: if it cannot
            // be registered, the client must still start.
        }
    },
});
