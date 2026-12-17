/** @xrp-module **/

/**
 * The entry point of the PWA addon.
 *
 * This module exists for one reason: to make sure that `pwa.js` is
 * executed.
 *
 * The module loader of XRP does not execute a module because it is in a
 * bundle. It executes a module when every one of its dependencies is
 * ready. A module that imports nothing that the loader knows about is
 * only defined, and its factory is never called, so its body — and the
 * patch of the web client in it — never runs.
 *
 * `pwa.js` imports `@web/webclient/webclient`, which the loader does
 * know about, so it is started on its own. But that depends on the
 * loader having started that dependency first, which it does, because
 * `@web/main` imports it. Relying on that is fine, but relying on the
 * order in which two modules happen to be defined is not: this entry
 * point makes the dependency explicit, so that the PWA is installed
 * whatever else the bundle happens to contain and in whatever order.
 *
 * The import is for its side effect, so nothing is exported. The loader
 * does not care: it runs the factory, and the factory runs the import.
 */

import { PwaInstallButton, registerPwa } from "./pwa";

export { PwaInstallButton, registerPwa };
