/** @xrp-module **/

import { mountComponent } from "./env";
import { localization } from "@web/core/l10n/localization";
import { session } from "@web/session";
import { hasTouch } from "@web/core/browser/feature_detection";
import { Component, whenReady } from "@xrp/owl";

// Chrome iOS wraps some text nodes (like measures, email...)
// with a `<chrome_annotation>` tag, which breaks OWL rendering.
// This meta tag allows to disable this behavior.
const chromeMetaTag = document.createElement("meta");
chromeMetaTag.setAttribute("name", "chrome");
chromeMetaTag.setAttribute("content", "nointentdetection");
document.head.appendChild(chromeMetaTag);

/**
 * Function to start a webclient.
 * It is used both in community and enterprise in main.js.
 * It's meant to be webclient flexible so we can have a subclass of
 * webclient in enterprise with added features.
 *
 * @param {Component} Webclient
 */
export async function startWebClient(Webclient) {
    xrp.info = {
        db: session.db,
        server_version: session.server_version,
        server_version_info: session.server_version_info,
        isEnterprise: session.server_version_info.slice(-1)[0] === "e",
    };
    xrp.isReady = false;

    await whenReady();
    const app = await mountComponent(Webclient, document.body, { name: "XRP Web Client" });
    const { env } = app;
    Component.env = env;

    const classList = document.body.classList;
    if (localization.direction === "rtl") {
        classList.add("x_rtl");
    }
    if (env.services.user.userId === 1) {
        classList.add("x_is_superuser");
    }
    if (env.debug) {
        classList.add("x_debug");
    }
    if (hasTouch()) {
        classList.add("x_touch_device");
    }
    // delete xrp.debug; // FIXME: some legacy code rely on this
    xrp.isReady = true;
}
