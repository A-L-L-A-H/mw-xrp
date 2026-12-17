{
    "name": "XRP PWA",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The XRP server as an installable application.

This addon turns the server into a Progressive Web App: it can be installed
on a desktop or a phone, where it opens in its own window, with its own
icon, instead of in a browser tab.

It has three parts. The shell — the manifest, the theme colour and the
service worker — is what the browser needs before the application starts.
The install button in the system tray is what a person actually clicks to
install it. And the standalone class on the body is what lets the
stylesheet tell an installed application apart from a tab, so that the top
of the window stays clear of the notch of a phone.

The service worker is XRP's own, at `/web/service-worker.js`, which already
serves the offline page. This addon does not write a second one.
""",
    "assets": {
        "web.assets_backend": [
            # The stylesheet comes first: it paints the install button and
            # the standalone adjustments, and the scripts below only
            # decide what is drawn.
            "xrp_pwa/static/src/scss/pwa.scss",
            # The entry point is listed before the module it imports, so
            # that the loader reaches the PWA through a file whose own
            # dependencies are all in the bundle.
            "xrp_pwa/static/src/js/pwa_entry.js",
            "xrp_pwa/static/src/js/pwa.js",
        ],
    },
}
