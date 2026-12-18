/** @xrp-module **/

import { Component, onWillUnmount, useState, xml } from "@xrp/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";

/**
 * The button.
 *
 * It reads the theme through the service rather than through the body
 * class, because the service knows both the mode that was chosen and
 * the mode that is on screen, and it is the second one that decides
 * which glyph to draw.
 */
export class ThemeToggle extends Component {
    setup() {
        this.theme = useService("xrp_theme");
        // The mode is kept here as well as in the service.
        //
        // The service's state is reactive, but it was made without a
        // callback, so nothing is told when it changes: a component
        // that reads it is not redrawn. The button's own state is what
        // the render reads, and it is put right when the mode changes.
        this.state = useState({
            dark: this.theme.isDark,
        });
        this.bound = () => {
            this.state.dark = this.theme.isDark;
        };
        if (this.env.bus) {
            this.env.bus.addEventListener("XRP_THEME_CHANGED", this.bound);
        }
        onWillUnmount(() => {
            if (this.env.bus) {
                this.env.bus.removeEventListener("XRP_THEME_CHANGED", this.bound);
            }
        });
    }

    /**
     * Whether the client is dark right now.
     *
     * @returns {boolean}
     */
    get isDark() {
        return this.state.dark;
    }

    /**
     * The glyph to draw.
     *
     * The sun is the way back to the light, the moon the way into the
     * dark. Both are Font Awesome's outline glyphs, which are the same
     * weight as the rest of the tray.
     *
     * @returns {string}
     */
    get icon() {
        return this.isDark ? "fa-sun-o" : "fa-moon-o";
    }

    /**
     * What the button does, said out loud for the tooltip.
     *
     * @returns {string}
     */
    get label() {
        return this.isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap";
    }

    /**
     * Switch the mode.
     *
     * The service does the whole job: it paints the new mode, and it
     * stores the choice. The store may fail — a person without the
     * right to write the system parameters cannot — and the service
     * swallows that on purpose, because a theme that is already on
     * screen is worth more than a stored one.
     */
    onClick() {
        this.theme.toggle();
    }
}

ThemeToggle.template = xml`
    <button
        type="button"
        class="btn btn-link x_xrp_dark_toggle"
        t-att-title="label"
        t-att-aria-label="label"
        t-on-click="onClick"
    >
        <i class="fa" t-att-class="icon"/>
    </button>
`;
ThemeToggle.props = [];

/**
 * The system tray entry.
 *
 * The tray is a category of components, so registering the button is
 * what puts it in the navbar. The sequence puts it at the left of the
 * tray, before the theme customizer, because a person looks for the
 * mode switch in the same place every time.
 */
registry.category("systray").add(
    "xrp_dark_toggle",
    {
        Component: ThemeToggle,
    },
    { sequence: 1, force: true }
);
