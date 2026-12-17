/** @xrp-module **/

import { registry } from "@web/core/registry";
import { markRaw, reactive } from "@xrp/owl";

/**
 * @typedef {{
 *   title?: string,
 *   message?: string,
 *   type?: "info" | "success" | "warning" | "danger",
 *   timeout?: number,
 *   undo?: () => Promise<void> | void,
 * }} ToastOptions
 */

/**
 * The bus event the toasts are announced on.
 *
 * The service cannot draw: it is not a component, and a reactive value
 * outside a component has nobody to redraw. So the service keeps the
 * toasts and announces them, and the container that draws them listens
 * for the announcement.
 */
export const TOAST_EVENT = "XRP_TOASTS_CHANGED";

class ToastService {
    /**
     * The toasts on screen, newest first.
     */
    toasts = [];

    /**
     * @type {number}
     */
    nextId = 1;

    /**
     * The bus the announcements go out on. The service is given the
     * environment when the client starts it.
     */
    bus = null;

    /**
     * Show a toast.
     *
     * @param {string} message
     * @param {ToastOptions} [options]
     * @returns {number} the toast's id, so it can be dismissed early
     */
    show(message, options = {}) {
        const toast = reactive({
            id: this.nextId++,
            message,
            title: options.title,
            type: options.type || "info",
            timeout: options.timeout === undefined ? 5000 : options.timeout,
            undo: options.undo ? markRaw(options.undo) : null,
            undoing: false,
        });
        this.toasts.unshift(toast);
        if (toast.timeout) {
            toast.timer = setTimeout(() => this.dismiss(toast.id), toast.timeout);
        }
        this.announce();
        return toast.id;
    }

    /**
     * Confirm that something worked.
     */
    success(message, options = {}) {
        return this.show(message, { ...options, type: "success" });
    }

    /**
     * Report that something went wrong.
     */
    danger(message, options = {}) {
        return this.show(message, { ...options, type: "danger", timeout: 8000 });
    }

    /**
     * Warn about something.
     */
    warning(message, options = {}) {
        return this.show(message, { ...options, type: "warning" });
    }

    /**
     * Take a toast off the screen.
     *
     * @param {number} id
     */
    dismiss(id) {
        const toast = this.toasts.find((t) => t.id === id);
        if (!toast) {
            return;
        }
        if (toast.timer) {
            clearTimeout(toast.timer);
        }
        const index = this.toasts.indexOf(toast);
        if (index !== -1) {
            this.toasts.splice(index, 1);
        }
        this.announce();
    }

    /**
     * Take back whatever the toast's action did.
     *
     * @param {number} id
     */
    async undo(id) {
        const toast = this.toasts.find((t) => t.id === id);
        if (!toast || !toast.undo || toast.undoing) {
            return;
        }
        toast.undoing = true;
        this.announce();
        try {
            await toast.undo();
            this.dismiss(id);
        } catch (error) {
            toast.undoing = false;
            this.announce();
            console.error("the undo failed", error);
        }
    }

    /**
     * Say that the toasts have changed.
     *
     * The container that draws them listens for this and redraws. A
     * listener that throws must not stop the others, so each one is
     * called on its own.
     */
    announce() {
        if (!this.bus) {
            return;
        }
        this.bus.trigger(TOAST_EVENT, this.toasts);
    }
}

export const toastService = new ToastService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the toasts it holds are the toasts on
 * screen, so there is one of them and it is shared.
 */
toastService.start = (env) => {
    toastService.bus = env ? env.bus : null;
    return toastService;
};

registry.category("services").add("toast", toastService);

/**
 * Show a toast without needing the service.
 *
 * @param {string} message
 * @param {ToastOptions} [options]
 */
export function notify(message, options = {}) {
    return toastService.show(message, options);
}
