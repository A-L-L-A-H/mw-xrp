{
    "name": "XRP Reactive Store",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The reactive record store.

One copy of every record the client knows about, shared by every view
that shows it. A write goes into the store before it goes to the server,
so the screen shows the new value at once instead of after the round
trip, and it is taken back out if the server refuses. A change to a
record is told to everybody watching it, so two views of the same record
are two views of one value rather than two copies of it.

The store is a service, and the ORM is patched to keep it in step with
the server: writes are optimistic and reversible, reads merge what the
server sent, creations record the id the server gave, and deletions take
the record away.

The pending marker is a quiet one — a dimmed dot or a hairline on the
field — because a write is confirmed a moment later almost every time,
and a loud marker would flicker on every keystroke.
""",
    "assets": {
        "web.assets_backend": [
            "xrp_store/static/src/scss/store.scss",
            "xrp_store/static/src/js/store_service.js",
            "xrp_store/static/src/js/patch_orm.js",
        ],
    },
}
