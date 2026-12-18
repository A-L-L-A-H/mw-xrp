/** @xrp-module **/

import { Component, useState } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";

/**
 * What each model needs to make a record.
 *
 * A creation is only as good as the fields it carries. A record that is
 * missing its one required field is refused by the server, and one that
 * carries fields nobody asked for is a guess. So each model declares
 * exactly what it needs, and the dialog asks for nothing more.
 *
 * The `fields` are the ones shown beside the name. The `required` field
 * is the one the model cannot do without — it is asked for in a second
 * box when the model has one, because a record of that kind is not a
 * record without it.
 */
export const CREATE_MODELS = {
    "res.partner": {
        label: "Kontak",
        /** The field the name is written to. */
        nameField: "name",
        /** The extra field the model needs, if it needs one. */
        required: null,
    },
    "sale.order": {
        label: "Pesanan Penjualan",
        nameField: "name",
        required: { field: "partner_id", label: "Pelanggan", relation: "res.partner" },
    },
    "account.move": {
        label: "Faktur",
        nameField: "ref",
        required: { field: "journal_id", label: "Jurnal", relation: "account.journal" },
    },
    "product.product": {
        label: "Produk",
        nameField: "name",
        required: { field: "type", label: "Jenis", relation: null },
    },
    "project.task": {
        label: "Tugas",
        nameField: "name",
        required: { field: "project_id", label: "Proyek", relation: "project.project" },
    },
    "crm.lead": {
        label: "Peluang",
        nameField: "name",
        required: null,
    },
};

/**
 * The values the second field can take, when it is a choice.
 *
 * A product's type is a stored selection with two values, and writing
 * the wrong one is refused. The two are named here so that the person
 * chooses rather than types.
 */
const PRODUCT_TYPES = [
    { value: "consu", label: "Konsumable" },
    { value: "service", label: "Jasa" },
];

/**
 * How many records the second field's list offers.
 *
 * Ten is enough to recognise the one that is wanted without turning the
 * dialog into a browser.
 */
const PARTNER_LIMIT = 10;

/**
 * The quick create.
 *
 * It is a dialog: it asks for a name, and for the one extra field the
 * model needs, and then it makes the record. It is deliberately not a
 * form — the whole point of it is that it takes one keystroke, so it
 * asks for the least it can and gets out of the way.
 */
export class QuickCreate extends Component {
    setup() {
        this.orm = useService("orm");
        this.action = useService("action");

        /**
         * The dialog's own state.
         *
         * It is `useState`, and not `reactive`: only `useState` binds an
         * object to the render of the component that owns it. A bare
         * `reactive` object changes without anything redrawing it, and
         * the field would never show what was typed into it.
         */
        this.state = useState({
            /** The name that was typed into the panel. */
            name: this.props.name || "",
            /** The value of the model's second field. */
            extra: "",
            /** True while the record is being made. */
            creating: false,
            /** The choices the second field offers. */
            choices: [],
        });

        /**
         * The model being created, and what it needs.
         *
         * An unknown model is not an error: the panel only ever offers
         * the models it knows, and a model that has been taken away
         * since then simply has nothing to create.
         */
        this.spec = CREATE_MODELS[this.props.model] || null;
    }

    /**
     * Whether the model needs a second field.
     */
    get needsExtra() {
        return Boolean(this.spec && this.spec.required);
    }

    /**
     * The label of the second field.
     */
    get extraLabel() {
        return this.spec && this.spec.required ? this.spec.required.label : "";
    }

    /**
     * The choices the second field offers.
     *
     * A choice that cannot be read is not a reason to fail: the dialog
     * still opens, and the person can type the value instead.
     */
    get isChoice() {
        return Boolean(
            this.spec && this.spec.required && this.spec.required.field === "type"
        );
    }

    /**
     * The name of the model, as the person knows it.
     */
    get modelLabel() {
        return this.spec ? this.spec.label : this.props.label || "";
    }

    /**
     * Ask the model for the choices the second field offers.
     *
     * This runs once, when the dialog is drawn, and it is a plain call
     * rather than an effect: an effect is run again on every render, so
     * the choices would be fetched again and again.
     */
    async onMounted() {
        if (!this.needsExtra) {
            return;
        }
        const required = this.spec.required;
        if (required.field === "type") {
            this.state.choices = PRODUCT_TYPES.map((entry) => ({
                value: entry.value,
                label: entry.label,
            }));
            this.state.extra = PRODUCT_TYPES[0].value;
            return;
        }
        if (!required.relation) {
            return;
        }
        try {
            const partners = await this.orm.searchRead(
                required.relation,
                [],
                ["name"],
                { limit: PARTNER_LIMIT }
            );
            this.state.choices = (partners || []).map((record) => ({
                value: record.id,
                label: record.name || String(record.id),
            }));
            if (this.state.choices.length) {
                this.state.extra = this.state.choices[0].value;
            }
        } catch (error) {
            // The relation may not be readable, or may not be there at
            // all. The dialog stays open either way: the person can
            // still make the record if the model allows it without the
            // second field.
            this.state.choices = [];
        }
    }

    /**
     * What the person typed into the name field.
     */
    onNameInput(ev) {
        this.state.name = ev.target.value;
    }

    /**
     * What the person chose for the second field.
     */
    onExtraInput(ev) {
        this.state.extra = ev.target.value;
    }

    /**
     * Whether the form is complete enough to be sent.
     */
    get canCreate() {
        if (!this.spec || this.state.creating) {
            return false;
        }
        if (!this.state.name.trim()) {
            return false;
        }
        if (this.needsExtra && !this.state.extra) {
            return false;
        }
        return true;
    }

    /**
     * Make the record.
     */
    async create() {
        if (!this.canCreate) {
            return;
        }
        const model = this.props.model;
        const values = { [this.spec.nameField]: this.state.name.trim() };
        if (this.needsExtra) {
            const required = this.spec.required;
            // A choice is written as it is; a relation is written as its
            // id. The field knows which of the two it is, and the value
            // arrives in the shape it expects.
            values[required.field] = this.isChoice
                ? this.state.extra
                : Number(this.state.extra);
        }
        this.state.creating = true;
        try {
            // The server answers with the ids it made, which is a list;
            // a single record is asked for with a list and answered
            // with a list.
            const ids = await this.orm.create(model, [values]);
            const id = Array.isArray(ids) ? ids[0] : ids;
            // The server answers with the id of the record it made. A
            // creation that answers with nothing has not made anything.
            if (!id) {
                throw new Error("the server did not return an id");
            }
            this.close();
            await this.afterCreate(id);
        } catch (error) {
            // A model the person cannot write to is refused by the
            // server. That is a failure of the request, not of the
            // client: it is reported and the dialog stays open.
            this.state.creating = false;
            this.notifyFailure(
                `Record ${this.modelLabel.toLowerCase()} tidak dapat dibuat.`
            );
        }
    }

    /**
     * Open the record that was made, and say so.
     *
     * @param {number} id
     */
    async afterCreate(id) {
        try {
            await this.action.doAction({
                type: "ir.actions.act_window",
                res_model: this.props.model,
                res_id: id,
                views: [[false, "form"]],
            });
        } catch (error) {
            // The record exists even if its form cannot be opened, so
            // this is reported and the toast is still offered.
        }
        this.notifyCreated(id);
    }

    /**
     * Say that the record was made, and offer to take it back.
     *
     * The undo is a plain function rather than a bound method: the toast
     * service keeps it and calls it later, and a bound method would
     * carry the component with it — a component that is gone by the time
     * the person presses the button.
     *
     * @param {number} id
     */
    notifyCreated(id) {
        const toast = this.env.services.toast;
        if (!toast || typeof toast.success !== "function") {
            return;
        }
        const model = this.props.model;
        const orm = this.orm;
        const undo = async () => {
            await orm.unlink(model, [id]);
        };
        toast.success(`${this.modelLabel} dibuat.`, { undo });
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

    /**
     * Close the dialog.
     *
     * The dialog service injects this prop into the child it shows.
     */
    close() {
        if (typeof this.props.close === "function") {
            this.props.close();
        }
    }
}

QuickCreate.template = "xrp_quick.QuickCreate";
QuickCreate.props = ["close", "model", "label", "name"];
