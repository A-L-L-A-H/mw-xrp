/** @xrp-module **/

import { WebClient } from "@web/webclient/webclient";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { mountShell } from "./mount";
import { commandSourceRegistry } from "../palette/providers";
// The sources register themselves when the module is loaded. A module that
// nothing imports is never loaded, so it is imported here for its side
// effect: the palette would otherwise open empty.
import "../palette/builtin_sources";

patch(WebClient.prototype, {
    setup() {
        super.setup(...arguments);
        this.toast = useService("toast");
        this.keyboard = useService("keyboard");
        // The shell is mounted into the document rather than into the
        // client's own tree, so that it draws over everything: the
        // navbar, the dialogs, the overlay.
        //
        // It is mounted here rather than on mount because the mount has
        // to happen before the client renders its first screen: a
        // palette that appears a moment after the page does reads as a
        // flash rather than as a thing that was always there.
        try {
            mountShell(this.env);
            registerShortcuts(this);
        } catch (error) {
            console.error("the XRP shell failed to start", error);
        }
    },
});

/**
 * The shortcuts that are always available.
 *
 * The palette has its own key — the modifier and `k` that every other
 * application uses — and the keyboard service handles that one itself.
 * What is registered here are the ones that are a single key.
 *
 * @param {WebClient} client
 */
function registerShortcuts(client) {
    // The service the client holds, not the module's own copy: the
    // registry hands each holder its own instance, and the shortcuts
    // have to be on the one that listens for the keys.
    const keyboard = client.keyboard;

    keyboard.add({
        keys: "?",
        label: "Show the keyboard shortcuts",
        group: "General",
        allowInInput: true,
        run: () => client.env.bus.trigger("XRP_SHORTCUT_HELP"),
    });

    // The chords. The first key says "I am going somewhere", the second
    // says where.
    const chords = [
        { key: "g", label: "Go somewhere" },
        { key: "c", label: "Create" },
    ];
    for (const chord of chords) {
        keyboard.add({
            keys: chord.key,
            label: chord.label,
            group: "General",
            chord: true,
            run: () => {},
        });
    }

    // `g` then a key.
    // The words are the ones the person sees. The product speaks
    // Indonesian, so a chord stands for a thing by the name the menu
    // gives it; the English name is kept beside it for the records that
    // have not been translated.
    const destinations = [
        { key: "d", label: "Go to the dashboard", run: () => goHome(client) },
        { key: "i", label: "Go to the invoices", keywords: "faktur invoice" },
        { key: "o", label: "Go to the sales orders", keywords: "penjualan order sale" },
        { key: "c", label: "Go to the contacts", keywords: "kontak contact partner" },
        { key: "p", label: "Go to the products", keywords: "produk product" },
        { key: "t", label: "Go to the tasks", keywords: "tugas task project" },
    ];
    for (const destination of destinations) {
        keyboard.add({
            keys: `g ${destination.key}`,
            label: destination.label,
            group: "Go to",
            run: () => openByKeyword(client, destination.keywords || destination.label),
        });
    }
}

/**
 * Go to the home screen.
 */
function goHome(client) {
    return client.env.bus.trigger("XRP_PALETTE_TOGGLE");
}

/**
 * Open the first command whose keywords match.
 *
 * The chord does not know which action a key stands for — that depends
 * on what is installed — so it goes through the palette's own sources
 * and takes the first match.
 */
async function openByKeyword(client, keywords) {
    const sources = commandSourceRegistry.getAll();
    const results = await Promise.all(
        sources.map(async (source) => {
            try {
                // The sources read the services from the environment, so
                // it has to be given to them.
                return await source.fetch(client.env);
            } catch (error) {
                return [];
            }
        })
    );
    // The product speaks Indonesian, so a chord stands for a thing by the
    // name the person sees. The English name is kept as a second chance,
    // for the records whose name has not been translated.
    const needle = keywords.toLowerCase().split(/\s+/);
    const all = results.flat();
    const match = all.find((command) => {
        const haystack = `${command.name || ""} ${command.keywords || ""}`.toLowerCase();
        return needle.some((word) => haystack.includes(word));
    });
    if (match) {
        await match.run();
    }
}
