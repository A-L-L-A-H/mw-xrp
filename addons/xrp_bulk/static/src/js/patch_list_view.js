/** @xrp-module **/

import { ListRenderer } from "@web/views/list/list_renderer";
import { patch } from "@web/core/utils/patch";
import { useState } from "@xrp/owl";

/**
 * The floating bar.
 *
 * It appears when rows are selected and says how many. It is an
 * addition to the list, not a replacement of it: the list keeps its
 * own selection UI, and the bar is the thing that says what can be
 * done with what is selected.
 */
patch(ListRenderer.prototype, {
    setup() {
        super.setup(...arguments);
        // The service is read from the environment rather than through
        // `useService`, because `useService` throws when the service is
        // absent — and the list has to work whether or not this addon
        // is installed.
        this.bulk = this.env.services.xrp_bulk || null;
        if (!this.bulk) {
            return;
        }
        this.state = useState({
            count: 0,
        });
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_BULK_CHANGED", this.bound);
        }
        this.refresh();
    },

    /**
     * The number of selected rows.
     *
     * The selection is read off the list's model: the records that are
     * selected. Reading it during the render is what registers the
     * dependency, so the bar appears and disappears as the selection
     * changes.
     */
    refresh() {
        if (!this.bulk) {
            return;
        }
        const selection = this.props.list.selection || [];
        const ids = selection.map((record) => record.resId);
        this.state.count = ids.length;
        this.bulk.setSelection(ids, this.props.list.resModel);
    },
});
