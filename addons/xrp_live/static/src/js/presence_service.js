/** @xrp-module **/

import { registry } from "@web/core/registry";

/**
 * The channel the presence travels over.
 *
 * The client's bus is a websocket to the server, and a channel is a
 * named room on it. Everybody who has the same record open is in the
 * same room, so a message to the room reaches the other people looking
 * at it and nobody else.
 */
export const CHANNEL = "xrp_live_presence";

/**
 * The service that knows who is looking at what.
 *
 * It keeps the count of viewers for each record the person has open,
 * and it announces the changes on the bus so that the strip on the form
 * can redraw.
 *
 * The bus is used rather than a shared reactive value because a value
 * that changes outside a component has nobody to redraw: the engine's
 * own effect is run on every render, so a listener registered through
 * it would be registered again and again.
 */
class PresenceService {
    constructor() {
        /** The record ids the person has open, and how many others do. */
        this.viewers = {};
        this.bus = null;
    }

    /**
     * The service is given the environment when the client starts it.
     *
     * The environment is kept as well as the bus and the rpc: the bus
     * service is read out of the environment's services, and a service
     * that is not in the environment cannot be found.
     */
    start(env) {
        this.env = env || null;
        this.bus = env ? env.bus : null;
        this.rpc = env && env.services ? env.services.rpc : null;
        return this;
    }

    /**
     * A call to the server.
     *
     * @param {string} route
     * @param {object} params
     * @returns {Promise<*>}
     */
    async call(route, params) {
        if (!this.rpc) {
            return null;
        }
        return this.rpc(route, params);
    }

    /**
     * The number of people looking at a record, the person included.
     *
     * @param {string} model
     * @param {number} id
     * @returns {number}
     */
    count(model, id) {
        const key = `${model},${id}`;
        return this.viewers[key] || 0;
    }

    /**
     * Ask the server how many people are looking at a record.
     *
     * @param {string} model
     * @param {number} id
     * @returns {Promise<number>}
     */
    async refresh(model, id) {
        try {
            const count = await this.call("/xrp_live/viewers", { model, record_id: id });
            if (count !== null && count !== undefined) {
                this.viewers[`${model},${id}`] = count;
                this.announce(model, id);
            }
        } catch (error) {
            console.error("the presence could not be read", error);
        }
        return this.count(model, id);
    }

    /**
     * Say that the person has a record open.
     *
     * @param {string} model
     * @param {number} id
     */
    async open(model, id) {
        const key = `${model},${id}`;
        this.viewers[key] = this.count(model, id) + 1;
        this.announce(model, id);
        const bus = this.busService();
        if (bus) {
            try {
                await bus.addChannel(CHANNEL);
            } catch (error) {
                // A channel that cannot be opened is not a reason to
                // break the form: the count is still right, it is only
                // the live updates that are lost.
                console.error("the presence channel could not be opened", error);
            }
        }
        // The server keeps the count, because the count has to survive
        // the page being closed and reopened.
        try {
            const count = await this.call("/xrp_live/announce", { model, record_id: id });
            this.viewers[key] = count;
            this.announce(model, id);
        } catch (error) {
            console.error("the presence could not be announced", error);
        }
    }

    /**
     * Say that the person has closed a record.
     *
     * @param {string} model
     * @param {number} id
     */
    close(model, id) {
        const key = `${model},${id}`;
        const count = this.count(model, id) - 1;
        if (count <= 0) {
            delete this.viewers[key];
        } else {
            this.viewers[key] = count;
        }
        this.announce(model, id);
        this.call("/xrp_live/release", { model, record_id: id }).catch((error) => {
            console.error("the presence could not be released", error);
        });
    }

    /**
     * Say that the count for a record has changed.
     *
     * @param {string} model
     * @param {number} id
     */
    announce(model, id) {
        if (!this.bus) {
            return;
        }
        this.bus.trigger("XRP_PRESENCE_CHANGED", { model, id, count: this.count(model, id) });
    }

    /**
     * The client's bus, which is the one that reaches the server.
     */
    busService() {
        if (!this.env) {
            return null;
        }
        return this.env.services.bus_service || this.env.services.bus || null;
    }
}

export const presenceService = new PresenceService();

/**
 * The launcher the client calls to build the service.
 */
presenceService.start = (env) => {
    presenceService.env = env;
    presenceService.bus = env ? env.bus : null;
    presenceService.rpc = env && env.services ? env.services.rpc : null;
    return presenceService;
};

registry.category("services").add("xrp_presence", presenceService);
