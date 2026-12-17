/** @xrp-module **/

import { registry } from "@web/core/registry";
import { reactive, toRaw } from "@xrp/owl";

/**
 * The store.
 *
 * The client has one copy of the truth: the record the server sent and the
 * record the person is editing. This service is that copy. It holds the
 * fields the client knows about for every record it has seen, and it tells
 * whoever is looking when one of them changes.
 *
 * Two things make it more than a cache.
 *
 * The first is that a write is optimistic. When a person edits a field, the
 * value goes into the store straight away and the screen shows it at once.
 * The server is told afterwards. If the server refuses, the value is taken
 * back out and the screen returns to what the server actually holds. This
 * is what `pending` is for: the writes that are out but not yet answered,
 * so the interface can say "this is not settled" without guessing.
 *
 * The second is that the store is shared. Two views of the same record are
 * two views of one value, not two copies of it, so a change in one is a
 * change in the other. That is what the subscriptions are for.
 *
 * Nothing here decides when to save. The store only knows what the client
 * believes, and it is careful to believe nothing it has not been told.
 *
 * The records are held in a map, keyed by model and then by id:
 *
 *     store.records["res.partner"][7].values.name
 *
 * A record is replaced rather than changed in place. One assignment is one
 * change, and there is no way to half-update a record.
 */

/**
 * @typedef {Object} StoreRecord
 * @property {Object} values the fields the client knows about
 * @property {number} version how many times this record has been written to
 */

/**
 * @typedef {Object} PendingWrite
 * @property {string} model
 * @property {number|string} id
 * @property {Object} values the fields this write changed
 * @property {Object} previous the fields as they were before this write
 * @property {number} seq the order of this write among the ones made
 * @property {string} status "pending", "confirmed" or "failed"
 */

/**
 * Copy a field value.
 *
 * The value is taken out of any reactive wrapper first, so that what goes
 * into the store is the plain thing and not a proxy that would keep the
 * reader of it alive.
 *
 * An array and a date are copied, because those are the values that get
 * changed in place by the code that receives them. Anything else is left
 * as it is: there is no safe way to copy an arbitrary object, and nothing
 * here depends on it.
 *
 * @param {any} value
 * @returns {any}
 */
function copyValue(value) {
    const raw = toRaw(value);
    if (Array.isArray(raw)) {
        return raw.slice();
    }
    if (raw instanceof Date) {
        return new Date(raw.getTime());
    }
    return raw;
}

/**
 * Copy a set of field values.
 *
 * @param {Object} values
 * @returns {Object}
 */
function copyValues(values) {
    const copy = {};
    for (const key of Object.keys(values || {})) {
        copy[key] = copyValue(values[key]);
    }
    return copy;
}

/**
 * The store service.
 */
class StoreService {
    constructor() {
        /**
         * The records, by model and then by id.
         *
         * The map is reactive so that a component reading a record
         * re-renders when that record changes. The records themselves are
         * plain objects inside it.
         */
        this.records = reactive({});

        /**
         * The writes that have been sent and not yet answered, by model
         * and then by id.
         *
         * A record can have more than one write out at a time, so each
         * entry is a list, newest last. This is the screen's business:
         * it is what the pending marker is drawn from.
         */
        this.pending = reactive({});

        /**
         * The values the server has confirmed, by model, then by id, then
         * by field.
         *
         * This is what a failed write is undone to. It is kept apart from
         * the record itself because it answers a different question: the
         * record says what the screen shows, this says what the server
         * last agreed to.
         *
         * Each field remembers the order of the write that confirmed it,
         * so that an answer which is older than a write cannot undo it.
         *
         * This one is a plain map rather than a reactive one: it is
         * bookkeeping, not something a template reads.
         */
        this.confirmed = new Map();

        /**
         * The subscriptions, by model and then by id.
         *
         * They are held outside the reactive maps on purpose: a
         * subscription is a function, and these maps are read from
         * templates, where a function has no place.
         */
        this.subscriptions = new Map();

        /**
         * The order of everything the client has sent to the server. It
         * is what tells one request from another.
         */
        this.seq = 0;

        /**
         * The environment, once the service is started.
         */
        this.env = null;
    }

    /**
     * Build the service.
     *
     * The store needs nothing to work: it is only a place to keep records
     * and to tell people when they change.
     *
     * @param {Object} env
     * @param {Object} [deps]
     * @returns {StoreService} the service itself
     */
    start(env, deps) {
        this.env = env;
        return this;
    }

    // -----------------------------------------------------------------------
    // Records
    // -----------------------------------------------------------------------

    /**
     * The records of one model, made if they are not there yet.
     *
     * The map that is returned is read back out of the reactive one, so
     * that it is the reactive map that the records are put into. Changing
     * the raw object behind a reactive proxy would tell nobody: the
     * watchers are only told about a change that goes through the proxy.
     *
     * @param {string} model
     * @returns {Object}
     */
    modelRecords(model) {
        if (!this.records[model]) {
            this.records[model] = {};
        }
        return this.records[model];
    }

    /**
     * The record as it is now.
     *
     * A record that has never been seen is made on the spot, because a
     * caller asking for a record has already said that the record exists.
     * Making it here rather than refusing keeps a view that opens before
     * its data arrives from breaking.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {StoreRecord}
     */
    get(model, id) {
        const records = this.modelRecords(model);
        let record = records[id];
        if (!record) {
            record = { values: {}, version: 0 };
            records[id] = record;
        }
        return record;
    }

    /**
     * The record as it is now, if it is there at all.
     *
     * This is the look that does not make anything: a caller that only
     * wants to know whether a record is known must not leave one behind
     * by asking.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {StoreRecord|undefined}
     */
    peek(model, id) {
        const records = this.records[model];
        return records ? records[id] : undefined;
    }

    /**
     * Whether the store knows this record.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {boolean}
     */
    has(model, id) {
        const records = this.records[model];
        return Boolean(records) && id in records;
    }

    /**
     * The fields the client knows about for this record.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {Object}
     */
    getValues(model, id) {
        return this.get(model, id).values;
    }

    /**
     * One field's value.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {string} field
     * @returns {any}
     */
    getValue(model, id, field) {
        return this.get(model, id).values[field];
    }

    /**
     * Replace the fields of a record.
     *
     * The values given are the whole truth about this record: whatever is
     * not in them is not known. This is what a read gives, so this is what
     * `set` does.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {Object} values
     * @returns {StoreRecord}
     */
    set(model, id, values) {
        const records = this.modelRecords(model);
        const previous = records[id];
        records[id] = {
            values: copyValues(values),
            version: previous ? previous.version + 1 : 1,
        };
        this.notify(model, id);
        return this.get(model, id);
    }

    /**
     * Merge new values into a record, keeping the fields that are not
     * mentioned.
     *
     * This is what a write does: it changes some fields and leaves the
     * rest alone.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {Object} values
     * @returns {StoreRecord}
     */
    patch(model, id, values) {
        const records = this.modelRecords(model);
        const previous = records[id];
        const merged = Object.assign({}, previous ? previous.values : {}, copyValues(values));
        records[id] = {
            values: merged,
            version: previous ? previous.version + 1 : 1,
        };
        this.notify(model, id);
        return this.get(model, id);
    }

    /**
     * Take a record out of the store.
     *
     * The record is not on the server any more, so there is nothing left
     * to remember about it. The subscribers are told anyway, and they are
     * given nothing: the record is gone, and a listener that still wants
     * it has to say so.
     *
     * @param {string} model
     * @param {number|string} id
     */
    invalidate(model, id) {
        if (this.records[model] && id in this.records[model]) {
            delete this.records[model][id];
        }
        this.notify(model, id);
    }

    // -----------------------------------------------------------------------
    // Subscriptions
    // -----------------------------------------------------------------------

    /**
     * The callbacks listening to one record.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {Set<Function>|undefined}
     */
    callbacksFor(model, id) {
        const byId = this.subscriptions.get(model);
        return byId ? byId.get(id) : undefined;
    }

    /**
     * Listen to a record.
     *
     * The callback is called whenever that record changes. It is given
     * the record itself, or nothing if the record is no longer in the
     * store, so that a listener does not have to go and look it up.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {(record: StoreRecord|undefined) => void} callback
     * @returns {() => void} a function that stops listening
     */
    subscribe(model, id, callback) {
        let byId = this.subscriptions.get(model);
        if (!byId) {
            byId = new Map();
            this.subscriptions.set(model, byId);
        }
        let callbacks = byId.get(id);
        if (!callbacks) {
            callbacks = new Set();
            byId.set(id, callbacks);
        }
        callbacks.add(callback);
        return () => {
            callbacks.delete(callback);
            if (!callbacks.size) {
                byId.delete(id);
            }
            if (!byId.size) {
                this.subscriptions.delete(model);
            }
        };
    }

    /**
     * Tell everybody listening to a record that it has changed.
     *
     * A listener that throws must not stop the others: one broken view is
     * one broken view, and the rest of the screen still has to be told.
     *
     * @param {string} model
     * @param {number|string} id
     */
    notify(model, id) {
        const callbacks = this.callbacksFor(model, id);
        if (!callbacks || !callbacks.size) {
            return;
        }
        // The record is read once, before the loop, so that a listener
        // which changes the record does not give the others a different
        // record to look at.
        const record = this.peek(model, id);
        for (const callback of [...callbacks]) {
            try {
                callback(record);
            } catch (error) {
                console.error("the XRP store listener failed", error);
            }
        }
    }

    // -----------------------------------------------------------------------
    // Confirmed values
    // -----------------------------------------------------------------------

    /**
     * The confirmed fields of one record.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {Object}
     */
    confirmedFields(model, id) {
        const byId = this.confirmed.get(model);
        const fields = byId ? byId.get(id) : undefined;
        const values = {};
        if (fields) {
            for (const key of Object.keys(fields)) {
                values[key] = fields[key].value;
            }
        }
        return values;
    }

    /**
     * Remember that the server agreed to these values.
     *
     * A value that is older than what is already remembered is not kept:
     * the newer one is the one the server has, and a slow answer must not
     * undo a write that has already been accepted.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {Object} values
     * @param {number} seq the order of the thing that confirmed them
     */
    setConfirmed(model, id, values, seq) {
        if (!this.confirmed.has(model)) {
            this.confirmed.set(model, new Map());
        }
        const byId = this.confirmed.get(model);
        if (!byId.has(id)) {
            byId.set(id, {});
        }
        const fields = byId.get(id);
        for (const key of Object.keys(values || {})) {
            const known = fields[key];
            if (known && known.seq > seq) {
                continue;
            }
            fields[key] = { value: copyValue(values[key]), seq };
        }
    }

    /**
     * Merge the values the server sent into a record.
     *
     * A field that a write still has out is left alone. The write is
     * newer than the answer, and the person is looking at the value they
     * just typed; letting a slower read undo it would take the screen
     * backwards.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {Object} values
     * @param {number} [seq] the order of the answer
     * @returns {StoreRecord}
     */
    mergeServer(model, id, values, seq = this.seq) {
        const writes = this.getPending(model, id);
        const fresh = {};
        for (const key of Object.keys(values || {})) {
            if (writes.some((write) => key in write.values)) {
                continue;
            }
            const known = this.confirmedValue(model, id, key);
            if (known && known.seq > seq) {
                // Something newer has already been confirmed for this
                // field: this answer is older than that.
                continue;
            }
            fresh[key] = values[key];
        }
        if (!Object.keys(fresh).length) {
            return this.get(model, id);
        }
        this.setConfirmed(model, id, fresh, seq);
        return this.patch(model, id, fresh);
    }

    /**
     * What the server last confirmed for one field.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {string} field
     * @returns {{ value: any, seq: number }|undefined}
     */
    confirmedValue(model, id, field) {
        const byId = this.confirmed.get(model);
        const fields = byId ? byId.get(id) : undefined;
        return fields ? fields[field] : undefined;
    }

    // -----------------------------------------------------------------------
    // Pending writes
    // -----------------------------------------------------------------------

    /**
     * The writes that are out for this record and not yet answered.
     *
     * The list is read through the reactive map rather than around it,
     * so that a view watching it is told when a write is settled. The
     * writes themselves are handed out plain: they are read field by
     * field and compared by their order, and a proxy would only get in
     * the way.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {PendingWrite[]}
     */
    getPending(model, id) {
        const byModel = this.pending[model];
        if (!byModel) {
            return [];
        }
        const list = byModel[id];
        return list ? list.map((write) => toRaw(write)) : [];
    }

    /**
     * Whether this record has anything unsettled.
     *
     * This is what the pending marker is drawn from: a record with a
     * write out is marked, a record without one is not.
     *
     * @param {string} model
     * @param {number|string} id
     * @returns {boolean}
     */
    isPending(model, id) {
        return this.getPending(model, id).length > 0;
    }

    /**
     * Whether one field of this record is waiting to be confirmed.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {string} field
     * @returns {boolean}
     */
    isFieldPending(model, id, field) {
        return this.getPending(model, id).some((write) => field in write.values);
    }

    /**
     * Whether anything at all is unsettled.
     *
     * @returns {boolean}
     */
    hasPending() {
        return Object.keys(this.pending).some((model) => Object.keys(this.pending[model]).length > 0);
    }

    /**
     * The order of the next thing the client sends.
     *
     * Everything the client asks the server for is given a number, in the
     * order it was asked. It is what tells one answer from another: an
     * answer that comes back late must not undo something that was asked
     * for later.
     *
     * @returns {number}
     */
    nextSeq() {
        return ++this.seq;
    }

    /**
     * Note that a write is on its way to the server.
     *
     * The value goes into the record straight away: that is what makes the
     * write optimistic. The fields that were there before are kept, so
     * that a caller can see what the write is standing on.
     *
     * The write is registered before the record is changed, so that a
     * listener told about the change also sees that the change is not
     * settled yet.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {Object} values
     * @returns {PendingWrite}
     */
    beginWrite(model, id, values) {
        const previous = copyValues(this.getValues(model, id));
        const write = {
            model,
            id,
            values: copyValues(values),
            previous,
            seq: this.nextSeq(),
            status: "pending",
        };
        if (!this.pending[model]) {
            this.pending[model] = {};
        }
        const byModel = this.pending[model];
        const list = byModel[id] ? [...byModel[id]] : [];
        list.push(write);
        byModel[id] = list;
        this.patch(model, id, values);
        return write;
    }

    /**
     * The server accepted the write: it is settled.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {PendingWrite} write
     */
    confirmWrite(model, id, write) {
        this.setWriteStatus(write, "confirmed");
        this.setConfirmed(model, id, write.values, write.seq);
        this.removePending(model, id, write);
    }

    /**
     * The server refused the write: put the record back.
     *
     * The record goes back to what the server last confirmed, field by
     * field. A field that a later write still has out is left alone: that
     * write owns it now, and it will answer for it itself.
     *
     * A record that has gone in the meantime is left alone: there is
     * nothing to put the values back into.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {PendingWrite} write
     */
    failWrite(model, id, write) {
        this.setWriteStatus(write, "failed");
        this.removePending(model, id, write);
        if (!this.has(model, id)) {
            return;
        }
        const later = this.getPending(model, id).filter((other) => other.seq > write.seq);
        const values = copyValues(this.getValues(model, id));
        for (const field of Object.keys(write.values)) {
            if (later.some((other) => field in other.values)) {
                continue;
            }
            const known = this.confirmedValue(model, id, field);
            if (known) {
                values[field] = known.value;
            } else {
                // The server never had a value for this field, so the
                // field goes away rather than turning into something
                // that was never there.
                delete values[field];
            }
        }
        this.set(model, id, values);
    }

    /**
     * Say how a write ended.
     *
     * The status is set on the write that is in the reactive list, not on
     * the copy that was handed out: the copy is what the caller holds,
     * and changing it would not be seen by anything watching the list.
     *
     * @param {PendingWrite} write
     * @param {string} status
     */
    setWriteStatus(write, status) {
        write.status = status;
        if (!this.pending[write.model]) {
            return;
        }
        const list = this.pending[write.model][write.id];
        if (!list) {
            return;
        }
        for (const other of list) {
            if (other.seq === write.seq) {
                other.status = status;
            }
        }
    }

    /**
     * Take a write off the pending list.
     *
     * The write is found by its order rather than by its identity: the
     * list holds copies of the write, and a copy is not the same object.
     *
     * @param {string} model
     * @param {number|string} id
     * @param {PendingWrite} write
     */
    removePending(model, id, write) {
        if (!this.pending[model]) {
            return;
        }
        const byModel = this.pending[model];
        const list = byModel[id];
        if (!list) {
            return;
        }
        const kept = list.filter((other) => other.seq !== write.seq);
        if (kept.length) {
            byModel[id] = kept;
        } else {
            delete byModel[id];
        }
    }

    /**
     * Forget every write that is out for this record.
     *
     * This is for a record that has gone: there is nothing left to
     * settle, and a record that is gone must not stay marked as pending.
     *
     * @param {string} model
     * @param {number|string} id
     */
    clearPending(model, id) {
        if (this.pending[model] && this.pending[model][id]) {
            delete this.pending[model][id];
        }
    }
}

export const storeService = new StoreService();

/**
 * The launcher the client calls to build the service.
 *
 * The service is a singleton: the store it holds is the one the screen is
 * drawn from, so there is one of them and it is shared.
 */
storeService.start = (env) => {
    storeService.env = env;
    return storeService;
};

registry.category("services").add("xrp_store", storeService);
