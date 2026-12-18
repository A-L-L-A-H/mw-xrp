/** @xrp-module **/

import { Component, useState, useEffect, useRef } from "@xrp/owl";

export class SettingsApp extends Component {
    setup() {
        this.state = useState({
            search: this.env.searchState,
        });
        this.settingsAppRef = useRef("settingsApp");
        useEffect(
            () => {
                if (this.settingsAppRef.el) {
                    const force =
                        this.state.search.value &&
                        !this.settingsAppRef.el.querySelector(
                            ".x_settings_container:not(.d-none)"
                        ) &&
                        !this.settingsAppRef.el.querySelector(
                            ".x_setting_box.x_searchable_setting"
                        );
                    this.settingsAppRef.el.classList.toggle("d-none", force);
                }
            },
            () => [this.state.search.value]
        );
    }
}
SettingsApp.template = "web.SettingsApp";
SettingsApp.props = {
    string: String,
    imgurl: String,
    key: String,
    selectedTab: { type: String, optional: 1 },
    slots: Object,
};
