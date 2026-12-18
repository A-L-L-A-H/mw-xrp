/** @xrp-module **/

import { Component, onWillUnmount, useState } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";
import { useBusOnce } from "@xrp_shell/js/shell/bus";
import { bulkService } from "./bulk_service";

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
