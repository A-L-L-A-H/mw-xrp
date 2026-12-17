{
    "name": "XRP Dark Mode",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web", "xrp_tokens"],
    "auto_install": True,
    "description": """
Native dark mode for the XRP client.

The theme is a real second set of colours, not an inverted picture of the
light one: every surface, every text step and every border is given its own
value, and the dark values are lifted where the light ones would fall below
the contrast floor on a near-black ground.

The colours live in CSS custom properties, so the surfaces that cannot be
reached by a stylesheet override still pick them up. The mode is a per-user
choice stored in `ir.config_parameter` under `xrp.dark_mode`, and it is
applied by putting the `f_dark_mode` class on the body — the same class the
brand theme uses, so the two cooperate instead of fighting.
""",
    "assets": {
        "web.assets_backend": [
            # The stylesheet comes first: it paints the surfaces, and the
            # scripts below only decide which of the two palettes is live.
            "xrp_dark/static/src/scss/dark.scss",
            "xrp_dark/static/src/js/theme_service.js",
            "xrp_dark/static/src/js/toggle.js",
        ],
    },
}
