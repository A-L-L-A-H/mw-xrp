/** @xrp-module **/

import { mount } from "@xrp/owl";
import { templates } from "@web/core/assets";
import { XrpShell } from "./shell";

let mounted = false;
let root = null;

/**
 * Mount the shell into the document.
 *
 * @param {object} env the owl environment
 */
export function mountShell(env) {
    if (mounted) {
        return root;
    }
    window.__xrpShellTrace = ["mountShell called", "mounted=" + mounted, "body=" + !!document.body];
    // The host is a child of the body, so the shell's own stacking
    // context is the document's and not the application's.
    const host = document.createElement("div");
    host.id = "xrp_shell_root";
    host.className = "xrp-shell-root";
    host.setAttribute("data-xrp-shell", "mounting");
    document.body.appendChild(host);
    try {
        // The templates are the ones the client already has. A shell of
        // its own would need its own copy, and there is one: the
        // document the client keeps them in.
        //
        // The name is what the application is known by, and the
        // template reads it.
        root = mount(XrpShell, host, {
            env,
            props: {},
            templates,
            name: "XRP Shell",
        });
        host.setAttribute("data-xrp-shell", "mounted");
        mounted = true;
    } catch (error) {
        // A shell that fails to mount must not take the application down
        // with it: the product still works, it just has no palette.
        window.__xrpShellError = String(error && error.stack || error);
        console.error("the XRP shell failed to mount", error);
        host.remove();
    }
    return root;
}
