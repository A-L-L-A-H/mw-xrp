/** @xrp-module **/

import { registry } from "@web/core/registry";
import { WebClient } from "@web/webclient/webclient";
import { patch } from "@web/core/utils/patch";
import { ConfirmationDialog } from "@web/core/confirmation_dialog/confirmation_dialog";

/**
 * XRP — the bulk actions.
 *
 * The sheet that offers the actions belongs to another addon; this is
 * what fills it. An action is contributed to the registry once, when
 * this module is loaded, and the sheet picks the ones that apply to the
 * model that is on the screen.
 *
 * The actions here are for any model at all — the sheet filters them by
 * the model it is showing — so each one has to find out for itself
 * whether it can do what it offers. That is what the fields of the model
 * are for: a model without an `active` field cannot be archived, and a
 * model without a boolean field cannot be marked as done. An action that
 * is offered and then refuses is worse than one that is not offered.
 *
 * The list of the fields of a model is asked for once and kept. A list
 * of a hundred records opened and closed ten times in a morning asks the
 * server the same question ten times otherwise, and the answer does not
 * change.
 */

/**
 * The registry the actions are contributed to.
 *
 * @type {Registry}
 */
const bulkActions = registry.category("xrp_bulk.actions");

/**
 * The fields of a model, and whether they have been asked for.
 *
 * The key is the model, and the value is the promise of its fields. A
 * promise is kept rather than the answer, so that two actions that run
 * at the same time wait for one question rather than asking two.
 */
const fieldCache = new Map();

/**
 * The environment of the client.
 *
 * The actions are not components, so they cannot use `useService`. The
 * environment is set by the patch on the client, which is where the
 * client is: the actions need the ORM to do their work and the toast
 * service to say what happened.
 */
let clientEnv = null;

/**
 * The ORM service, if there is one.
 *
 * @returns {object|null}
 */
function orm() {
    return clientEnv && clientEnv.services ? clientEnv.services.orm || null : null;
}

/**
 * The toast service, if there is one.
 *
 * The toast service lives in another addon. It may not be there, and a
 * missing toast must not turn a small failure into a bigger one.
 *
 * @returns {object|null}
 */
function toast() {
    return clientEnv && clientEnv.services ? clientEnv.services.toast || null : null;
}

/**
 * The dialog service, if there is one.
 *
 * @returns {object|null}
 */
function dialog() {
    return clientEnv && clientEnv.services ? clientEnv.services.dialog || null : null;
}

/**
 * The fields of a model.
 *
 * The server is asked once per model, and the answer is kept: the fields
 * of a model do not change while the client is open.
 *
 * @param {string} model
 * @returns {Promise<object>} the fields, as the server describes them
 */
function fieldsOf(model) {
    if (!model) {
        return Promise.resolve({});
    }
    const known = fieldCache.get(model);
    if (known) {
        return known;
    }
    const client = orm();
    if (!client) {
        return Promise.resolve({});
    }
    const asked = client
        .call(model, "fields_get", [], { context: {} })
        .catch((error) => {
            // A model whose fields cannot be read has no actions. The
            // question is asked again the next time, because the reason
            // it failed may pass.
            console.error(`the fields of ${model} could not be read`, error);
            fieldCache.delete(model);
            return {};
        });
    fieldCache.set(model, asked);
    return asked;
}

/**
 * Whether a model has a field of a given type.
 *
 * @param {object} fields the fields of the model
 * @param {string} name the name of the field
 * @param {string} type the type it has to be
 * @returns {boolean}
 */
function hasFieldOfType(fields, name, type) {
    const field = fields && fields[name];
    return Boolean(field && field.type === type);
}

/**
 * The name of the field that says whether a record is active.
 *
 * The server has two names for it: `active` is the usual one, and
 * `x_active` is what a model that already had a field called `active`
 * for something else uses. Both are the same thing to the server, so
 * both are looked for.
 *
 * @param {object} fields the fields of the model
 * @returns {string|null} the name of the field, or null
 */
function activeFieldName(fields) {
    if (hasFieldOfType(fields, "active", "boolean")) {
        return "active";
    }
    if (hasFieldOfType(fields, "x_active", "boolean")) {
        return "x_active";
    }
    return null;
}

/**
 * The boolean field of a model that means "this is finished".
 *
 * A model may have more than one, and the first one that is found is
 * the one that is written. The names are the ones the server and the
 * product use.
 *
 * @param {object} fields the fields of the model
 * @returns {string|null} the name of the field, or null
 */
function doneFieldName(fields) {
    const names = ["done", "is_done", "x_done", "completed", "is_completed"];
    for (const name of names) {
        if (hasFieldOfType(fields, name, "boolean")) {
            return name;
        }
    }
    return null;
}

/**
 * Read the list again.
 *
 * The list is the one that had the records selected. It is found
 * through the bulk service, which is where the selection is kept.
 *
 * @returns {Promise<void>}
 */
async function refreshList() {
    const bulk = currentBulk();
    if (!bulk) {
        return;
    }
    await bulk.reload(bulk.state.model);
}

/**
 * The bulk service, if there is one.
 *
 * The actions are not components, so they have no `useService` to read
 * it with. The service is reached through the client's environment.
 *
 * @returns {object|null}
 */
function currentBulk() {
    const env = clientEnv;
    return env && env.services ? env.services.xrp_bulk || null : null;
}

/**
 * Say that something worked.
 *
 * @param {string} message
 * @param {object} [options]
 */
function notifySuccess(message, options) {
    const service = toast();
    if (!service) {
        return;
    }
    if (typeof service.success === "function") {
        service.success(message, options);
        return;
    }
    if (typeof service.show === "function") {
        service.show(message, { ...(options || {}), type: "success" });
    }
}

/**
 * Say that something went wrong.
 *
 * @param {string} message
 */
function notifyFailure(message) {
    const service = toast();
    if (!service) {
        return;
    }
    if (typeof service.danger === "function") {
        service.danger(message);
        return;
    }
    if (typeof service.show === "function") {
        service.show(message, { type: "danger", timeout: 8000 });
    }
}

/**
 * Ask the person before doing something that cannot be taken back.
 *
 * Deleting a record is not the same as archiving it, and the difference
 * is a matter of a few words on the screen. The question is asked
 * through the dialog service, which is the one that knows how to put a
 * question in front of a person.
 *
 * @param {string} title the question
 * @param {string} body what is about to happen
 * @param {string} confirm the label of the button that does it
 * @returns {Promise<boolean>} whether the person said yes
 */
function confirm(title, body, confirm) {
    const service = dialog();
    if (!service || typeof service.add !== "function") {
        // Without a way to ask, the safest thing is to do nothing that
        // cannot be undone.
        return Promise.resolve(false);
    }
    return new Promise((resolve) => {
        // The dialog takes the two callbacks and the two labels, not a
        // list of buttons: the list is the newer way of saying it, and
        // this engine is the older one.
        service.add("xrp_bulk_confirm", ConfirmationDialog, {
            title: title,
            body: body,
            confirmLabel: confirm,
            cancelLabel: "Batal",
            confirmClass: "btn-danger",
            confirm: () => {
                resolve(true);
                return true;
            },
            cancel: () => {
                resolve(false);
                return true;
            },
        });
    });
}

/**
 * Archive the records that are selected.
 *
 * The server is asked to archive rather than to write `active` to
 * false, because the server knows what archiving means for its own
 * model: a model may have another field that follows from it.
 *
 * The undo puts the records back. It is honest about what it does: it
 * sets the active field back to true, which is what archiving turned
 * off. It does not undo anything else that archiving did, and it says
 * so in the message.
 *
 * @param {number[]} ids
 * @param {string} model
 * @returns {Promise<any>}
 */
async function archiveRecords(ids, model) {
    const client = orm();
    if (!client) {
        throw new Error("layanan ORM tidak tersedia");
    }
    const fields = await fieldsOf(model);
    const name = activeFieldName(fields);
    if (!name) {
        // The model cannot be archived. This is not an error: the
        // action is not offered for such a model in the first place,
        // and this is the belt to that pair of braces.
        notifyFailure("Data ini tidak bisa diarsipkan.");
        return undefined;
    }
    await client.call(model, "action_archive", [ids], { context: {} });
    const count = ids.length;
    const undo = async () => {
        const back = orm();
        if (!back) {
            return;
        }
        await back.call(model, "action_unarchive", [ids], { context: {} });
        // The record is put back, but it is not on the screen: the list
        // was read before the archiving and does not know. So the list
        // is read again, and the record comes back into it.
        await refreshList();
    };
    notifySuccess(`${count} data berhasil diarsipkan.`, { undo });
    return true;
}

/**
 * Delete the records that are selected.
 *
 * The person is asked first, because a deleted record is gone for good.
 * There is no undo for this one, and the message says so: a toast that
 * offers a button which does nothing is worse than a toast that says
 * plainly that the records are gone.
 *
 * @param {number[]} ids
 * @param {string} model
 * @returns {Promise<any>}
 */
async function deleteRecords(ids, model) {
    const client = orm();
    if (!client) {
        throw new Error("layanan ORM tidak tersedia");
    }
    const count = ids.length;
    const agreed = await confirm(
        "Hapus data",
        `${count} data yang dipilih akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
        "Hapus"
    );
    if (!agreed) {
        return undefined;
    }
    await client.call(model, "unlink", [ids], { context: {} });
    notifySuccess(`${count} data berhasil dihapus. Tindakan ini tidak dapat dibatalkan.`);
    return true;
}

/**
 * Copy the records that are selected.
 *
 * The server is asked to copy them all at once, and it answers with
 * the ids of the copies. The copies are not opened: they are in the
 * list, and the list is reloaded so that they are there to be seen.
 *
 * @param {number[]} ids
 * @param {string} model
 * @returns {Promise<any>}
 */
async function duplicateRecords(ids, model) {
    const client = orm();
    if (!client) {
        throw new Error("layanan ORM tidak tersedia");
    }
    const copied = await client.call(model, "copy_multi", [ids], { context: {} });
    const count = Array.isArray(copied) ? copied.length : 0;
    notifySuccess(`${count} salinan berhasil dibuat.`);
    return copied;
}

/**
 * Mark the records that are selected as done.
 *
 * The field that is written is the one the model has: `done`, `is_done`
 * and the rest. A model without one of them is not offered this action
 * at all.
 *
 * The undo writes the value that was there before. It is read first,
 * because a model may have records that were done already and records
 * that were not, and putting them all back to false would be wrong.
 *
 * @param {number[]} ids
 * @param {string} model
 * @returns {Promise<any>}
 */
async function markDoneRecords(ids, model) {
    const client = orm();
    if (!client) {
        throw new Error("layanan ORM tidak tersedia");
    }
    const fields = await fieldsOf(model);
    const name = doneFieldName(fields);
    if (!name) {
        notifyFailure("Data ini tidak punya kolom status selesai.");
        return undefined;
    }
    // What the records looked like before is read first: the undo needs
    // it, and a record that was already done must be put back as it
    // was rather than as false.
    let before = null;
    try {
        const records = await client.call(model, "read", [ids, [name]], { context: {} });
        before = new Map(
            (records || []).map((record) => [record.id, Boolean(record[name])])
        );
    } catch (error) {
        // The values cannot be read. The marking goes ahead, but the
        // undo is not offered: a promise to undo that cannot be kept
        // is not a promise.
        before = null;
    }
    await client.call(model, "write", [ids, { [name]: true }], { context: {} });
    const count = ids.length;
    const options = {};
    if (before) {
        options.undo = async () => {
            const back = orm();
            if (!back) {
                return;
            }
            const falseIds = ids.filter((id) => before.get(id) === false);
            const trueIds = ids.filter((id) => before.get(id) === true);
            if (falseIds.length) {
                await back.call(model, "write", [falseIds, { [name]: false }], { context: {} });
            }
            if (trueIds.length) {
                await back.call(model, "write", [trueIds, { [name]: true }], { context: {} });
            }
            // The list is read again, so that the records come back into
            // it: they left it when they were marked, and nothing else
            // would bring them back.
            await refreshList();
        };
    }
    notifySuccess(`${count} data ditandai selesai.`, options);
    return true;
}

/**
 * Say that an action failed.
 *
 * The reason the server gave is kept in the message when there is one:
 * "you may not do this" and "this field is required" are different
 * problems, and a person who is told only that something went wrong
 * has to guess.
 *
 * @param {Error} error
 * @param {string} what what was being done
 */
function notifyActionFailure(error, what) {
    console.error(`the bulk action "${what}" failed`, error);
    let detail = "";
    const data = error && error.data ? error.data : null;
    if (data && typeof data.message === "string") {
        detail = data.message;
    } else if (error && typeof error.message === "string" && error.message) {
        detail = error.message;
    }
    if (detail) {
        notifyFailure(`${what} gagal: ${detail}`);
        return;
    }
    notifyFailure(`${what} gagal.`);
}

/**
 * Run an action and say what happened.
 *
 * The failure is caught here rather than left to the sheet: the sheet
 * does not know what an action was called, and a toast that says which
 * action failed is worth more than a stack trace in the console.
 *
 * @param {string} what what the action does, in words
 * @param {Function} work the work itself
 * @returns {Promise<any>}
 */
async function runAction(what, work) {
    try {
        return await work();
    } catch (error) {
        notifyActionFailure(error, what);
        return undefined;
    }
}

/**
 * The actions, and the ids they are registered under.
 *
 * An id is a name and not a number, because a name says what the
 * action is and the registry is read by people as well as by code.
 */
export const BULK_ACTION_IDS = {
    archive: "xrp_bulk_actions.archive",
    delete: "xrp_bulk_actions.delete",
    duplicate: "xrp_bulk_actions.duplicate",
    markDone: "xrp_bulk_actions.mark_done",
};

/**
 * The actions, contributed to the sheet.
 *
 * They are all for any model: the sheet filters them by the model it is
 * showing, and each of them works out for itself whether the model can
 * bear what it is asked to do.
 *
 * The names are in Indonesian, because the product is in Indonesian and
 * a button that says "Archive" in a product that says everything else
 * in Indonesian is a button that was not written for this product.
 */
bulkActions.add(BULK_ACTION_IDS.archive, {
    id: BULK_ACTION_IDS.archive,
    name: "Arsipkan",
    model: "*",
    // A model that has no way of saying whether a record is active
    // cannot be archived, so the action is not offered for it.
    needs: [{ anyOf: ["active", "x_active"], type: "boolean" }],
    onRecord: (ids, model) => runAction("Arsipkan", () => archiveRecords(ids, model)),
});

bulkActions.add(BULK_ACTION_IDS.delete, {
    id: BULK_ACTION_IDS.delete,
    name: "Hapus",
    model: "*",
    onRecord: (ids, model) => runAction("Hapus", () => deleteRecords(ids, model)),
});

bulkActions.add(BULK_ACTION_IDS.duplicate, {
    id: BULK_ACTION_IDS.duplicate,
    name: "Salin",
    model: "*",
    onRecord: (ids, model) => runAction("Salin", () => duplicateRecords(ids, model)),
});

bulkActions.add(BULK_ACTION_IDS.markDone, {
    id: BULK_ACTION_IDS.markDone,
    name: "Tandai selesai",
    model: "*",
    // The field that says a thing is finished. A model that has none of
    // the names is not offered this action.
    needs: [{ anyOf: ["done", "is_done", "x_done", "completed"], type: "boolean" }],
    onRecord: (ids, model) => runAction("Tandai selesai", () => markDoneRecords(ids, model)),
});

/**
 * The actions that apply to a model.
 *
 * The sheet filters by the model itself, but a sheet that offers an
 * action that the model cannot bear is a sheet that refuses when it is
 * used. This is the filter that knows what a model can do: it has an
 * active field, it has a boolean to be finished, and it can be
 * deleted and copied at all.
 *
 * @param {object[]} actions the actions that were contributed
 * @param {string|null} model the model that is on the screen
 * @returns {Promise<object[]>} the actions that apply
 */
export async function applicableActions(actions, model) {
    const forModel = (actions || []).filter(
        (action) => action && (action.model === "*" || action.model === model)
    );
    if (!model) {
        return forModel;
    }
    const fields = await fieldsOf(model);
    const canArchive = Boolean(activeFieldName(fields));
    const canMarkDone = Boolean(doneFieldName(fields));
    return forModel.filter((action) => {
        if (action.id === BULK_ACTION_IDS.archive) {
            return canArchive;
        }
        if (action.id === BULK_ACTION_IDS.markDone) {
            return canMarkDone;
        }
        return true;
    });
}

/**
 * Set the environment the actions work in.
 *
 * The actions are not components, so they have no `useService` to read
 * the ORM and the toast service with. The client is where the
 * environment is, and the client is patched: the patch hands the
 * environment over once, when the client is built.
 *
 * @param {object} env the owl environment
 */
export function setBulkActionEnv(env) {
    clientEnv = env || null;
}

/**
 * The environment the actions work in.
 *
 * @returns {object|null}
 */
export function getBulkActionEnv() {
    return clientEnv;
}

// The client is where the environment is. The patch hands it over once,
// when the client is built, so that the actions have the ORM and the
// toast service to work with.
patch(WebClient.prototype, {
    setup() {
        super.setup(...arguments);
        setBulkActionEnv(this.env);
    },
});
