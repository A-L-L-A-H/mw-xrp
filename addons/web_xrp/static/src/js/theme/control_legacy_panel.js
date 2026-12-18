/** @xrp-module **/

import { ControlPanel } from "@web/search/control_panel/control_panel";
import { patch } from "@web/core/utils/patch";
import { isMobileOS } from "@web/core/browser/feature_detection";

// const { useState } = owl.hooks;
const { useState } = owl;
// import {useState} from "@web/core/utils/hooks";
patch(ControlPanel.prototype, {
    setup(...args) {
        super.setup(...args);
        this.state = useState({
            showViewSwitcherButtons: false,
            mobileSearchMode: "",
        });
        this.isMobile = isMobileOS();
        if (isMobileOS()) {
            setTimeout(() => {

                $('.x_mobile_menu_NavBar').find('.x-dropdown').on('click', function(){
                    setTimeout(() => {
                        $(this).find('a').on('click', function(){
                    $('.x_mobile_menu_NavBar').removeClass('show');
                        })
                },100);
                })
                $('.x_mobile_menu_NavBar').find('.dropdown-item').on('click', function(){
                    $('.x_mobile_menu_NavBar').removeClass('show');
                })

                if($('.x_field_image').length > 0) {
                    $('.x_field_image').parent().find('.oe_title').removeClass('w-auto')
                    $('.x_field_image').parent().find('.oe_title').addClass('w-50')
                }else{
                }
                $('.x_cp_bottom_right').find('.x_dropdown_title').remove();
                $('.x_cp_bottom_right').find('.x_dropdown_chevron').remove();
                $('.x-kanban-button-new').html('<i class="fa fa-plus" title="Create"></i>');
                $('.x_list_button_add').html('<i class="fa fa-plus" title="Create"></i>');
            }, 300)
        }

    },
    get mobileConfig() {
        return {
            'isMobile': isMobileOS(),
            'viewType': this.__owl__.parent.props.viewType
        }
    },
    _onWindowClick(event) {
        if (this.state.showViewSwitcherButtons && !event.target.closest('.x_cp_switch_buttons')) {
            this.state.showViewSwitcherButtons = false;
        }
    },
    _getCurrentViewIcon() {
        const currentView = this.props.views.find((view) => {
            return view.type === this.env.view.type
        })
        return currentView.icon;
    }
});
