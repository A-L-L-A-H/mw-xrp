/** @xrp-module */

import { getXRPFunctions } from "../helpers/xrp_functions_helpers";

/** @typedef {import("@spreadsheet/helpers/xrp_functions_helpers").Token} Token */

/**
 * Parse a spreadsheet formula and detect the number of LIST functions that are
 * present in the given formula.
 *
 * @param {Token[]} tokens
 *
 * @returns {number}
 */
export function getNumberOfListFormulas(tokens) {
    return getXRPFunctions(tokens, ["XRP.LIST", "XRP.LIST.HEADER"]).length;
}

/**
 * Get the first List function description of the given formula.
 *
 * @param {Token[]} tokens
 *
 * @returns {import("../helpers/xrp_functions_helpers").XRPFunctionDescription|undefined}
 */
export function getFirstListFunction(tokens) {
    return getXRPFunctions(tokens, ["XRP.LIST", "XRP.LIST.HEADER"])[0];
}
