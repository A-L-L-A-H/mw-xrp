/** @xrp-module **/

import { ListRenderer } from "@web/views/list/list_renderer";
import { patch } from "@web/core/utils/patch";
import { useEffect } from "@xrp/owl";
import { mountBulkSheet } from "./bulk_sheet";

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
        // The sheet lives in its own layer, over the application.
        mountBulkSheet(this.env);

        // The selection is watched rather than read once.
        //
        // The list's `selection` is a getter that counts the records
        // that are ticked. Nothing tells anybody when that count
        // changes: the list redraws itself, but a bar that lives
        // outside the list is not redrawn with it. So the count is read
        // as a dependency, and the bar is told whenever it moves.
        //
        // This is the same way the list controller watches it, and the
        // same way the control panel's own selection box stays in step.
        useEffect(
            () => {
                this.refresh();
            },
            () => [this.props.list.selection.length]
        );
    },

    /**
     * The number of selected rows.
     *
     * The selection is read off the list's model: the records that are
     * selected. The list's own state is not touched — it carries the
     * columns, and overwriting it leaves the list with nothing to draw.
     */
    refresh() {
        if (!this.bulk) {
            return;
        }
        const selection = this.props.list.selection || [];
        const ids = selection.map((record) => record.resId);
        // The list is remembered so that it can be re-read once an
        // action has been run on it.
        this.bulk.currentList = this.props.list;
        // The selection is only handed over when it has changed. The
        // service announces every change on the bus, and the bar is
        // listening — so handing it over every time would be a loop
        // that never ends.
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
