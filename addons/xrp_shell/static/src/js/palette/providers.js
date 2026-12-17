/** @xrp-module **/

import { registry } from "@web/core/registry";

export const commandSourceRegistry = registry.category("xrp_shell.command_sources");

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   hint?: string,
 *   group?: string,
 *   keywords?: string,
 *   icon?: string,
 *   run: Function,
 * }} Command
 */

/**
 * Add a source of commands.
 *
 * @param {string} key
 * @param {{name?: string, fetch: () => Promise<Command[]>}} source
 */
export function addCommandSource(key, source) {
    commandSourceRegistry.add(key, source);
}
