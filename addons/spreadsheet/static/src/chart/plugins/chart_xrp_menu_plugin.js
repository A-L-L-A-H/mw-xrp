/** @xrp-module */

import { coreTypes, CorePlugin, helpers } from "@xrp/x-spreadsheet";
import { omit } from "@web/core/utils/objects";
const { deepEquals } = helpers;

/** Plugin that link charts with XRP menus. It can contain either the Id of the xrp menu, or its xml id. */
export class ChartXRPMenuPlugin extends CorePlugin {
    constructor(config) {
        super(config);
        this.xrpMenuReference = {};
    }

    /**
     * Handle a spreadsheet command
     * @param {Object} cmd Command
     */
    handle(cmd) {
        switch (cmd.type) {
            case "LINK_XRP_MENU_TO_CHART":
                this.history.update("xrpMenuReference", cmd.chartId, cmd.xrpMenuId);
                break;
            case "DELETE_FIGURE":
                this.history.update("xrpMenuReference", cmd.id, undefined);
                break;
            case "DUPLICATE_SHEET":
                this.updateOnDuplicateSheet(cmd.sheetId, cmd.sheetIdTo);
                break;
        }
    }

    updateOnDuplicateSheet(sheetIdFrom, sheetIdTo) {
        for (const oldChartId of this.getters.getChartIds(sheetIdFrom)) {
            if (!this.xrpMenuReference[oldChartId]) {
                continue;
            }
            const oldChartDefinition = this.getters.getChartDefinition(oldChartId);
            const oldFigure = this.getters.getFigure(sheetIdFrom, oldChartId);
            const newChartId = this.getters.getChartIds(sheetIdTo).find((newChartId) => {
                const newChartDefinition = this.getters.getChartDefinition(newChartId);
                const newFigure = this.getters.getFigure(sheetIdTo, newChartId);
                return (
                    deepEquals(oldChartDefinition, newChartDefinition) &&
                    deepEquals(omit(newFigure, "id"), omit(oldFigure, "id")) // compare size and position
                );
            });

            if (newChartId) {
                this.history.update(
                    "xrpMenuReference",
                    newChartId,
                    this.xrpMenuReference[oldChartId]
                );
            }
        }
    }

    /**
     * Get xrp menu linked to the chart
     *
     * @param {string} chartId
     * @returns {object | undefined}
     */
    getChartXRPMenu(chartId) {
        const menuId = this.xrpMenuReference[chartId];
        return menuId ? this.getters.getIrMenu(menuId) : undefined;
    }

    import(data) {
        if (data.chartXRPMenusReferences) {
            this.xrpMenuReference = data.chartXRPMenusReferences;
        }
    }

    export(data) {
        data.chartXRPMenusReferences = this.xrpMenuReference;
    }
}
ChartXRPMenuPlugin.getters = ["getChartXRPMenu"];

coreTypes.add("LINK_XRP_MENU_TO_CHART");
