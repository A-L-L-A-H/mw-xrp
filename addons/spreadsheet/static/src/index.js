/** @xrp-module */

/**
 * This file is meant to load the different subparts of the module
 * to guarantee their plugins are loaded in the right order
 *
 * dependency:
 *             other plugins
 *                   |
 *                  ...
 *                   |
 *                filters
 *                /\    \
 *               /  \    \
 *           pivot  list  XRP chart
 */

/** TODO: Introduce a position parameter to the plugin registry in order to load them in a specific order */
import * as spreadsheet from "@xrp/x-spreadsheet";
const { corePluginRegistry, coreViewsPluginRegistry } = spreadsheet.registries;

import { GlobalFiltersCorePlugin, GlobalFiltersUIPlugin } from "@spreadsheet/global_filters/index";
import { PivotCorePlugin, PivotUIPlugin } from "@spreadsheet/pivot/index"; // list depends on filter for its getters
import { ListCorePlugin, ListUIPlugin } from "@spreadsheet/list/index"; // pivot depends on filter for its getters
import {
    ChartXRPMenuPlugin,
    XRPChartCorePlugin,
    XRPChartUIPlugin,
} from "@spreadsheet/chart/index"; // XRPchart depends on filter for its getters
import { LoggingUIPlugin } from "@spreadsheet/logging/logging_ui_plugin";

corePluginRegistry.add("XRPGlobalFiltersCorePlugin", GlobalFiltersCorePlugin);
corePluginRegistry.add("XRPPivotCorePlugin", PivotCorePlugin);
corePluginRegistry.add("XRPListCorePlugin", ListCorePlugin);
corePluginRegistry.add("xrpChartCorePlugin", XRPChartCorePlugin);
corePluginRegistry.add("chartXRPMenuPlugin", ChartXRPMenuPlugin);

coreViewsPluginRegistry.add("XRPGlobalFiltersUIPlugin", GlobalFiltersUIPlugin);
coreViewsPluginRegistry.add("XRPPivotUIPlugin", PivotUIPlugin);
coreViewsPluginRegistry.add("XRPListUIPlugin", ListUIPlugin);
coreViewsPluginRegistry.add("xrpChartUIPlugin", XRPChartUIPlugin);
coreViewsPluginRegistry.add("XRPLoggingUIPlugin", LoggingUIPlugin);
