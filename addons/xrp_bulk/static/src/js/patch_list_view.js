/** @xrp-module **/

import { ListRenderer } from "@web/views/list/list_renderer";
import { patch } from "@web/core/utils/patch";
import { mount, useState } from "@xrp/owl";
import { templates } from "@web/core/assets";
import { BulkSelectionBar, BulkSheet, mountBulkSheet } from "./bulk_sheet";

/**
 * The list.
 *
 * The list is patched rather than replaced: the rows, the columns and
 * the way a row is opened are all upstream's. What is added is the bar
 * that says how many rows are selected, and the component that draws it.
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
        // The count is held in its own state rather than in the list's.
        // The list's own state carries the columns, and overwriting it
        // takes the columns with it: the list then has nothing to draw.
        this.bulkState = useState({
            count: 0,
        });
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_BULK_CHANGED", this.bound);
        }
        // The sheet lives in its own layer, over the application.
        mountBulkSheet(this.env);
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
        this.bulkState.count = ids.length;
        // The selection is only handed over when it has changed. The
        // service announces every change on the bus, and this is called
        // from that announcement — so handing it over every time would
        // be a loop that never ends.
        const current = this.bulk.state.ids;
        const same =
            current.length === ids.length &&
            current.every((id, index) => id === ids[index]) &&
            this.bulk.state.model === this.props.list.resModel;
        if (same) {
            return;
        }
        this.bulk.setSelection(ids, this.props.list.resModel);
    },
});

ListRenderer.components = {
    ...ListRenderer.components,
    BulkSelectionBar,
};
