/** @xrp-module **/

import { Component, onWillUnmount, useState } from "@xrp/owl";
import { FormController } from "@web/views/form/form_controller";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";

/**
 * The strip that says who else is looking at the record.
 *
 * It sits beside the name of the record and is only there when there is
 * somebody else, because a strip that is always there is a strip that
 * nobody reads.
 */
export class PresenceStrip extends Component {
    setup() {
        this.presence = useService("xrp_presence");
        this.state = useState({
            count: 0,
        });
        // The listener is registered here, in the setup, and taken off
        // when the component goes away. The engine's own bus hook is
        // built on an effect, and an effect is run on every render, so
        // a listener registered through it would be registered again
        // and again.
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_PRESENCE_CHANGED", this.bound);
        }
        this.refresh();
        // The hook is registered here rather than as a method of the
        // same name: the engine calls the ones that were registered.
        onWillUnmount(() => {
            if (this.env.bus) {
                this.env.bus.removeEventListener("XRP_PRESENCE_CHANGED", this.bound);
            }
        });
    }

    refresh() {
        this.state.count = this.presence.count(this.props.model, this.props.id);
    }
}

PresenceStrip.template = "xrp_live.PresenceStrip";
PresenceStrip.props = ["model", "id"];

/**
 * The form.
 *
 * The form is patched rather than replaced: the record it shows, the
 * buttons it has and the way it saves are all upstream's, and the
 * presence is a small addition to them.
 */
patch(FormController.prototype, {
    setup() {
        super.setup(...arguments);
        this.presence = useService("xrp_presence");
        this.state = useState({
            viewers: 0,
        });
        // The record is told that somebody has it open, and told again
        // when they close it. Without the second half the count would
        // only ever grow.
        this.onRecordOpen = () => {
            const record = this.model && this.model.root;
            if (record && record.resId) {
                this.presence.open(record.resModel, record.resId);
            }
        };
        this.onRecordClose = () => {
            const record = this.model && this.model.root;
            if (record && record.resId) {
                this.presence.close(record.resModel, record.resId);
            }
        };
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_PRESENCE_CHANGED", this.bound);
        }
        // The record is told that it is open once the form has settled,
        // because until then the record it is about is not known.
        setTimeout(() => this.onRecordOpen(), 0);
        // The hook is a function rather than a method of the same name:
        // the engine calls the ones that were registered, not the ones
        // that happen to share the name.
        onWillUnmount(() => {
            this.onRecordClose();
            if (this.env.bus) {
                this.env.bus.removeEventListener("XRP_PRESENCE_CHANGED", this.bound);
            }
        });
    },

    /**
     * The count of the people looking at this record.
     */
    refresh() {
        const record = this.model && this.model.root;
        if (record && record.resId) {
            this.state.viewers = this.presence.count(record.resModel, record.resId);
        }
    },
});

FormController.components = {
    ...FormController.components,
    PresenceStrip,
};
