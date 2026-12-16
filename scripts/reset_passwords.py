#!/usr/bin/env python3
"""Set the administrator and demo accounts.

The accounts are created through the ORM, so the record rules and the
password hashing are the server's own. The passwords are read from the
environment, so they never sit in this file.

    XRP_ADMIN_PASSWORD=... XRP_DEMO_PASSWORD=... python reset_passwords.py

Runs against the live database.
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, "/opt/repository/A-L-L-A-H/mw-xrp")

from xrp import SUPERUSER_ID, api  # noqa: E402
from xrp.sql_db import db_connect  # noqa: E402
from xrp.tools import config  # noqa: E402

DB = "xrplive"


def main():
    admin_password = os.environ.get("XRP_ADMIN_PASSWORD")
    demo_password = os.environ.get("XRP_DEMO_PASSWORD")
    if not admin_password:
        raise SystemExit("set XRP_ADMIN_PASSWORD")

    config.parse_config(["-c", "/opt/xrp-runtime/xrp.conf"])
    with db_connect(DB).cursor() as cr:
        env = api.Environment(cr, SUPERUSER_ID, {})

        admin = env["res.users"].search([("login", "=", "admin")], limit=1)
        if admin:
            admin.password = admin_password
            admin.lang = "id_ID"
            admin.tz = "Asia/Jakarta"
            print("  set the admin password, language and timezone")

        demo_password = demo_password or admin_password
        demo = env["res.users"].search([("login", "=", "demo")], limit=1)
        if demo:
            demo.password = demo_password
            demo.lang = "id_ID"
            demo.tz = "Asia/Jakarta"
            print("  set the demo password, language and timezone")
        else:
            env["res.users"].create({
                "login": "demo",
                "name": "Demo User",
                "password": demo_password,
                "lang": "id_ID",
                "tz": "Asia/Jakarta",
                # The internal user group, which is the one with the
                # back-office screens and no portal rights.
                "groups_id": [(6, 0, [env.ref("base.group_user").id])],
            })
            print("  created the demo user")


if __name__ == "__main__":
    main()
