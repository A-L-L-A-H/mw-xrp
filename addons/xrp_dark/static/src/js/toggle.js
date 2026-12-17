/**
 * @xrp-module
 *
 * The toggle.
 *
 * One button in the system tray, in the navbar, that switches the client
 * between its light colours and its dark ones. It is the smallest piece
 * of the dark mode that a person actually touches, so it is the piece
 * that has to be right: the button has to say what it does, and it has
 * to keep working for somebody who is not allowed to change the system
 * settings.
 *
 * The convention every product uses is the one followed here. The button
 * shows the sun when the page is dark, because clicking it brings the
 * light back; it shows the moon when the page is light, because clicking
 * it brings the dark. The glyph is the thing that is on the other side
 * of the click, not the thing that is on the screen now, so the person
 * reads it as an action and not as a state.
 *
 * The button lives in the navbar, which is dark in both modes, so the
 * glyph is light in both. That is the brand theme's own rule for the
 * system tray, and it is followed rather than overridden.
 */

import { Component, xml } from "@xrp/owl";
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
    }

    /**
     * Whether the client is dark right now.
     *
     * @returns {boolean}
     */
    get isDark() {
        return this.theme.isDark;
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
        return this.isDark ? "Switch to light mode" : "Switch to dark mode";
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
        class="btn btn-link o_xrp_dark_toggle"
        t-att-title="label"
        t-att-aria-label="label"
        t-on-click="onClick"
    >
        <i class="fa" t-att-class="icon"/>
    </button>
`;
ThemeToggle.props = {};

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
