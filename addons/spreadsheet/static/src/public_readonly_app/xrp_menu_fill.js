/** @xrp-module **/

import { registries } from "@xrp/o-spreadsheet";

const { clickableCellRegistry } = registries;

const currentlinkCell = clickableCellRegistry.get("link");
currentlinkCell.condition = (position, env) => {
    const evaluatedCell = env.model.getters.getEvaluatedCell(position);
    return evaluatedCell.link && evaluatedCell.link.isExternal;
};
