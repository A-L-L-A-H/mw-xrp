/** @xrp-module **/

import { Component, mount, onWillUnmount, useState } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";
import { templates } from "@web/core/assets";

/**
 * The sheet.
 *
 * It slides up from the bottom of the screen. It is not a menu that
 * drops down from a button: a menu is somewhere to look, and the sheet
 * is somewhere to put the hands.
 */
export class BulkSheet extends Component {
    setup() {
        this.bulk = useService("xrp_bulk");
        // The sheet's own state. A bare `reactive` object changes without
        // anything redrawing it, so the state that is drawn is the
        // component's own.
        this.state = useState({
            ids: [],
            model: null,
            open: false,
            busy: false,
            actions: [],
        });

        this.refresh = () => {
            this.state.ids = this.bulk.state.ids.slice();
            this.state.model = this.bulk.state.model;
            this.state.open = this.bulk.state.open;
            this.state.busy = this.bulk.state.busy;
            this.state.actions = this.bulk.state.actions.slice();
        };

        // The listener is registered once, in the setup, and taken off
        // when the component goes away. The engine's own bus hook is
        // built on an effect, and an effect is run on every render, so a
        // listener registered through it would be registered again and
        // again.
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_BULK_CHANGED", this.bound);
        }
        onWillUnmount(() => {
            if (this.env.bus) {
                this.env.bus.removeEventListener("XRP_BULK_CHANGED", this.bound);
            }
        });

        this.refresh();
    }

    close() {
        this.bulk.close();
    }

    async run(action) {
        await this.bulk.run(action);
        this.refresh();
    }

    onKeydown(ev) {
        if (ev.key === "Escape") {
            ev.preventDefault();
            ev.stopPropagation();
            this.close();
        }
    }
}

BulkSheet.template = "xrp_bulk.BulkSheet";
BulkSheet.props = [];

/**
 * The bar that says how many rows are selected.
 *
 * It is mounted into the document rather than drawn inside the list,
 * so that it sits over the bottom of the screen the way the sheet does.
 * A list that scrolls would otherwise carry the bar away with it.
 */
export class BulkSelectionBar extends Component {
    setup() {
        this.bulk = this.env.services.xrp_bulk || null;
        this.state = useState({
            count: 0,
        });
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_BULK_CHANGED", this.bound);
        }
        onWillUnmount(() => {
            if (this.env.bus) {
                this.env.bus.removeEventListener("XRP_BULK_CHANGED", this.bound);
            }
        });
        this.refresh();
    }

    refresh() {
        if (!this.bulk) {
            return;
        }
        this.state.count = this.bulk.state.ids.length;
    }

    async open() {
        if (this.bulk) {
            await this.bulk.open();
            this.refresh();
        }
    }
}

BulkSelectionBar.template = "xrp_bulk.SelectionBar";
BulkSelectionBar.props = [];

/**
 * The host of the sheet.
 *
 * The sheet is mounted into the document rather than drawn inside the
 * list, so that it slides up over the application instead of over the
 * rows.
 */
let sheetHost = null;
let barHost = null;

/**
 * Mount the sheet into the document.
 *
 * @param {object} env the owl environment
 */
export function mountBulkSheet(env) {
    if (sheetHost) {
        return;
    }
    // The bar is mounted beside the sheet. It is not drawn inside the
    // list: every list renderer has its own map of components, and a
    // subclass overrides it, so a child added to the standard template
    // does not reach the lists that render another template.
    barHost = document.createElement("div");
    barHost.id = "xrp_bulk_bar_root";
    barHost.className = "xrp-bulk-bar-root";
    document.body.appendChild(barHost);
    Promise.resolve(
        mount(BulkSelectionBar, barHost, {
            env,
            props: {},
            templates,
            name: "XRP Bulk Bar",
        })
    ).catch((error) => {
        console.error("the XRP bulk bar failed to mount", error);
    });
    sheetHost = document.createElement("div");
    sheetHost.id = "xrp_bulk_root";
    sheetHost.className = "xrp-bulk-root";
    document.body.appendChild(sheetHost);
    try {
        // The mount is a promise: it resolves when the sheet is on the
        // screen. A rejection is the sheet failing to render.
        Promise.resolve(
            mount(BulkSheet, sheetHost, {
                env,
                props: {},
                templates,
                name: "XRP Bulk Sheet",
            })
        ).catch((error) => {
            console.error("the XRP bulk sheet failed to mount", error);
        });
    } catch (error) {
        console.error("the XRP bulk sheet failed to mount", error);
    }
}
