{
    "name": "XRP Bulk Actions",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
The bulk action sheet.

Selecting rows in a list brings up a bar that says how many are
selected, and choosing an action from the sheet does the work to all of
them at once. The sheet slides up from the bottom of the screen rather
than dropping down from a button, because a menu is somewhere to look
and a sheet is somewhere to put the hands.
""",
    "assets": {
        "web.assets_backend": [
            "xrp_bulk/static/src/scss/bulk.scss",
            "xrp_bulk/static/src/xml/bulk.xml",
            "xrp_bulk/static/src/js/bulk_service.js",
            "xrp_bulk/static/src/js/bulk_sheet.js",
            "xrp_bulk/static/src/js/patch_list_view.js",
        ],
    },
}
