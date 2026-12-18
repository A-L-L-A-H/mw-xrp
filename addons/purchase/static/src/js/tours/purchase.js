/** @xrp-module **/

import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { stepUtils } from "@web_tour/tour_service/tour_utils";

import PurchaseAdditionalTourSteps from "@purchase/js/tours/purchase_steps";

registry.category("web_tour.tours").add("purchase_tour", {
    url: "/web",
    sequence: 40,
    steps: () => [
        stepUtils.showAppsMenuItem(),
        {
            trigger: '.x_app[data-menu-xmlid="purchase.menu_purchase_root"]',
            content: _t(
                "Let's try the Purchase app to manage the flow from purchase to reception and invoice control."
            ),
            position: "right",
            edition: "community",
        },
        {
            trigger: '.x_app[data-menu-xmlid="purchase.menu_purchase_root"]',
            content: _t(
                "Let's try the Purchase app to manage the flow from purchase to reception and invoice control."
            ),
            position: "bottom",
            edition: "enterprise",
        },
        {
            trigger: ".x_list_button_add",
            extra_trigger: ".x_purchase_order",
            content: _t("Let's create your first request for quotation."),
            position: "bottom",
        },
        {
            trigger: ".x_form_editable .x_field_res_partner_many2one[name='partner_id']",
            extra_trigger: ".x_purchase_order",
            content: _t("Search a vendor name, or create one on the fly."),
            position: "bottom",
            run: function (actions) {
                actions.text("Azure Interior", this.$anchor.find("input"));
            },
        },
        {
            trigger: ".ui-menu-item > a:contains('Azure Interior')",
            auto: true,
            in_modal: false,
        },
        {
            trigger: ".x_field_x2many_list_row_add > a",
            content: _t("Add some products or services to your quotation."),
            position: "bottom",
        },
        {
            trigger: ".x_field_widget[name=product_id], .x_field_widget[name=product_template_id]",
            extra_trigger: ".x_purchase_order",
            content: _t("Select a product, or create a new one on the fly."),
            position: "right",
            run: function (actions) {
                var $input = this.$anchor.find("input");
                actions.text("DESK0001", $input.length === 0 ? this.$anchor : $input);
            },
        },
        {
            trigger: "a:contains('DESK0001')",
            auto: true,
        },
        {
            trigger: "td[name='name'][data-tooltip*='DESK0001']",
            auto: true,
            run: function () {}, // wait for product creation
        },
        {
            trigger: "div.x_field_widget[name='product_qty'] input ",
            extra_trigger: ".x_purchase_order",
            content: _t("Indicate the product quantity you want to order."),
            position: "right",
            run: "text 12.0",
        },
        ...stepUtils.statusbarButtonsSteps(
            "Send by Email",
            _t("Send the request for quotation to your vendor."),
            ".x_statusbar_buttons .x_arrow_button_current[name='action_rfq_send']"
        ),
        {
            trigger: ".modal-content",
            auto: true,
            run: function (actions) {
                // Check in case user must add email to vendor
                var $input = $(".modal-content input[name='email']");
                if ($input.length) {
                    actions.text("agrolait@example.com", $input);
                    actions.click($(".modal-footer button"));
                }
            },
        },
        {
            trigger: ".modal-footer button[name='action_send_mail']",
            extra_trigger: ".modal-footer button[name='action_send_mail']",
            content: _t("Send the request for quotation to your vendor."),
            position: "left",
            run: "click",
        },
        {
            content: "Select price",
            trigger: 'tbody tr.x_data_row .x_list_number[name="price_unit"]',
        },
        {
            trigger: 'tbody tr.x_data_row .x_list_number[name="price_unit"] input',
            extra_trigger: ".x_purchase_order",
            content: _t(
                "Once you get the price from the vendor, you can complete the purchase order with the right price."
            ),
            position: "right",
            run: "text 200.00",
        },
        {
            auto: true,
            trigger: ".x_purchase_order",
            run: "click",
        },
        ...stepUtils.statusbarButtonsSteps("Confirm Order", _t("Confirm your purchase.")),
        ...new PurchaseAdditionalTourSteps()._get_purchase_stock_steps(),
    ],
});
