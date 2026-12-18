/** @xrp-module **/

import { registry } from "@web/core/registry";
import { reactive } from "@xrp/owl";
// The patch is imported for its side effect: a module that patches
// something is only reached when something imports it.
import "./patch_list_view";

/**
 * The event the changes are announced on.
 */
export const BULK_EVENT = "XRP_BULK_CHANGED";

/**
 * The registry the bulk actions are contributed to.
 *
 * An action is a plain object: an id, a name to show, the model it applies
 * to (or "*" for one that applies to anything), and the work to do. The
 * work is given the ids of the records that are selected and returns a
 * promise, so an action that talks to the server says so.
 *
 * @typedef {Object} BulkAction
 * @property {string} id
 * @property {string} name
 * @property {string} model the model it applies to, or "*" for any
 * @property {(ids: number[], model?: string|null) => Promise<any>} onRecord
 * @property {boolean} [primary] the one action that is emphasised
 */

/**
 * The bulk service.
 *
 * There is no selection service in this product, so the selection is read
 * off the list renderer and kept here. That makes this service the one
 * place that knows what is selected, and the sheet and the floating bar
 * both read it from here rather than from the list.
 *
 * The state is reactive. The state is not read by a component directly,
 * though: a component that reads a reactive object is redrawn when it
 * changes, but only if the reactive object was made with a callback. The
 * callback here is the announcement on the bus, and the components listen
 * for that and copy the state into their own. That is the same pattern
 * the toasts use, and it is the one that works.
 */
class BulkService {
    constructor() {
        /**
         * The ids of the records that are selected.
         *
         * They are held as a plain array inside a reactive object, so that
         * replacing the array is what tells a component to redraw. The ids
         * themselves are numbers, and they are the only thing an action
         * needs.
         */
        this.state = reactive({
            /**
             * The ids of the selected records.
             */
            ids: [],
            /**
             * The model the selection was made in.
             *
             * It is kept with the ids because an action belongs to a model:
             * the actions for a contact are not the actions for an invoice.
             */
            model: null,
            /**
             * Whether the sheet is on the screen.
             */
            open: false,
            /**
             * Whether an action is running.
             */
            busy: false,
            /**
             * The actions that apply to the current model.
             */
            actions: [],
        });

        /**
         * The environment, once the service is started.
         */
        this.env = null;

        /**
         * The bus the announcements go out on.
         */
        this.bus = null;
    }

    /**
     * Build the service.
     *
     * The service needs nothing to work: it is a place to keep the
     * selection and the actions that apply to it.
     *
     * @param {Object} env
     * @param {Object} [deps]
     * @returns {BulkService} the service itself
     */
    start(env, deps) {
        this.env = env;
        this.bus = env ? env.bus : null;
        return this;
    }

    /**
     * The ids of the records that are selected.
     *
     * @returns {number[]}
     */
    get ids() {
        return this.state.ids;
    }

    /**
     * The model the selection was made in.
     *
     * @returns {string|null}
     */
    get model() {
        return this.state.model;
    }

    /**
     * Whether the sheet is on the screen.
     *
     * @returns {boolean}
     */
    get open() {
        return this.state.open;
    }

    /**
     * Whether an action is running.
     *
     * @returns {boolean}
     */
    get busy() {
        return this.state.busy;
    }

    /**
     * The actions that apply to the current model.
     *
     * @returns {BulkAction[]}
     */
    get actions() {
        return this.state.actions;
    }

    /**
     * Open the sheet.
     *
     * There is nothing to open when nothing is selected: a sheet with no
     * records in it is a sheet with no actions to offer.
     */
    open() {
        if (!this.state.ids.length) {
            return;
        }
        this.refreshActions();
        this.state.open = true;
        this.announce();
    }

    /**
     * Close the sheet.
     */
    close() {
        this.state.open = false;
        this.announce();
    }

    /**
     * Remember what is selected.
     *
     * The ids are copied rather than held: the list hands out an array
     * that it goes on to change, and the sheet would then be drawing a
     * selection that no longer exists.
     *
     * @param {number[]} ids
     * @param {string} model
     */
    setSelection(ids, model) {
        const next = Array.isArray(ids) ? ids.filter((id) => id !== undefined && id !== null) : [];
        const sameIds =
            next.length === this.state.ids.length && next.every((id, index) => id === this.state.ids[index]);
        const sameModel = model === this.state.model;
        if (sameIds && sameModel) {
            return;
        }
        this.state.ids = next;
        this.state.model = model || null;
        // The actions belong to the model, so they are read again whenever
        // the model changes — and only then, because they are read from a
        // registry that may grow while the list is on the screen.
        if (!sameModel) {
            this.refreshActions();
        }
        if (!next.length && this.state.open) {
            this.state.open = false;
        }
        this.announce();
    }

    /**
     * Read the actions that apply to the current model.
     *
     * An action applies when it is for this model or when it is for any
     * model at all. The actions come from the registry, so an addon that
     * contributes one needs nothing else than the contribution.
     */
    refreshActions() {
        const model = this.state.model;
        const contributed = registry.category("xrp_bulk.actions").getAll();
        this.state.actions = contributed.filter(
            (action) => action && (action.model === "*" || action.model === model)
        );
    }

    /**
     * Say that something changed.
     *
     * The components that draw the sheet and the bar listen for this.
     * The engine's own bus hook is built on an effect, and an effect is
     * run on every render, so a listener registered through it would be
     * registered again and again.
     */
    announce() {
        if (this.bus) {
            this.bus.trigger(BULK_EVENT);
        }
    }

    /**
     * Run an action on the selected records.
     *
     * The result is handed back so that the sheet can say what happened.
     * A failure is not swallowed here: the caller is the one that knows
     * how to tell the person, and it needs the error to do that.
     *
     * @param {BulkAction} action
     * @returns {Promise<any>} whatever the action returned
     */
    async run(action) {
        if (!action || typeof action.onRecord !== "function") {
            return undefined;
        }
        if (this.state.busy) {
            // Two actions at once would fight over the same records, and
            // the second one would report on the first one's work.
            return undefined;
        }
        const ids = [...this.state.ids];
        const model = this.state.model;
        this.state.busy = true;
        this.announce();
        try {
            // The model is handed to the action as well as the ids. An
            // action that is for any model at all — the one that reads
            // the fields of the model and decides what it can do — needs
            // to know which model it is working on, and the ids alone do
            // not say. An action that only cares about the ids ignores
            // the second argument, so nothing that was written before
            // this breaks.
            return await action.onRecord(ids, model);
        } finally {
            // The busy flag is cleared even when the action failed: a
            // sheet that stays locked after a failure is a sheet that
            // cannot be used again.
            this.state.busy = false;
            this.announce();
        }
    }
}

export const bulkService = new BulkService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the selection it holds is the selection on
 * the screen, so there is one of them and it is shared.
 */
bulkService.start = (env) => {
    bulkService.env = env;
    bulkService.bus = env ? env.bus : null;
    return bulkService;
};

registry.category("services").add("xrp_bulk", bulkService);
