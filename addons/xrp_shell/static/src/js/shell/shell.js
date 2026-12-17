/** @xrp-module **/

import { Component } from "@xrp/owl";
import { CommandPalette } from "../palette/palette";
import { ToastContainer } from "../toast/toast_container";

export class XrpShell extends Component {
    setup() {
        // The keyboard is started by the client, which owns the bus the
        // shortcuts travel over. The shell only draws.
    }
}

XrpShell.components = { CommandPalette, ToastContainer };
XrpShell.template = "xrp_shell.Shell";
XrpShell.props = [];
