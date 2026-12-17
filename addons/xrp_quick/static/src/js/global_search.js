/** @xrp-module **/

import { Component, onMounted, onWillUnmount, useRef, useState } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";
import { QuickCreate } from "./quick_create";

/**
 * The models the panel searches, in the order they are searched.
 *
 * The order is the order the results are shown in, so the model a person
 * uses most often comes first. Each entry carries the label shown next to a
 * result, because "a record" is not something a person can act on — they
 * need to know whether the thing they found is a contact or an invoice.
 */
export const SEARCH_MODELS = [
    { model: "res.partner", label: "Contact" },
    { model: "sale.order", label: "Sales Order" },
    { model: "account.move", label: "Invoice" },
    { model: "product.product", label: "Product" },
    { model: "project.task", label: "Task" },
    { model: "crm.lead", label: "Opportunity" },
];

/**
 * How many results are asked of each model.
 *
 * Five is enough to recognise a record without turning the panel into a
 * list, and it keeps the query cheap on the models that have a lot of
 * records.
 */
const RESULTS_PER_MODEL = 5;

/**
 * How long the panel waits after the last keystroke before it searches.
 *
 * The wait is what makes the panel usable: a query on every keystroke
 * would send six requests per character, and the results would arrive
 * out of order.
 */
const SEARCH_DELAY = 200;

/**
 * The shortest query worth sending.
 *
 * One character matches too much to be useful and costs the most to
 * compute, so the panel waits for two.
 */
const MIN_QUERY_LENGTH = 2;

/**
 * The bus event that opens the panel.
 *
 * The bus is how the panel is reached from outside its own tree: the
 * keyboard service in the shell owns the keys, and the shell is mounted
 * into the document rather than into the client's tree.
 */
export const OPEN_EVENT = "XRP_GLOBAL_SEARCH_OPEN";

export class GlobalSearch extends Component {
    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.dialog = useService("dialog");

        this.state = useState({
            query: "",
            results: [],
            /** The result the keyboard is on. */
            selected: 0,
            /** True while a search is in flight. */
            searching: false,
            /** The model the person is about to create a record in. */
            createModel: null,
        });

        this.inputRef = useRef("input");

        /**
         * The timer of the pending search.
         *
         * It is kept here rather than in the state because it is not
         * something the template draws: changing it should not make the
         * panel redraw.
         */
        this.searchTimer = null;

        /**
         * The id of the search that is in flight.
         *
         * Every search gets a number. When a search comes back, it is
         * only used if it is still the newest one — otherwise the
         * results of a slow search would overwrite the results of a
         * fast one that came later.
         */
        this.searchId = 0;

        this.boundKeydown = (ev) => this.onKeydown(ev);
    }

    onMounted() {
        document.addEventListener("keydown", this.boundKeydown, true);
    }

    onWillUnmount() {
        document.removeEventListener("keydown", this.boundKeydown, true);
        if (this.searchTimer) {
            clearTimeout(this.searchTimer);
            this.searchTimer = null;
        }
    }

    /**
     * The panel is opened from the shell, which is mounted into the
     * document. The panel asks for the keyboard on mount and gives it
     * back on unmount.
     */
    static async start(env, { keyboard, ...deps }) {
        const component = new GlobalSearch(env, deps);
        const { Component: _Component, ...rest } = component;
        return component;
    }

    /**
     * Focus the field.
     *
     * The focus is taken in a task of its own: the panel has to be on the
     * screen before the field can be focused, and the click that opened
     * it must not steal the focus back.
     */
    focusInput() {
        setTimeout(() => {
            if (this.inputRef.el) {
                this.inputRef.el.focus();
                this.inputRef.el.select();
            }
        }, 0);
    }

    /**
     * What the person has typed.
     */
    onInput(ev) {
        this.state.query = ev.target.value;
        this.state.selected = 0;
        this.scheduleSearch();
    }

    /**
     * Schedule a search.
     *
     * The timer is set again on every keystroke, so the search only runs
     * once the person has stopped typing.
     */
    scheduleSearch() {
        if (this.searchTimer) {
            clearTimeout(this.searchTimer);
            this.searchTimer = null;
        }
        const query = this.state.query.trim();
        if (query.length < MIN_QUERY_LENGTH) {
            this.state.results = [];
            this.state.searching = false;
            return;
        }
        this.state.searching = true;
        this.searchTimer = setTimeout(() => {
            this.searchTimer = null;
            this.runSearch(query);
        }, SEARCH_DELAY);
    }

    /**
     * Search every model at once.
     *
     * One model that fails is skipped: a person without access to
     * invoices must still be able to find a contact, and the failure
     * must not take the panel down.
     *
     * @param {string} query
     */
    async runSearch(query) {
        const searchId = ++this.searchId;
        const settled = await Promise.all(
            SEARCH_MODELS.map((entry) => this.searchModel(entry, query))
        );
        // A newer search has already been started, so this one is stale.
        if (searchId !== this.searchId) {
            return;
        }
        this.state.results = settled.flat();
        this.state.searching = false;
        this.state.selected = 0;
    }

    /**
     * Search one model.
     *
     * @param {{model: string, label: string}} entry
     * @param {string} query
     * @returns {Promise<object[]>}
     */
    async searchModel(entry, query) {
        try {
            const records = await this.orm.searchRead(
                entry.model,
                [["display_name", "ilike", query]],
                ["display_name"],
                { limit: RESULTS_PER_MODEL }
            );
            return records.map((record) => ({
                model: entry.model,
                label: entry.label,
                id: record.id,
                name: record.display_name || "",
            }));
        } catch (error) {
            // The model may not be installed, or the person may have no
            // access to it. Neither is a reason to break the panel.
            return [];
        }
    }

    /**
     * The result the keyboard is on.
     */
    get selectedResult() {
        return this.state.results[this.state.selected] || null;
    }

    /**
     * Whether there is an exact match for what was typed.
     *
     * The panel offers to create a record only when there is nothing to
     * open: offering to create a record that already exists is worse
     * than useless.
     */
    get hasExactMatch() {
        const query = this.state.query.trim().toLowerCase();
        if (!query) {
            return false;
        }
        return this.state.results.some(
            (result) => result.name.trim().toLowerCase() === query
        );
    }

    /**
     * The models a record can be created in.
     *
     * Only the models the panel searches are offered: a person who is
     * looking for an invoice is not asking for a purchase order.
     */
    get creatableModels() {
        return SEARCH_MODELS;
    }

    onKeydown(ev) {
        switch (ev.key) {
            case "Escape":
                ev.preventDefault();
                ev.stopPropagation();
                this.close();
                break;
            case "ArrowDown":
                ev.preventDefault();
                ev.stopPropagation();
                this.move(1);
                break;
            case "ArrowUp":
                ev.preventDefault();
                ev.stopPropagation();
                this.move(-1);
                break;
            case "Enter":
                ev.preventDefault();
                ev.stopPropagation();
                this.runSelected();
                break;
        }
    }

    /**
     * Move the selection, wrapping around at both ends.
     *
     * @param {number} delta
     */
    move(delta) {
        const count = this.state.results.length;
        if (!count) {
            return;
        }
        this.state.selected = (this.state.selected + delta + count) % count;
    }

    /**
     * Open the result the keyboard is on.
     */
    runSelected() {
        const result = this.selectedResult;
        if (result) {
            this.openResult(result);
            return;
        }
        // Nothing is selected, so the person meant to create a record.
        const model = this.state.createModel || this.creatableModels[0];
        if (model) {
            this.createRecord(model);
        }
    }

    /**
     * Open a record's form.
     *
     * A record that cannot be opened must not break the panel: the
     * failure is reported and the panel stays where it is.
     *
     * @param {object} result
     */
    async openResult(result) {
        try {
            await this.action.doAction({
                type: "ir.actions.act_window",
                res_model: result.model,
                res_id: result.id,
                views: [
                    [false, "list"],
                    [false, "form"],
                ],
                domain: [["id", "=", result.id]],
                context: {},
            });
            this.close();
        } catch (error) {
            this.notifyFailure(`Could not open “${result.name}”.`);
        }
    }

    /**
     * Create a record from what was typed.
     *
     * The panel hands the work to the quick-create component, which owns
     * the fields each model needs and the undo.
     *
     * @param {{model: string, label: string}} entry
     */
    createRecord(entry) {
        const name = this.state.query.trim();
        if (!name) {
            return;
        }
        const close = this.dialog.add(
            QuickCreate,
            {
                model: entry.model,
                label: entry.label,
                name: name,
                onCreated: (result) => this.openCreated(result),
            },
            {}
        );
        // The panel closes when the create dialog closes, so the two are
        // never on the screen at once.
        this.close();
        this.closeCreateDialog = close;
    }

    /**
     * Open a record that was just created.
     *
     * @param {object} result
     */
    async openCreated(result) {
        if (!result || !result.id) {
            return;
        }
        try {
            await this.action.doAction({
                type: "ir.actions.act_window",
                res_model: result.model,
                res_id: result.id,
                views: [
                    [false, "list"],
                    [false, "form"],
                ],
                domain: [["id", "=", result.id]],
                context: {},
            });
        } catch (error) {
            this.notifyFailure("The record was created but could not be opened.");
        }
    }

    /**
     * Report a failure, if there is a way to report it.
     */
    notifyFailure(message) {
        // The toast service lives in another addon. It may not be there,
        // and a missing toast must not turn a small failure into a
        // bigger one.
        const toast = this.env.services.toast;
        if (toast && typeof toast.danger === "function") {
            toast.danger(message);
        }
    }

    /**
     * Close the panel.
     */
    close() {
        this.state.query = "";
        this.state.results = [];
        this.state.selected = 0;
        this.state.searching = false;
        if (this.searchTimer) {
            clearTimeout(this.searchTimer);
            this.searchTimer = null;
        }
        this.env.bus.trigger("XRP_GLOBAL_SEARCH_CLOSE");
    }
}

GlobalSearch.template = "xrp_quick.GlobalSearch";
GlobalSearch.props = [];
