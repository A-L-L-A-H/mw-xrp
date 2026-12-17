/** @xrp-module **/

import { registry } from "@web/core/registry";
import { Component, markRaw, reactive } from "@xrp/owl";

/**
 * @typedef {{
 *   title?: string,
 *   message?: string,
 *   type?: "info" | "success" | "warning" | "danger",
 *   timeout?: number,
 *   undo?: () => Promise<void> | void,
 * }} ToastOptions
 */

class ToastService {
    /**
     * The toasts on screen, newest first.
     */
    toasts = reactive([]);

    /**
     * @type {number}
     */
    nextId = 1;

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
        return toast.id;
    }

    /**
     * Confirm that something worked.
     */
    success(message, options = {}) {
        return this.show(message, { ...options, type: "success" });
    }

    /**
     * Report something that went wrong.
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
        try {
            await toast.undo();
            this.dismiss(id);
        } catch (error) {
            toast.undoing = false;
            console.error("the undo failed", error);
        }
    }
}

export const toastService = new ToastService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the toasts it holds are the toasts on
 * screen, so there is one of them and it is shared.
 */
toastService.start = () => toastService;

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
