/** @xrp-module **/

import { Component, onWillUnmount, useRef, useState } from "@xrp/owl";
import { useService } from "@web/core/utils/hooks";
import { useBusOnce } from "../shell/bus";
import { commandSourceRegistry } from "./providers";
import { rankCommands } from "./fuzzy";

/**
 * @typedef {import("./providers").Command} Command
 */

export class CommandPalette extends Component {
    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.state = useState({
            open: false,
            query: "",
            commands: [],
            loading: false,
            selected: 0,
            groups: [],
        });
        this.inputRef = useRef("input");
        this.boundKeydown = (ev) => this.onKeydown(ev);
        // The listener is registered here rather than through the
        // engine's own hook: that hook is built on an effect, and the
        // engine runs an effect's callback again on every render, so a
        // component that re-renders would register the listener again
        // and the listeners would pile up.
        document.addEventListener("keydown", this.boundKeydown, true);
        onWillUnmount(() => {
            document.removeEventListener("keydown", this.boundKeydown, true);
        });
        useBusOnce(this, this.env.bus, "XRP_PALETTE_TOGGLE", () => this.toggle());
        useBusOnce(this, this.env.bus, "XRP_PALETTE_OPEN", () => this.open());
    }

    /**
     * Open or close the palette.
     */
    toggle() {
        if (this.state.open) {
            this.close();
        } else {
            this.open();
        }
    }

    /**
     * Open the palette and gather the commands.
     */
    async open() {
        this.state.open = true;
        window.__xrpPaletteOpen = { open: this.state.open, id: this.__owl__ ? 1 : 0 };
        this.state.query = "";
        this.state.selected = 0;
        this.state.loading = true;
        this.state.commands = [];
        await this.loadCommands();
        this.state.loading = false;
        // The input has to take the focus after the palette has rendered,
        // so the click that opened it does not steal it back.
        setTimeout(() => {
            if (this.inputRef.el) {
                this.inputRef.el.focus();
                this.inputRef.el.select();
            }
        }, 0);
    }

    close() {
        this.state.open = false;
        this.state.query = "";
        this.state.commands = [];
    }

    /**
     * Ask every source for its commands.
     *
     * A source that fails is skipped: one broken source must not take
     * the palette down with it.
     */
    async loadCommands() {
        const sources = commandSourceRegistry.getAll();
        const results = await Promise.all(
            sources.map(async (source) => {
                try {
                    return await source.fetch(this.env);
                } catch (error) {
                    console.error("a command source failed", error);
                    return [];
                }
            })
        );
        const commands = results.flat().filter((command) => command && command.name);
        this.state.commands = commands;
        this.state.groups = this.groupCommands(commands);
    }

    /**
     * Group the commands by their group, keeping the groups in order.
     */
    groupCommands(commands) {
        const groups = [];
        const byName = new Map();
        for (const command of commands) {
            const name = command.group || "";
            if (!byName.has(name)) {
                const group = { name, commands: [] };
                byName.set(name, group);
                groups.push(group);
            }
            byName.get(name).commands.push(command);
        }
        return groups;
    }

    onInput(ev) {
        this.state.query = ev.target.value;
        this.state.selected = 0;
    }

    /**
     * The commands that match, grouped.
     */
    get visibleGroups() {
        const ranked = rankCommands(this.state.commands, this.state.query);
        if (!this.state.query.trim()) {
            return this.state.groups;
        }
        const groups = [];
        const byName = new Map();
        for (const command of ranked) {
            const name = command.group || "";
            if (!byName.has(name)) {
                const group = { name, commands: [] };
                byName.set(name, group);
                groups.push(group);
            }
            byName.get(name).commands.push(command);
        }
        return groups;
    }

    /**
     * The commands, flattened — what the keyboard moves through.
     */
    get flatCommands() {
        return this.visibleGroups.flatMap((group) => group.commands);
    }

    get selectedCommand() {
        return this.flatCommands[this.state.selected];
    }

    onKeydown(ev) {
        if (!this.state.open) {
            return;
        }
        switch (ev.key) {
            case "Escape":
                ev.preventDefault();
                ev.stopPropagation();
                this.close();
                break;
            case "ArrowDown":
                ev.preventDefault();
                ev.stopPropagation();
                this.move(1);
                break;
            case "ArrowUp":
                ev.preventDefault();
                ev.stopPropagation();
                this.move(-1);
                break;
            case "Enter":
                ev.preventDefault();
                ev.stopPropagation();
                this.run(this.selectedCommand);
                break;
        }
    }

    move(delta) {
        const count = this.flatCommands.length;
        if (!count) {
            return;
        }
        this.state.selected = (this.state.selected + delta + count) % count;
    }

    async run(command) {
        if (!command) {
            return;
        }
        this.close();
        try {
            await command.run();
        } catch (error) {
            console.error("a command failed", error);
        }
    }

    onMouseEnter(command) {
        const flat = this.flatCommands;
        const index = flat.indexOf(command);
        if (index !== -1) {
            this.state.selected = index;
        }
    }
}

CommandPalette.template = "xrp_shell.CommandPalette";
CommandPalette.props = [];
