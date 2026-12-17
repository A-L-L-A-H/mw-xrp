/** @xrp-module **/

import { onWillUnmount } from "@xrp/owl";

/**
 * Listen to a bus event, once.
 *
 * The engine's own `useBus` is built on `useEffect`, and `useEffect` is
 * built on `onMounted`. The engine keeps the mounted callbacks on the
 * node and runs them again on every render — the list is never cleared.
 * So a component that re-renders registers its listener again each
 * time, and the listeners pile up: one bus event then calls the handler
 * once per render that ever happened, and each of those renders
 * registers another listener.
 *
 * That is not a small thing. A palette opened from the bus ends up
 * opening and closing itself several times over, and the count grows
 * with every render.
 *
 * This registers the listener once, in the setup, and takes it off when
 * the component goes away. The setup runs once, so the listener is
 * registered once.
 *
 * @param {object} component the component the callback belongs to
 * @param {object} bus the event bus
 * @param {string} eventName
 * @param {Function} callback
 */
export function useBusOnce(component, bus, eventName, callback) {
    const listener = (ev) => callback.call(component, ev);
    bus.addEventListener(eventName, listener);
    onWillUnmount(() => {
        bus.removeEventListener(eventName, listener);
    });
}
