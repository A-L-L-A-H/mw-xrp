/** @xrp-module **/

import { Notification } from "./notification";
import { Transition } from "@web/core/transition";

import { Component, xml, useState } from "@xrp/owl";

export class NotificationContainer extends Component {
    setup() {
        this.notifications = useState(this.props.notifications);
    }
}
NotificationContainer.props = {
    notifications: Object,
};

NotificationContainer.template = xml`
    <div class="x_notification_manager">
        <t t-foreach="notifications" t-as="notification" t-key="notification">
            <Transition leaveDuration="0" name="'x_notification_fade'" t-slot-scope="transition">
                <Notification t-props="notification_value.props" className="(notification_value.props.className || '') + ' ' + transition.className"/>
            </Transition>
        </t>
    </div>`;
NotificationContainer.components = { Notification, Transition };
