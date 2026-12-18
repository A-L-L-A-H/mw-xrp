/** @xrp-module **/

import { Component, mount, onWillUnmount, useRef, useState } from "@xrp/owl";
import { templates } from "@web/core/assets";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { WebClient } from "@web/webclient/webclient";
import { useBusOnce } from "@xrp_shell/js/shell/bus";
import { QuickCreate } from "./quick_create";

/**
 * The models the panel searches, in the order they are searched.
 *
 * The order is the order the results are shown in, so the model a person
 * uses most often comes first. Each entry carries the label shown next to
 * a result, because "a record" is not something a person can act on — they
 * need to know whether the thing they found is a contact or an invoice.
 *
 * The `searchField` is the field the query is matched against. It is
 * always a real, stored field: `display_name` is computed, and a domain
 * on a computed field does not survive the trip to the server — it comes
 * back as an empty domain, which matches everything and tells the person
 * nothing.
 */
export const SEARCH_MODELS = [
    { model: "res.partner", label: "Kontak", searchField: "name" },
    { model: "sale.order", label: "Pesanan Penjualan", searchField: "name" },
    { model: "account.move", label: "Faktur", searchField: "ref" },
    { model: "product.product", label: "Produk", searchField: "name" },
    { model: "project.task", label: "Tugas", searchField: "name" },
    { model: "crm.lead", label: "Peluang", searchField: "name" },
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

/**
 * The key that opens the panel.
 *
 * It is ctrl and the slash, and not ctrl and the k: the web client's own
 * command palette binds control+k globally, and the shell's keyboard
 * service binds ctrl/cmd+K as well. Two of them already own that chord,
 * and a third one on the same key would be a coin toss. The slash has no
 * owner anywhere in the tree.
 */
const OPEN_KEY = "/";

/**
 * The panel itself.
 *
 * It is a field at the top and a list below it: the shape a person
 * already knows from every command palette they have ever used, and the
 * shape that needs no explanation.
 */
export class GlobalSearch extends Component {
    setup() {
        this.orm = useService("orm");
        this.action = useService("action");

        /**
         * The panel's own state.
         *
         * It is `useState`, and not `reactive`: only `useState` binds an
         * object to the render of the component that owns it. A bare
         * `reactive` object changes without anything redrawing it, and
         * the results would never appear.
         */
        this.state = useState({
            /** Whether the panel is on screen. */
            open: false,
            /** What the person has typed. */
            query: "",
            /** The results, in the order they are shown. */
            results: [],
            /** The result the keyboard is on. */
            selected: 0,
            /** True while a search is in flight. */
            searching: false,
            /** True once a search has come back empty. */
            searched: false,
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

        /**
         * The key that opens the panel.
         *
         * The listener is registered here, by hand, rather than through
         * the engine's own bus hook: that hook is built on an effect,
         * and the engine runs an effect's callback again on every render,
         * so a component that re-renders would register the listener
         * again and the listeners would pile up.
         */
        this.boundKeydown = (ev) => this.onKeydown(ev);
        document.addEventListener("keydown", this.boundKeydown, true);
        onWillUnmount(() => {
            document.removeEventListener("keydown", this.boundKeydown, true);
        });

        // The shell's keyboard fires the event on the bus. The helper
        // registers the listener once, in the setup, and takes it off
        // when the panel goes away.
        useBusOnce(this, this.env.bus, OPEN_EVENT, () => this.open());
    }

    /**
     * Open the panel.
     */
    open() {
        this.state.open = true;
        this.state.query = "";
        this.state.results = [];
        this.state.selected = 0;
        this.state.searching = false;
        this.state.searched = false;
        // The focus is taken in a task of its own: the panel has to be
        // on the screen before the field can be focused, and the click
        // that opened it must not steal the focus back.
        setTimeout(() => {
            if (this.inputRef.el) {
                this.inputRef.el.focus();
                this.inputRef.el.select();
            }
        }, 0);
    }

    /**
     * Close the panel.
     */
    close() {
        this.state.open = false;
        this.state.query = "";
        this.state.results = [];
        this.state.selected = 0;
        this.state.searching = false;
        this.state.searched = false;
        if (this.searchTimer) {
            clearTimeout(this.searchTimer);
            this.searchTimer = null;
        }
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
            this.state.searched = false;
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
        // A newer search has already been started, so this one is stale
        // and its results are not drawn.
        if (searchId !== this.searchId) {
            return;
        }
        this.state.results = settled.flat();
        this.state.searching = false;
        this.state.searched = true;
        this.state.selected = 0;
    }

    /**
     * Search one model.
     *
     * @param {{model: string, label: string, searchField: string}} entry
     * @param {string} query
     * @returns {Promise<object[]>}
     */
    async searchModel(entry, query) {
        try {
            const records = await this.orm.searchRead(
                entry.model,
                [[entry.searchField, "ilike", query]],
                [entry.searchField],
                { limit: RESULTS_PER_MODEL }
            );
            return (records || []).map((record) => ({
                model: entry.model,
                label: entry.label,
                id: record.id,
                name: record[entry.searchField] || "",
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
     * Whether there is something to show.
     *
     * The panel offers to create a record only when the search came back
     * empty: offering to create a record that already exists is worse
     * than useless, and the person can always search again.
     */
    get canCreate() {
        return (
            this.state.searched &&
            !this.state.searching &&
            this.state.results.length === 0 &&
            this.state.query.trim().length >= MIN_QUERY_LENGTH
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
        // The slash key opens the panel. It is handled here rather than
        // by the shell's keyboard service, because the panel lives in its
        // own layer and the key belongs with the thing it opens.
        if (
            ev.key === OPEN_KEY &&
            (ev.ctrlKey || ev.metaKey) &&
            !ev.altKey
        ) {
            ev.preventDefault();
            ev.stopPropagation();
            this.open();
            return;
        }
        if (!this.state.open) {
            return;
        }
        // The panel is a layer of its own, so it watches the document
        // rather than a field: the arrow keys have to work wherever the
        // person's attention happens to be.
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
        const entry = this.creatableModels[0];
        if (entry) {
            this.createRecord(entry);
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
                views: [[false, "form"]],
            });
            this.close();
        } catch (error) {
            this.notifyFailure(`“${result.name}” tidak dapat dibuka.`);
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
        // The quick create is shown by the dialog service, which is part
        // of the web client rather than of this panel: it is a modal,
        // and the panel is not one. The panel closes under it so that the
        // two are never on the screen at once.
        const dialog = this.env.services.dialog;
        if (!dialog || typeof dialog.add !== "function") {
            this.notifyFailure("Layanan dialog tidak tersedia.");
            return;
        }
        try {
            dialog.add(
                QuickCreate,
                {
                    model: entry.model,
                    label: entry.label,
                    name: name,
                },
                {}
            );
        } catch (error) {
            this.notifyFailure("Record tidak dapat dibuat.");
            return;
        }
        this.close();
    }

    /**
     * Report a failure, if there is a way to report it.
     *
     * The toast service lives in another addon. It may not be there,
     * and a missing toast must not turn a small failure into a bigger
     * one.
     */
    notifyFailure(message) {
        const toast = this.env.services.toast;
        if (toast && typeof toast.danger === "function") {
            toast.danger(message);
        }
    }
}

GlobalSearch.template = "xrp_quick.GlobalSearch";
GlobalSearch.props = [];

/**
 * The host the panel is mounted into.
 *
 * @type {HTMLElement|null}
 */
let host = null;

/**
 * @type {Promise<any>|null}
 */
let root = null;

/**
 * Mount the panel into the document.
 *
 * The panel lives in the shell's layer: it is appended to the body,
 * with the same templates the client already has, so it draws over the
 * application rather than inside it. The navbar, the dialogs and the
 * overlay all sit below it.
 *
 * @param {object} env the owl environment
 */
export function mountGlobalSearch(env) {
    if (host) {
        return root;
    }
    console.log("XRP quick: mounting");
    host = document.createElement("div");
    host.id = "xrp_quick_root";
    host.className = "xrp-quick-root";
    host.setAttribute("data-xrp-quick", "mounting");
    document.body.appendChild(host);
    try {
        // The mount is a promise: it resolves when the panel is on the
        // screen. A rejection is the panel failing to render, and it
        // has to be caught here — a try around a promise that is not
        // awaited catches nothing.
        root = mount(GlobalSearch, host, {
            env,
            props: {},
            templates,
            name: "XRP Pencarian Global",
        });
        Promise.resolve(root).then(
            () => host.setAttribute("data-xrp-quick", "mounted"),
            (error) => {
                console.error("the XRP global search failed to mount", error);
                host.remove();
                host = null;
            }
        );
    } catch (error) {
        // A panel that fails to mount must not take the client down with
        // it: the product still works, it just has no global search.
        console.error("the XRP global search failed to mount", error);
        host.remove();
        host = null;
    }
    return root;
}

// The client is where the environment is, and the environment is what
// the panel is mounted with. The patch is on the client rather than on a
// timer so that the panel is there before the first screen is painted:
// a search that appears a moment after the page does reads as a flash
// rather than as a thing that was always there.
patch(WebClient.prototype, {
    setup() {
        super.setup(...arguments);
        try {
            mountGlobalSearch(this.env);
        } catch (error) {
            console.error("the XRP global search failed to start", error);
        }
    },
});

