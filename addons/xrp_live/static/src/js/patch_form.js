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
    async refresh() {
        const { model, id } = this.props;
        if (!model || !id) {
            this.state.count = 0;
            return;
        }
        // The count is asked of the server, because the server is the
        // one that knows about the other people. The service keeps the
        // answer, and the strip reads it, so the question is asked once
        // and not once per person who is looking.
        await this.presence.refresh(model, id);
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
        //
        // The form's model is not read here: the form has not loaded
        // its record yet when it is built, so there is nothing to
        // read. The record is picked up when the model says it is
        // ready.
        this.onRecordOpen = () => {
            const record = this.model && this.model.root;
            if (!record || !record.resId) {
                return;
            }
            this.presenceState.model = record.resModel;
            this.presenceState.id = record.resId;
            this.presence.open(record.resModel, record.resId);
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
        //
        // The model is listened to rather than waited for with a
        // timer: the form may take as long as it likes to load, and a
        // timer that fires early finds no record at all.
        this.presenceModelBound = () => this.onRecordOpen();
        if (this.model && this.model.bus) {
            this.model.bus.addEventListener("update", this.presenceModelBound);
        }
        // The record may not be there yet: the form loads it after it
        // is built, and how long that takes is the server's business.
        // A few tries, a moment apart, is enough for any form; and the
        // model is listened to as well, so the record is found even when
        // it takes longer than that.
        this.openAttempts = 0;
        this.openTimer = setTimeout(() => this.tryOpen(), 300);
        // The count is read again every now and then.
        //
        // Somebody else opening the same record is not something this
        // form hears about: the server is told when they arrive, and
        // this form has to ask. Asking every half minute is cheap and
        // is soon enough: the person who wants to know is looking at
        // the record, and half a minute is a moment.
        this.pollTimer = setInterval(() => this.poll(), 30000);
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
            if (this.pollTimer) {
                clearInterval(this.pollTimer);
                this.pollTimer = null;
            }
            if (this.model && this.model.bus && this.presenceModelBound) {
                this.model.bus.removeEventListener("update", this.presenceModelBound);
            }
            this.onRecordClose();
            if (this.env.bus) {
                this.env.bus.removeEventListener("XRP_PRESENCE_CHANGED", this.bound);
            }
        });
    },

    /**
     * Try to tell the server that this record is open.
     *
     * The record is not there the moment the form is built, so the
     * trying goes on for a moment. When the record turns up, the
     * trying stops.
     */
    tryOpen() {
        const record = this.model && this.model.root;
        if (record && record.resId) {
            this.onRecordOpen();
            return;
        }
        this.openAttempts += 1;
        if (this.openAttempts > 20) {
            // Twenty tries is two seconds and more. A form that takes
            // longer than that to load is a form with something wrong
            // with it, and the model listener will still find the
            // record when it arrives.
            return;
        }
        this.openTimer = setTimeout(() => this.tryOpen(), 300);
    },

    /**
     * Ask the server how many people are looking at this record.
     *
     * The answer is put into the state, and the state is what the strip
     * draws.
     */
    async poll() {
        const { model, id } = this.presenceState;
        if (!model || !id) {
            return;
        }
        await this.presence.refresh(model, id);
        this.presenceState.count = this.presence.count(model, id);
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

    /**
     * The strip's own state.
     *
     * The strip is drawn by a component of its own, and it reads the
     * count from the service. The form's state is only a note of which
     * record is being looked at, so that the form can tell the service
     * when it is closed.
     */
    get presenceCount() {
        return this.presenceState.count;
    }
});

FormController.components = {
    ...FormController.components,
    PresenceStrip,
};
