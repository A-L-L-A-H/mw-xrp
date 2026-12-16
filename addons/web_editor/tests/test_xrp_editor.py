# -*- coding: utf-8 -*-
# Part of XRP. See LICENSE file for full copyright and licensing details.

import xrp.tests

@xrp.tests.tagged("post_install", "-at_install")
class TestXRPEditor(xrp.tests.HttpCase):

    def test_xrp_editor_suite(self):
        self.browser_js('/web_editor/tests', "", "", login='admin', timeout=1800)
