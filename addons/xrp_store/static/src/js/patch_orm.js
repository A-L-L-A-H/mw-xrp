/** @xrp-module **/

import { ORM } from "@web/core/orm_service";
import { patch } from "@web/core/utils/patch";
import { storeService } from "./store_service";

/**
 * The ORM, made reactive.
 *
 * Everything the client knows about a record comes from the ORM, so the
 * ORM is the one place where the store has to be kept in step with the
 * server. This patch does that.
 *
 * A write is optimistic: the values go into the store before the request
 * is sent, so the screen shows what the person typed without waiting for
 * the round trip. If the server refuses, the values that were there
 * before are put back. A screen that shows a value the server never
 * accepted is worse than a slow screen, so the rollback is not optional.
 *
 * A read merges what the server sent into the store. A merge, and not a
 * replacement: a read that does not mention a field says nothing about
 * that field, and a field that a write still has out is not ours to
 * overwrite — the person is looking at the value they just typed.
 *
 * A create records the id once the server has given it. There is no
 * optimistic part to a creation, because the id is what a record is and
 * the client cannot know it before the server says so.
 *
 * An unlink takes the record away. That one is done straight away as
 * well: the record is gone the moment the person deletes it, and if the
 * server refuses, it is put back.
 *
 * The patch is on the prototype rather than on the service, because the
 * service hands out an instance and the instance is what every caller
 * actually uses.
 */

/**
 * The methods that carry a write.
 *
 * `write` is the plain one. `web_save` is what the form view uses, and it
 * also creates: it is given an empty list of ids when the record is new.
 */
const WRITE_METHODS = ["write", "web_save"];

/**
 * The methods that carry a read.
 *
 * They all answer with a list of records, each of which carries its own
 * id, so they are all handled the same way.
 */
const READ_METHODS = ["read", "search_read", "web_read", "web_search_read"];

/**
 * The ids of a call's first argument.
 *
 * The argument is a list of ids for every method this patch knows about,
 * but it is worth being sure: an argument that is not a list must not
 * take the client down.
 *
 * @param {any} value
 * @returns {any[]}
 */
function idsOf(value) {
    return Array.isArray(value) ? value : [];
}

/**
 * The values of a call's second argument.
 *
 * @param {any} value
 * @returns {Object}
 */
function valuesOf(value) {
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/**
 * The records a read answered with.
 *
 * @param {any} result
 * @returns {Object[]}
 */
function recordsOf(result) {
    if (!Array.isArray(result)) {
        return [];
    }
    return result.filter((record) => record && typeof record === "object" && record.id !== undefined);
}

/**
 * The id of what the server answered.
 *
 * `create` answers with a list of ids, and `web_save` answers with a list
 * of records. Both mean the same thing here: which record it became.
 *
 * @param {any} result
 * @param {number} index
 * @returns {any}
 */
function idOf(result, index) {
    if (!Array.isArray(result)) {
        return undefined;
    }
    const answer = result[index];
    if (answer && typeof answer === "object") {
        return answer.id;
    }
    return answer;
}

/**
 * Follow a write to one record.
 *
 * The values go into the store straight away, before the request is even
 * sent, and the record that was there before is kept so that the write
 * can be taken back.
 *
 * @param {string} model
 * @param {number|string} id
 * @param {Object} data
 * @returns {Object} the write
 */
function beginWrite(model, id, data) {
    return storeService.beginWrite(model, id, data);
}

/**
 * Watch a write until the server has answered it.
 *
 * @param {string} model
 * @param {Object[]} writes
 * @param {Function} [onSuccess]
 * @returns {{ succeed: Function, fail: Function }}
 */
function watchWrites(model, writes, onSuccess) {
    return {
        succeed(result) {
            for (const write of writes) {
                storeService.confirmWrite(model, write.id, write);
            }
            if (onSuccess) {
                onSuccess(result);
            }
        },
        fail() {
            for (const write of writes) {
                storeService.failWrite(model, write.id, write);
            }
        },
    };
}

/**
 * Follow a write.
 *
 * @param {string} model
 * @param {any[]} args
 * @returns {{ succeed: Function, fail: Function }}
 */
function trackWrite(model, args) {
    const [ids, data] = args;
    const values = valuesOf(data);
    const writes = [];
    for (const id of idsOf(ids)) {
        writes.push(beginWrite(model, id, values));
    }
    return watchWrites(model, writes);
}

/**
 * Follow a `web_save`.
 *
 * This is the form's own save, and it is a write for a record that
 * already exists and a creation for one that does not. An empty list of
 * ids means a new record, and a new record has no id yet: nothing goes
 * into the store until the server has given one.
 *
 * @param {string} model
 * @param {any[]} args
 * @returns {{ succeed: Function, fail: Function }}
 */
function trackWebSave(model, args) {
    const [ids, data] = args;
    const idList = idsOf(ids);
    if (!idList.length) {
        return trackCreation(model, [[valuesOf(data)]]);
    }
    const values = valuesOf(data);
    const writes = [];
    for (const id of idList) {
        writes.push(beginWrite(model, id, values));
    }
    // The server sends back the record as it now is, which is worth more
    // than what was sent: it carries the fields the server computed.
    return watchWrites(model, writes, (result) => {
        for (const record of recordsOf(result)) {
            storeService.mergeServer(model, record.id, record, writes[0].seq);
        }
    });
}

/**
 * Follow a creation.
 *
 * @param {string} model
 * @param {any[]} args
 * @returns {{ succeed: Function, fail: Function }}
 */
function trackCreation(model, args) {
    const sent = Array.isArray(args[0]) ? args[0] : [];
    return {
        succeed(result) {
            sent.forEach((record, index) => {
                const id = idOf(result, index);
                if (id === undefined || id === null) {
                    return;
                }
                // What was sent is known; the id is what the server
                // added. Together they are the record as the client
                // knows it.
                storeService.set(model, id, Object.assign({}, valuesOf(record), { id }));
            });
        },
        fail() {
            // Nothing was put in the store, so there is nothing to take
            // back.
        },
    };
}

/**
 * Follow a read.
 *
 * @param {string} model
 * @param {number} seq the order of the read
 * @returns {{ succeed: Function, fail: Function }}
 */
function trackRead(model, seq) {
    return {
        succeed(result) {
            for (const record of recordsOf(result)) {
                storeService.mergeServer(model, record.id, record, seq);
            }
        },
        fail() {
            // A read that fails has nothing to say about the records.
        },
    };
}

/**
 * Follow an unlink.
 *
 * The record is taken out of the store straight away, and put back if the
 * server refuses to delete it.
 *
 * @param {string} model
 * @param {any[]} args
 * @returns {{ succeed: Function, fail: Function }}
 */
function trackUnlink(model, args) {
    const snapshots = [];
    for (const id of idsOf(args[0])) {
        const known = storeService.peek(model, id);
        snapshots.push({
            id,
            existed: Boolean(known),
            values: known ? Object.assign({}, known.values) : {},
        });
    }
    for (const snapshot of snapshots) {
        storeService.invalidate(model, snapshot.id);
    }
    return {
        succeed() {
            // The record is already gone.
        },
        fail() {
            for (const snapshot of snapshots) {
                if (snapshot.existed) {
                    storeService.set(model, snapshot.id, snapshot.values);
                }
            }
        },
    };
}

/**
 * What to watch for a call.
 *
 * @param {string} model
 * @param {string} method
 * @param {any[]} args
 * @param {number} seq the order of the call
 * @returns {{ succeed: Function, fail: Function }|null}
 */
function trackerFor(model, method, args, seq) {
    if (WRITE_METHODS.includes(method)) {
        return method === "web_save" ? trackWebSave(model, args) : trackWrite(model, args);
    }
    if (method === "create") {
        return trackCreation(model, args);
    }
    if (method === "unlink") {
        return trackUnlink(model, args);
    }
    if (READ_METHODS.includes(method)) {
        return trackRead(model, seq);
    }
    // Any other method says nothing about the records it touched.
    return null;
}

patch(ORM.prototype, {
    /**
     * Call the server and keep the store in step with it.
     *
     * The store is changed before the request goes out, so that the
     * screen does not wait for the round trip to show what the person
     * typed.
     *
     * The promise that comes back from the server is the one that is
     * returned, untouched. It is the one that carries `abort`, which the
     * client uses to drop a request it no longer wants, and a promise
     * built on top of it would not have it.
     *
     * @param {string} model
     * @param {string} method
     * @param {any[]} [args]
     * @param {any} [kwargs]
     * @returns {Promise<any>}
     */
    call(model, method, args = [], kwargs = {}) {
        // The order of this call is taken now, before the answer can
        // come back, so that an answer which is older than a write does
        // not undo it.
        const seq = storeService.nextSeq();
        let tracker = null;
        try {
            tracker = trackerFor(model, method, args, seq);
        } catch (error) {
            console.error("the XRP store could not watch this call", error);
        }
        let promise;
        try {
            promise = super.call(model, method, args, kwargs);
        } catch (error) {
            // The call never left the client, so there is no answer to
            // come back: the store has to be put back by hand.
            if (tracker) {
                try {
                    tracker.fail();
                } catch (failure) {
                    console.error("the XRP store could not undo a failed write", failure);
                }
            }
            throw error;
        }
        if (tracker) {
            // The store is told about the answer in the background: the
            // caller gets the server's answer and nothing else.
            promise.then(
                (result) => {
                    try {
                        tracker.succeed(result);
                    } catch (error) {
                        console.error("the XRP store could not record the result", error);
                    }
                },
                () => {
                    try {
                        tracker.fail();
                    } catch (error) {
                        console.error("the XRP store could not undo a failed write", error);
                    }
                }
            );
        }
        return promise;
    },
});
