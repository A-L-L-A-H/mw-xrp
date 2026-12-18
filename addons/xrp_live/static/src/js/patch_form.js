/** @xrp-module **/

import { Component, onWillUnmount, useState } from "@xrp/owl";
import { FormController } from "@web/views/form/form_controller";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";

/**
 * The strip that says who else is looking at the record.
 *
 * It sits in the control panel of the form, beside the other things
 * that are said about the record, and it is only there when there is
 * somebody else: a strip that is always there is a strip that nobody
 * reads.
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

    /**
     * Take the count from the service.
     *
     * The count the service holds is the one the server gave, and it is
     * the one that is drawn: the strip has to say what the server
     * thinks, not what the client guesses.
     */
    refresh() {
        const { model, id } = this.props;
        if (!model || !id) {
            this.state.count = 0;
            return;
        }
        this.state.count = this.presence.count(model, id);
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
        // The state is the form's own, and it carries the record being
        // edited. Overwriting it would leave the form with nothing to
        // draw, so the presence keeps its count under its own name.
        this.presenceState = useState({
            model: null,
            id: null,
            count: 0,
        });

        // The record is told that somebody has it open, and told again
        // when they close it. Without the second half the count would
        // only ever grow.
        //
        // The record is remembered when it is opened. Reading it again
        // at the end would read whatever the form shows at the end,
        // which is not always the record that was opened.
        this.presenceState.model = this.model && this.model.root ? this.model.root.resModel : null;
        this.presenceState.id = this.model && this.model.root ? this.model.root.resId : null;

        this.onRecordOpen = () => {
            const { model, id } = this.presenceState;
            if (model && id) {
                this.presence.open(model, id);
            }
        };
        this.onRecordClose = () => {
            const { model, id } = this.presenceState;
            if (model && id) {
                this.presence.close(model, id);
            }
        };
        this.bound = () => this.refresh();
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_PRESENCE_CHANGED", this.bound);
        }
        // The record is told that it is open once the form has settled,
        // because until then the record it is about is not known.
        this.openTimer = setTimeout(() => this.onRecordOpen(), 0);
        // The hook is a function rather than a method of the same name:
        // the engine calls the ones that were registered, not the ones
        // that happen to share the name.
        onWillUnmount(() => {
            // The timer is cleared before the record is released: a
            // timer that fires after the form is gone would announce a
            // presence that is never taken back.
            if (this.openTimer) {
                clearTimeout(this.openTimer);
                this.openTimer = null;
            }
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
        const { model, id } = this.presenceState;
        if (model && id) {
            this.presenceState.count = this.presence.count(model, id);
        }
    },
});

FormController.components = {
    ...FormController.components,
    PresenceStrip,
};
