/** @xrp-module **/

import { registry } from "@web/core/registry";
import { addCommandSource } from "./providers";

/**
 * The service the client is holding.
 *
 * The registry hands each holder its own copy of a service, so the copy
 * in the registry is not always the one that is alive. The environment
 * of the running application is the one that matters.
 *
 * @param {object} env
 * @param {string} name
 * @returns {object|undefined}
 */
function service(env, name) {
    return env && env.services ? env.services[name] : undefined;
}

/**
 * Walk the menu and turn it into commands.
 *
 * The menu is a tree of ids, and the service turns an id into the menu it
 * names. The tree is walked with the service's own method, which also
 * gives every menu its children in the order they are shown.
 *
 * @param {object} menuService
 * @returns {object[]}
 */
function menuCommands(menuService) {
    const commands = [];
    const walk = (node, trail) => {
        if (!node) {
            return;
        }
        const path = node.name ? [...trail, node.name] : trail;
        if (node.actionID) {
            commands.push({
                id: `menu.${node.id}`,
                name: node.name,
                hint: path.length > 1 ? path.slice(0, -1).join(" ▸ ") : undefined,
                group: "Pindah ke",
                keywords: node.name,
                run: () => menuService.selectMenu(node.id),
            });
        }
        for (const child of node.childrenTree || []) {
            walk(child, path);
        }
    };
    const root = menuService.getMenu("root");
    if (!root) {
        return commands;
    }
    for (const app of menuService.getApps()) {
        // The tree is built on demand: a menu's children are not walked
        // until something asks for them, and the service is what walks
        // them.
        walk(menuService.getMenuAsTree(app.id) || app, []);
    }
    return commands;
}

addCommandSource("menu", {
    name: "Menu",
    fetch: async (env) => {
        const menuService = service(env, "menu");
        if (!menuService) {
            return [];
        }
        return menuCommands(menuService);
    },
});

/**
 * The client's own actions, and the name each one is given.
 *
 * The registry holds the client's plumbing — the action that reloads
 * the page, the one that opens a new window, the one that is not there
 * — and a person is never looking for most of them. The ones that are
 * worth a command are named here, in the language the product speaks.
 */
const CLIENT_ACTIONS = {
    reload: "Muat ulang halaman",
    soft_reload: "Muat ulang data",
    home: "Kembali ke dasbor",
};

addCommandSource("actions", {
    name: "Aksi",
    fetch: async (env) => {
        // The action registry holds the client-side actions — the ones
        // that are not a view but a command.
        const actionRegistry = registry.category("actions");
        const actionService = service(env, "action");
        const commands = [];
        for (const [id, name] of Object.entries(CLIENT_ACTIONS)) {
            if (!actionRegistry.contains(id)) {
                continue;
            }
            commands.push({
                id: `action.${id}`,
                name: name,
                group: "Aksi",
                keywords: `${id} ${name}`,
                run: () => actionService.doAction(id),
            });
        }
        return commands;
    },
});

addCommandSource("records", {
    name: "Rekaman",
    fetch: async (env) => {
        const ormService = service(env, "orm");
        const actionService = service(env, "action");
        if (!ormService || !actionService) {
            return [];
        }
        // The models a person is most likely to be looking for. The
        // search is on the display name and it is limited, so it stays
        // quick even against a large table.
        const models = [
            { model: "res.partner", name: "Kontak" },
            { model: "sale.order", name: "Pesanan penjualan" },
            { model: "account.move", name: "Faktur" },
            { model: "product.product", name: "Produk" },
            { model: "project.task", name: "Tugas" },
            { model: "crm.lead", name: "Peluang" },
        ];
        const results = await Promise.all(
            models.map(async ({ model, name }) => {
                try {
                    const records = await ormService.searchRead(
                        model,
                        [],
                        ["display_name"],
                        { limit: 8, order: "id desc" }
                    );
                    return records.map((record) => ({
                        id: `record.${model}.${record.id}`,
                        name: record.display_name || `#${record.id}`,
                        hint: name,
                        group: "Rekaman",
                        keywords: `${model} ${name}`,
                        run: () =>
                            actionService.doAction({
                                type: "ir.actions.act_window",
                                res_model: model,
                                views: [
                                    [false, "list"],
                                    [false, "form"],
                                ],
                                domain: [["id", "=", record.id]],
                                context: { active_id: record.id },
                            }),
                    }));
                } catch (error) {
                    // A model the person cannot read is not an error worth
                    // showing: the palette is not the place for it.
                    return [];
                }
            })
        );
        return results.flat();
    },
});
