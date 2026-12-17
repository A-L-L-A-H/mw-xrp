/** @xrp-module **/

/**
 * Score one candidate against a query.
 *
 * @param {string} text the text to match against
 * @param {string} query the query, lower cased
 * @param {string} [haystack] extra text to match against, lower cased
 * @returns {number} the score, or -1 when the query does not match
 */
export function scoreMatch(text, query, haystack = "") {
    if (!query) {
        return 0;
    }
    // The name is worth more than the keywords beside it.
    const name = score(text, query);
    if (name === -1) {
        if (!haystack) {
            return -1;
        }
        const extra = score(haystack, query);
        return extra === -1 ? -1 : extra * 0.4;
    }
    return name;
}

/**
 * Score the text itself.
 *
 * @param {string} text
 * @param {string} query
 * @returns {number}
 */
function score(text, query) {
    if (!text) {
        return -1;
    }
    const lower = text.toLowerCase();

    // The query as a whole.
    if (lower === query) {
        return 1000;
    }
    // The query as a prefix.
    if (lower.startsWith(query)) {
        return 500 - lower.length;
    }
    // The query as a substring.
    const at = lower.indexOf(query);
    if (at !== -1) {
        return 300 - at - lower.length * 0.1;
    }

    // Otherwise the characters have to appear in order.
    let score = 0;
    let textIndex = 0;
    let previousIndex = -1;
    for (const char of query) {
        const found = lower.indexOf(char, textIndex);
        if (found === -1) {
            return -1;
        }
        // A character right after another match is worth more than one
        // that starts a new run.
        score += previousIndex === found - 1 ? 12 : 6;
        // A character at the start of a word is worth the most.
        if (found === 0) {
            score += 20;
        } else {
            const before = lower[found - 1];
            if (before === " " || before === "-" || before === "_" || before === "/") {
                score += 16;
            }
        }
        // The earlier the match, the better.
        score -= found * 0.5;
        previousIndex = found;
        textIndex = found + 1;
    }
    // The shorter the text, the better: a tight match beats a loose one.
    return score - lower.length * 0.2;
}

/**
 * Sort a list of commands by how well they match a query.
 *
 * A command that does not match is dropped, and the rest keep their
 * order among themselves — the source's order is the author's order, and
 * it is usually the better one.
 *
 * @param {Command[]} commands
 * @param {string} query
 * @returns {Command[]}
 */
export function rankCommands(commands, query) {
    const needle = query.trim().toLowerCase();
    if (!needle) {
        return commands;
    }
    const scored = [];
    for (const command of commands) {
        const score = scoreMatch(command.name || "", needle, (command.keywords || "").toLowerCase());
        if (score === -1) {
            continue;
        }
        scored.push([score, command]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.map(([, command]) => command);
}
