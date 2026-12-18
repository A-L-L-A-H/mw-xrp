{
    "name": "XRP Presence",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
Who else is looking at this record, and what changed while you were away.

The presence is the small strip that appears beside the name of a record
when somebody else has it open. It is the difference between editing a
document alone and editing it with somebody: the other person's change
arrives while you are looking at the screen, rather than being found the
next time the record is opened.
""",
    "data": [
        "security/ir.model.access.csv",
    ],
    "assets": {
        "web.assets_backend": [
            "xrp_live/static/src/scss/presence.scss",
            "xrp_live/static/src/xml/presence.xml",
            "xrp_live/static/src/js/presence_service.js",
            "xrp_live/static/src/js/patch_form.js",
        ],
    },
}
