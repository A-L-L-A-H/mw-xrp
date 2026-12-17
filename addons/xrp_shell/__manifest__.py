{
    "name": "XRP Shell",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The shell layer of XRP.

This is what sits above the application: the command palette, the
toasts, the keyboard, and — later — the reactive store. It is a layer of
its own rather than a set of patches, so what it draws is not part of
the application's tree and cannot be disturbed by it.
""",
    "assets": {
        "web.assets_backend": [
            # The shell's stylesheets come last, so they draw over the
            # application's own styles rather than under them.
            "xrp_shell/static/src/scss/palette.scss",
            "xrp_shell/static/src/scss/toast.scss",
            # The templates go in the backend bundle itself: they are
            # QWeb, and this is the bundle the client loads. A separate
            # `web.assets_qweb` bundle is not one this product has — it
            # was never created, so the templates in it were never
            # loaded and the shell had no template to draw.
            "xrp_shell/static/src/xml/palette.xml",
            "xrp_shell/static/src/xml/toast.xml",
            "xrp_shell/static/src/xml/shell.xml",
            "xrp_shell/static/src/js/palette/providers.js",
            "xrp_shell/static/src/js/palette/fuzzy.js",
            "xrp_shell/static/src/js/palette/builtin_sources.js",
            "xrp_shell/static/src/js/palette/palette.js",
            "xrp_shell/static/src/js/toast/toast_service.js",
            "xrp_shell/static/src/js/toast/toast_container.js",
            "xrp_shell/static/src/js/keyboard/keyboard_service.js",
            "xrp_shell/static/src/js/shell/bus.js",
            "xrp_shell/static/src/js/shell/shell.js",
            "xrp_shell/static/src/js/shell/mount.js",
            "xrp_shell/static/src/js/shell/patch_web_client.js",
        ],
    },
}
