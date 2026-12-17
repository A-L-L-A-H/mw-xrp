{
    "name": "XRP Design Tokens",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The token layer of XRP.

Every colour, every step of spacing and every radius the product uses
is written down once, as a CSS custom property, and published for the
whole client to read. The stylesheets read them and the scripts read
them, so a colour stops being scattered across a dozen stylesheets and
becomes a value with an address.

The values are custom properties rather than SCSS variables because a
SCSS variable dies with the file that declares it: the bundle's
stylesheets are compiled one by one, so a variable declared in one of
them is invisible to the next one. A custom property is resolved by the
browser, so it crosses every file — and it can be changed at runtime,
which is what lets the dark palette be a second set of values rather
than a second stylesheet.

The dark palette is not an inverted picture of the light one. Every
plane, every text step and every border is given its own value, and
the accent walks up the ramp, because the brand's own step is unreadable
on a near-black ground.
""",
    "assets": {
        "web.assets_backend": [
            # The tokens come first: they are the values, and everything
            # below reads them. A custom property resolves at use time,
            # so the order of the file that declares it does not matter
            # to the file that uses it — but the values have to be in
            # the bundle before the rules that read them are read.
            "xrp_tokens/static/src/scss/tokens.scss",
            # The reset is what points the product's own surfaces at the
            # tokens.
            "xrp_tokens/static/src/scss/reset.scss",
            # The script reads the tokens back out of the document, so
            # that JavaScript can ask for a colour without hard-coding
            # it.
            "xrp_tokens/static/src/js/tokens.js",
        ],
    },
}
