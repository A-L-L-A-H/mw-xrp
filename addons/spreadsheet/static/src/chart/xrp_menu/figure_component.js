/** @xrp-module **/

import { patch } from "@web/core/utils/patch";
import * as spreadsheet from "@xrp/x-spreadsheet";
import { useService } from "@web/core/utils/hooks";
import { navigateToXRPMenu } from "@spreadsheet/helpers/helpers";

patch(spreadsheet.components.FigureComponent.prototype, {
    setup() {
        super.setup();
        this.menuService = useService("menu");
        this.actionService = useService("action");
        this.notificationService = useService("notification");
    },
    get hasXRPMenu() {
        return this.env.model.getters.getChartXRPMenu(this.props.figure.id) !== undefined;
    },
    async onClick() {
        if (this.hasXRPMenu) {
            await navigateToXRPMenu({
                figureId: this.props.figure.id,
                model: this.env.model,
                notificationService: this.notificationService,
                actionService: this.actionService,
            });
        }
    },
});
