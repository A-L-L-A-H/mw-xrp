# Copyright 2026 A-L-L-A-H
# License LGPL-3.0 or later (http://www.gnu.org/licenses/lgpl).

from xrp import http
from xrp.http import request


class PresenceController(http.Controller):
    """The two things the client asks about.

    How many people are looking at this record, and saying that this
    person has it open.
    """

    @http.route("/xrp_live/viewers", type="json", auth="user", methods=["POST"])
    def viewers(self, model, record_id):
        """How many people are looking at a record.

        @param {str} model
        @param {int} record_id
        @returns {int}
        """
        return (
            request.env["xrp_live.presence"]
            .sudo()
            .viewers_of(model, record_id)
        )

    @http.route("/xrp_live/announce", type="json", auth="user", methods=["POST"])
    def announce(self, model, record_id):
        """Say that this person has a record open.

        @param {str} model
        @param {int} record_id
        @returns {int} the number of people looking at the record
        """
        return (
            request.env["xrp_live.presence"]
            .sudo()
            .announce(model, record_id)
        )

    @http.route("/xrp_live/release", type="json", auth="user", methods=["POST"])
    def release(self, model, record_id):
        """Say that this person has closed a record.

        @param {str} model
        @param {int} record_id
        @returns {bool}
        """
        request.env["xrp_live.presence"].sudo().release(model, record_id)
        return True
