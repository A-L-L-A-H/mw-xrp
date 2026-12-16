/** @xrp-module */

import * as spreadsheet from "@xrp/o-spreadsheet";

const { chartComponentRegistry } = spreadsheet.registries;
const { ChartJsComponent } = spreadsheet.components;

chartComponentRegistry.add("xrp_bar", ChartJsComponent);
chartComponentRegistry.add("xrp_line", ChartJsComponent);
chartComponentRegistry.add("xrp_pie", ChartJsComponent);

import { XRPChartCorePlugin } from "./plugins/xrp_chart_core_plugin";
import { ChartXRPMenuPlugin } from "./plugins/chart_xrp_menu_plugin";
import { XRPChartUIPlugin } from "./plugins/xrp_chart_ui_plugin";

export { XRPChartCorePlugin, ChartXRPMenuPlugin, XRPChartUIPlugin };
