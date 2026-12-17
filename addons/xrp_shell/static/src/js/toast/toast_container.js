/** @xrp-module **/

import { Component } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";

export class ToastContainer extends Component {
    setup() {
        this.toast = useService("toast");
    }

    onUndo(id) {
        this.toast.undo(id);
    }

    onDismiss(id) {
        this.toast.dismiss(id);
    }
}

ToastContainer.template = "xrp_shell.ToastContainer";
ToastContainer.props = [];
