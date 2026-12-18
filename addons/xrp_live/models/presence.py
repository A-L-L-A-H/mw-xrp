# Copyright 2026 A-L-L-A-H
# License LGPL-3.0 or later (http://www.gnu.org/licenses/lgpl).

from datetime import timedelta

from xrp import api, fields, models
from xrp.http import request


class Presence(models.Model):
    """Who has which record open.

    The record of a presence is one line: this session, that record, and
    the moment it was last seen. A session that stops being seen falls
    out of the count on its own, because the count only counts the
    presences that are still fresh.
    """

    _name = "xrp_live.presence"
    _description = "Kehadiran"
    _order = "last_seen desc"

    session_id = fields.Char(
        string="Sesi",
        required=True,
        index=True,
        help="Sesi yang sedang membuka rekaman ini.",
    )
    model = fields.Char(string="Model", required=True, index=True)
    record_id = fields.Integer(string="Rekaman", required=True, index=True)
    user_id = fields.Many2one(
        "res.users",
        string="Pengguna",
        required=True,
        ondelete="cascade",
    )
    last_seen = fields.Datetime(
        string="Terakhir Dilihat",
        default=fields.Datetime.now,
        help="Kapan terakhir kali sesi ini terlihat di rekaman itu.",
    )

    _sql_constraints = [
        (
            "session_record_unique",
            "unique(session_id, model, record_id)",
            "Satu sesi hanya dapat membuka satu rekaman yang sama satu kali.",
        ),
    ]

    @api.model
    def viewers_of(self, model, record_id):
        """The number of sessions that have a record open.

        A session that has not been seen for a while is not looking at
        the record any more: the browser may have been closed without
        saying so, and a count that only grows is worse than no count.

        @param {string} model
        @param {int} record_id
        @returns {int}
        """
        self._expire()
        return self.sudo().search_count(
            [
                ("model", "=", model),
                ("record_id", "=", record_id),
            ]
        )

    @api.model
    def announce(self, model, record_id):
        """Say that this session has a record open.

        @param {string} model
        @param {int} record_id
        @returns {int} the number of sessions looking at the record
        """
        session = self._session_key()
        presence = self.sudo().search(
            [
                ("session_id", "=", session),
                ("model", "=", model),
                ("record_id", "=", record_id),
            ],
            limit=1,
        )
        values = {
            "last_seen": fields.Datetime.now(),
            "user_id": self.env.user.id,
        }
        if presence:
            presence.write(values)
        else:
            presence = self.sudo().create(
                dict(
                    values,
                    session_id=session,
                    model=model,
                    record_id=record_id,
                )
            )
        return self.viewers_of(model, record_id)

    @api.model
    def release(self, model, record_id):
        """Say that this session has closed a record.

        @param {string} model
        @param {int} record_id
        """
        self.sudo().search(
            [
                ("session_id", "=", self._session_key()),
                ("model", "=", model),
                ("record_id", "=", record_id),
            ]
        ).unlink()

    @api.model
    def _expire(self):
        """Drop the presences that have not been seen for a while.

        A session that has not been seen for two minutes is not looking
        at the record. Without this the count would only ever grow, and
        a count that only grows is a number nobody believes.
        """
        limit = fields.Datetime.now() - timedelta(minutes=2)
        self.sudo().search([("last_seen", "<", limit)]).unlink()

    @api.model
    def _session_key(self):
        """The key that tells this session from another one.

        The session's own identifier is what tells them apart, and it is
        already on the request.

        The request comes from the module that serves the page, not from
        the environment's context: the context carries the caller's
        choices, and the request is not one of them. Reading the context
        would find nothing, and a key that is different every time would
        make every announcement a new presence — a count that only
        grows, and a presence that is never released.
        """
        session = getattr(request, "session", None)
        if session is not None:
            sid = session.sid or session.id
            if sid:
                return str(sid)
        # Outside a request there is no session to tell apart: the
        # environment's user is the best thing there is.
        return "user-%s" % self.env.user.id
