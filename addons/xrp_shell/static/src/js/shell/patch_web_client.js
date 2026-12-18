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
        label: "Tampilkan pintasan keyboard",
        group: "Umum",
        allowInInput: true,
        run: () => client.env.bus.trigger("XRP_SHORTCUT_HELP"),
    });

    // The chords. The first key says "I am going somewhere", the second
    // says where.
    const chords = [
        { key: "g", label: "Pindah ke suatu tempat" },
        { key: "c", label: "Buat" },
    ];
    for (const chord of chords) {
        keyboard.add({
            keys: chord.key,
            label: chord.label,
            group: "Umum",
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
        { key: "d", label: "Buka dasbor", run: () => goHome(client) },
        // The chord that opens the dashboard finds it by the name the
        // menu gives it. The menu is "Dashboard" in English on this
        // build and "Dasbor" in Indonesian, so both are asked for.
        // The keywords are the words the person would say. They are
        // matched in order, and the first command that carries one of
        // them is taken: so the ones that also belong to another command
        // come first.
        //
        // "Invoice" is the English for a faktur, but an invoice is also
        // what a sales order becomes, so the sales order is asked for
        // before the invoice is.
        { key: "o", label: "Buka pesanan penjualan", keywords: "penjualan order sale" },
        { key: "i", label: "Buka faktur", keywords: "faktur invoice" },
        { key: "c", label: "Buka kontak", keywords: "kontak contact partner" },
        { key: "p", label: "Buka produk", keywords: "produk product" },
        { key: "t", label: "Buka tugas", keywords: "tugas task project" },
    ];
    for (const destination of destinations) {
        keyboard.add({
            keys: `g ${destination.key}`,
            label: destination.label,
            group: "Pindah ke",
            run: () => openByKeyword(client, destination.keywords || destination.label),
        });
    }
}

/**
 * Go to the home screen.
 *
 * The home screen is the first item of the menu — the one the person
 * lands on when they sign in. The menu service knows which one it is,
 * and asking it is more honest than guessing an action id.
 */
function goHome(client) {
    const menuService = client.env.services && client.env.services.menu;
    if (!menuService) {
        return;
    }
    // The dashboard is a menu of its own, and the person knows it by the
    // name the menu gives it. The name is in English on this build and
    // in Indonesian on a translated one, so both are asked for.
    const root = menuService.getMenu("root");
    const children = (root && root.children) || [];
    for (const id of children) {
        const menu = menuService.getMenu(id);
        if (!menu || !menu.actionID) {
            continue;
        }
        const name = (menu.name || "").toLowerCase();
        if (name === "dashboard" || name === "dasbor") {
            menuService.selectMenu(menu);
            return;
        }
    }
    // The first item of the menu is the screen the person lands on when
    // they sign in.
    const first = children[0];
    if (first) {
        menuService.selectMenu(first);
        return;
    }
    // Nothing to go to: the palette is the next best thing.
    client.env.bus.trigger("XRP_PALETTE_TOGGLE");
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
    //
    // The commands are scored rather than taken in the order they came.
    // "Invoice" is the English for a faktur, but a faktur is also what a
    // sales order becomes, so both commands carry the word and the
    // first one is not necessarily the right one. The one whose own
    // name carries the word wins over the one that only mentions it in
    // its keywords.
    const needle = keywords.toLowerCase().split(/\s+/).filter(Boolean);
    const all = results.flat();
    let best = null;
    let bestScore = 0;
    for (const command of all) {
        const name = (command.name || "").toLowerCase();
        const words = (command.keywords || "").toLowerCase();
        let score = 0;
        for (const word of needle) {
            if (name === word) {
                score += 100;
            } else if (name.split(/\s+/).includes(word)) {
                score += 50;
            } else if (name.includes(word)) {
                score += 10;
            } else if (words.includes(word)) {
                score += 1;
            }
        }
        if (score > bestScore) {
            best = command;
            bestScore = score;
        }
    }
    if (best) {
        await best.run();
    }
}
