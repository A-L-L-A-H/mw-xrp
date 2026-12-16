# -*- coding: utf-8 -*-
# Part of XRP. See LICENSE file for full copyright and licensing details.

from xrp import fields, models


class ResourceResource(models.Model):
    _inherit = "resource.resource"

    user_id = fields.Many2one(copy=False)
    employee_id = fields.One2many('hr.employee', 'resource_id', check_company=True)
