/** @xrp-module **/

import { ListRenderer } from "@web/views/list/list_renderer";
import { patch } from "@web/core/utils/patch";
import { Component, mount, onWillUnmount, useState } from "@xrp/owl";
import { templates } from "@web/core/assets";
import { PASTE_EVENT, PREVIEW_ROWS } from "./paste_service";

/**
 * The list that was clicked into last.
 *
 * A paste lands on the element that holds the focus. When the person
 * clicks on a part of the list that cannot take the focus — the
 * scrollbar, the empty space under the rows — the focus stays on the
 * document, and the paste has no list to land on. This remembers which
 * list it was meant for.
 */
let activeList = null;

/**
 * Whether an element is a field that can be edited.
 *
 * A single cell pasted into a field that is being edited belongs to
 * that field and not to the list: the person is editing a cell, and
 * the text they paste is that cell's text.
 *
 * @param {EventTarget|null} target
 * @returns {boolean}
 */
function isEditableField(target) {
    if (!target || !target.tagName) {
        return false;
    }
    const tag = String(target.tagName).toLowerCase();
    return (
        tag === "input" ||
        tag === "textarea" ||
        (target.isContentEditable === true)
    );
}

/**
 * The confirmation panel.
 *
 * It says how many rows will be created, which columns will be
 * filled, which rule was used to match them, and how the first few
 * rows will look once they are made. Nothing is written until the
 * person says so.
 */
export class PastePanel extends Component {
    setup() {
        // The service is read from the environment rather than through
        // `useService`, because `useService` throws when the service is
        // absent — and the list has to work whether or not this addon
        // is installed.
        this.sheet = this.env.services.xrp_sheet || null;

        /**
         * The panel's own state.
         *
         * It is `useState`, and not a bare `reactive`: only `useState`
         * binds an object to the render of the component that owns it.
         * A bare `reactive` object changes without anything redrawing
         * it, and the panel would never show what was pasted.
         */
        this.state = useState({
            open: false,
            model: null,
            modelLabel: "",
            prepared: [],
            columns: [],
            skipped: [],
            matchRule: "position",
            busy: false,
            error: "",
        });

        /**
         * The listener is registered once, in the setup, and taken off
         * when the panel goes away. The engine's own bus hook is built
         * on an effect, and an effect is run on every render, so a
         * listener registered through it would be registered again and
         * again, and the listeners would pile up.
         */
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener(PASTE_EVENT, this.bound);
        }
        onWillUnmount(() => {
            if (this.env.bus) {
                this.env.bus.removeEventListener(PASTE_EVENT, this.bound);
            }
        });

        this.refresh();
    }

    /**
     * Take the service's state into the panel's own.
     */
    refresh() {
        if (!this.sheet) {
            return;
        }
        const state = this.sheet.state;
        this.state.open = state.open;
        this.state.model = state.model;
        this.state.modelLabel = state.modelLabel;
        this.state.prepared = state.prepared.slice();
        this.state.columns = state.columns.slice();
        this.state.skipped = state.skipped.slice();
        this.state.matchRule = state.matchRule;
        this.state.busy = state.busy;
        this.state.error = state.error;
    }

    /**
     * The rows that are shown in the preview.
     *
     * @returns {object[]}
     */
    get preview() {
        return this.state.prepared.slice(0, PREVIEW_ROWS);
    }

    /**
     * Whether there are more rows than the preview shows.
     *
     * @returns {boolean}
     */
    get hasMoreRows() {
        return this.state.prepared.length > PREVIEW_ROWS;
    }

    /**
     * How the columns were matched, in words.
     *
     * @returns {string}
     */
    get matchLabel() {
        return this.state.matchRule === "header"
            ? "Judul baris pertama dicocokkan dengan nama kolom."
            : "Kolom dicocokkan berdasarkan urutan posisi.";
    }

    /**
     * The labels of the columns that will be filled.
     *
     * @returns {string}
     */
    get columnLabels() {
        return this.state.columns.map((column) => column.label).join(", ");
    }

    /**
     * Close the panel without making anything.
     */
    close() {
        if (this.sheet) {
            this.sheet.close();
        }
    }

    /**
     * Make the records.
     */
    async confirm() {
        if (!this.sheet) {
            return;
        }
        await this.sheet.confirm();
        this.refresh();
    }

    /**
     * What the Escape key does.
     *
     * @param {KeyboardEvent} ev
     */
    onKeydown(ev) {
        if (!this.state.open) {
            return;
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            ev.stopPropagation();
            this.close();
        }
    }
}

PastePanel.template = "xrp_sheet.PastePanel";
PastePanel.props = [];

/**
 * The host of the panel.
 *
 * The panel is mounted into the document rather than drawn inside the
 * list, so that it sits over the application instead of over the rows.
 * A list that scrolls would otherwise carry the panel away with it, and
 * a panel that is a child of the list is a panel that has to be drawn
 * again every time the list is.
 */
let panelHost = null;

/**
 * Mount the panel into the document.
 *
 * @param {object} env the owl environment
 */
export function mountPastePanel(env) {
    if (panelHost) {
        return;
    }
    panelHost = document.createElement("div");
    panelHost.id = "xrp_sheet_root";
    panelHost.className = "xrp-sheet-host";
    document.body.appendChild(panelHost);
    // The mount is a promise: it resolves when the panel is on the
    // screen. A rejection is the panel failing to render, and it is not
    // caught by a surrounding try/catch — the promise rejects after
    // the call has returned.
    Promise.resolve(
        mount(PastePanel, panelHost, {
            env,
            props: {},
            templates,
            name: "XRP Paste Panel",
        })
    ).catch((error) => {
        console.error("the XRP paste panel failed to mount", error);
    });
}

/**
 * The list.
 *
 * The list is patched rather than replaced: the rows, the columns and
 * the way a row is opened are all upstream's. What is added is the
 * reading of a paste, and the panel that asks before anything is
 * written.
 */
patch(ListRenderer.prototype, {
    setup() {
        super.setup(...arguments);

        // The service is read from the environment rather than through
        // `useService`, because `useService` throws when the service is
        // absent — and the list has to work whether or not this addon
        // is installed.
        this.sheet = this.env.services.xrp_sheet || null;
        if (!this.sheet) {
            return;
        }

        // The panel lives in its own layer, over the application.
        mountPastePanel(this.env);

        /**
         * The listeners are registered here, by hand, and taken off
         * when the list goes away.
         *
         * The engine's own `useExternalListener` and `useBus` are
         * built on an effect, and an effect is run on every render, so
         * a listener registered through them would be registered again
         * and again, and the listeners would pile up: one paste would
         * then be read by every render that ever happened.
         */
        this.boundPaste = (ev) => this.onPaste(ev);
        this.boundPointer = (ev) => this.onPointerDown(ev);
        this.boundKeydown = (ev) => this.onKeydown(ev);
        document.addEventListener("paste", this.boundPaste);
        document.addEventListener("pointerdown", this.boundPointer, true);
        document.addEventListener("keydown", this.boundKeydown, true);
        onWillUnmount(() => {
            document.removeEventListener("paste", this.boundPaste);
            document.removeEventListener("pointerdown", this.boundPointer, true);
            document.removeEventListener("keydown", this.boundKeydown, true);
            if (activeList === this) {
                activeList = null;
            }
        });
    },

    /**
     * Remember the list that was clicked into.
     *
     * @param {Event} ev
     */
    onPointerDown(ev) {
        if (!this.owns(ev.target)) {
            return;
        }
        activeList = this;
    },

    /**
     * Read a paste that landed on the list.
     *
     * The clipboard is read through the paste event rather than through
     * `navigator.clipboard`: the event is what a person triggers with
     * Ctrl+V, it asks for no permission, and the browser has already
     * put the text there.
     *
     * @param {ClipboardEvent} ev
     */
    onPaste(ev) {
        if (!this.sheet || this.sheet.state.open || this.sheet.state.busy) {
            return;
        }
        if (!this.owns(ev.target)) {
            return;
        }
        const clipboard = ev.clipboardData;
        if (!clipboard) {
            return;
        }
        const text = clipboard.getData("text/plain");
        if (!text || !text.trim()) {
            return;
        }
        // A single cell pasted into a field that is being edited is
        // that field's text, not a row for the list. A block of cells
        // is a row, even when the paste lands on a field.
        if (isEditableField(ev.target) && !text.includes("\t") && !text.includes("\n")) {
            return;
        }
        ev.preventDefault();
        this.sheet.prepare(text, this.props.list, this.listColumns());
    },

    /**
     * Whether a paste that landed on an element belongs to this list.
     *
     * A paste that landed inside another list belongs to that list, and
     * a paste that landed nowhere in particular belongs to the list
     * that was clicked into last.
     *
     * @param {EventTarget|null} target
     * @returns {boolean}
     */
    owns(target) {
        const root = this.rootRef ? this.rootRef.el : null;
        if (root && target && root.contains(target)) {
            return true;
        }
        const element = target && target.nodeType ? target : null;
        if (element && element.closest && element.closest(".x_list_renderer")) {
            // It landed inside a list, and it is not this one.
            return false;
        }
        // It landed nowhere in particular: the document has the focus.
        const active = document.activeElement;
        if (active && active !== document.body && active !== document.documentElement) {
            return false;
        }
        return activeList === this;
    },

    /**
     * The columns of the list, in the order they are shown.
     *
     * The order is the order on screen, so that a paste which is
     * matched by position lands where the person expects it to.
     *
     * @returns {object[]}
     */
    listColumns() {
        const list = this.props.list;
        const fields = (list && list.fields) || {};
        const columns = (this.state && this.state.columns) || [];
        return columns
            .filter((column) => column.type === "field" && column.name)
            .map((column) => {
                const field = fields[column.name] || {};
                return {
                    name: column.name,
                    label: column.label || field.string || column.name,
                    type: field.type || column.type,
                };
            });
    },

    /**
     * What the Escape key does.
     *
     * @param {KeyboardEvent} ev
     */
    onKeydown(ev) {
        if (!this.sheet || !this.sheet.state.open) {
            return;
        }
        if (ev.key === "Escape") {
            ev.preventDefault();
            ev.stopPropagation();
            this.sheet.close();
        }
    },
});

ListRenderer.components = {
    ...ListRenderer.components,
    PastePanel,
};
