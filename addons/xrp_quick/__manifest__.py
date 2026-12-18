{
    "name": "XRP Pencarian Global",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The global search and the quick create.

Two things a person does most often, done in one keystroke. The panel
opens on ctrl+/, takes a name at the top, and searches six models at
once — contacts, sales orders, invoices, products, tasks and
opportunities. A result is one key away from its form.

When nothing matches, the panel offers to make the record. A creation
needs one field and sometimes a second one, so the quick create asks for
what the model actually requires and nothing more. The record it makes
is opened straight away, and the toast that says so carries an undo that
deletes it again.

The panel is the shell's own layer: it is mounted into the document
rather than into the client's tree, so it draws over the application the
way the command palette does.
""",
    "assets": {
        "web.assets_backend": [
            # The stylesheet comes first, so that the panel's own rules
            # are in place before anything else draws over it.
            "xrp_quick/static/src/scss/quick.scss",
            # The templates go in the backend bundle itself: they are
            # QWeb, and this is the bundle the client loads. A separate
            # `web.assets_qweb` bundle is not one this product has — it
            # was never created, so the templates in it were never
            # loaded and the panel had no template to draw.
            "xrp_quick/static/src/xml/quick.xml",
            "xrp_quick/static/src/js/quick_create.js",
            "xrp_quick/static/src/js/global_search.js",
        ],
    },
}
