{
    "name": "XRP Shortcut Help",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The cheatsheet of the keyboard.

Press the question mark and every shortcut the client knows about is
listed, grouped, with the keys drawn as keycaps. It is a list rather
than a search, because the palette already searches: the point of this
one is to show everything at once, so that a person can read the groups
and learn the shape of the keyboard rather than the one key they were
already looking for.

It is mounted into the document next to the shell, so it draws over the
application the way the palette does.
""",
    "assets": {
        "web.assets_backend": [
            # The stylesheet comes first, so that the overlay's own rules
            # are in place before anything else draws over it.
            "xrp_help/static/src/scss/help.scss",
            # The templates go in the backend bundle itself: they are
            # QWeb, and this is the bundle the client loads. A separate
            # `web.assets_qweb` bundle is not one this product has — it
            # was never created, so the templates in it were never
            # loaded and the overlay had no template to draw.
            "xrp_help/static/src/xml/help.xml",
            "xrp_help/static/src/js/help_overlay.js",
        ],
    },
}
