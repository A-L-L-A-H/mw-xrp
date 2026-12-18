/** @xrp-module **/

import { Component, onWillUnmount, useState } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";
import { TOAST_EVENT } from "./toast_service";

/**
 * The toasts on screen.
 *
 * The service holds the toasts but cannot draw them: it is not a
 * component, and a value that changes outside a component has nobody
 * to redraw. So the service announces the change and this container
 * redraws when it hears.
 *
 * The list is copied into the component's own state rather than read
 * from the service in the template, because the state is what the
 * engine can see a change in.
 */
export class ToastContainer extends Component {
    setup() {
        this.toast = useService("toast");
        this.state = useState({
            toasts: [],
        });
        // The listener is registered here, in the setup, and taken off
        // when the component goes away. The engine's own bus hook is
        // built on an effect, and an effect is run on every render, so
        // a listener registered through it would be registered again
        // and again.
        const listener = () => this.refresh();
        this.env.bus.addEventListener(TOAST_EVENT, listener);
        // The hook is a function rather than a method of the same name:
        // the engine calls the ones that were registered, not the ones
        // that happen to share the name.
        onWillUnmount(() => {
            this.env.bus.removeEventListener(TOAST_EVENT, listener);
        });
        this.refresh();
    }

    /**
     * Copy the service's toasts into the state.
     */
    refresh() {
        this.state.toasts = this.toast.toasts.slice();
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
