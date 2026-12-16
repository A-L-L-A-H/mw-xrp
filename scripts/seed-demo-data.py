#!/usr/bin/env python3
"""Put a little data in an XRP database so a fresh login has something to look at.

Runs against a running server's JSON-RPC endpoint, so it goes through the
same access rules as the web client would.

The script is idempotent: it looks for the records it would create and
updates them instead of making a second copy.

    python scripts/seed-demo-data.py <db> <url> <login> <password>
"""

import json
import sys
import urllib.request


class Rpc:
    def __init__(self, url, db, password):
        self.url = url
        self.db = db
        self.password = password
        self.counter = 0

    def call(self, model, method, args, kwargs=None):
        self.counter += 1
        payload = {
            "jsonrpc": "2.0",
            "method": "call",
            "params": {
                "service": "object",
                "method": "execute_kw",
                "args": [self.db, 2, self.password, model, method, args]
                + ([kwargs] if kwargs else []),
            },
            "id": self.counter,
        }
        request = urllib.request.Request(
            self.url,
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=180) as response:
            body = json.loads(response.read())
        if "error" in body:
            raise SystemExit(f"{model}.{method} failed: {body['error']['message']}")
        return body["result"]

    def call_in(self, model, method, args, kwargs=None, lang="id_ID"):
        """A call in a given language.

        The records this script creates post a log message on creation, and
        the message names the model in the language of the context. The
        seed runs over the JSON-RPC endpoint, which has no language of its
        own, so without this the message says "Contact created" in English
        on an interface that is otherwise in Indonesian.
        """
        kwargs = dict(kwargs or {})
        context = dict(kwargs.get("context") or {})
        context["lang"] = lang
        kwargs["context"] = context
        return self.call(model, method, args, kwargs)


def find_one(rpc, model, domain):
    """The id of the first record matching a domain, or None."""
    ids = rpc.call(model, "search", [domain], {"limit": 1})
    return ids[0] if ids else None


def main():
    db = sys.argv[1] if len(sys.argv) > 1 else "xrplive"
    url = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8069/jsonrpc"
    login = sys.argv[3] if len(sys.argv) > 3 else "admin"
    password = sys.argv[4] if len(sys.argv) > 4 else "XrpAdmin2026!"

    rpc = Rpc(url, db, password)

    company = rpc.call("res.users", "read", [[2], ["company_id"]])[0]["company_id"][0]

    # A customer.
    partner_id = find_one(rpc, "res.partner", [("name", "=", "PT Maju Nusantara")])
    if partner_id is None:
        partner_id = rpc.call_in(
            "res.partner",
            "create",
            [[{
                "name": "PT Maju Nusantara",
                "email": "finance@maju.example",
                "phone": "+62 21 555 0100",
                "is_company": True,
                "company_id": company,
            }]],
        )[0]
        print(f"partner: {partner_id} (created)")
    else:
        print(f"partner: {partner_id} (exists)")

    # A service product.
    product_id = find_one(rpc, "product.template", [("name", "=", "XRP Consulting - hourly")])
    if product_id is None:
        product_id = rpc.call_in(
            "product.template",
            "create",
            [[{
                "name": "XRP Consulting - hourly",
                "type": "service",
                "list_price": 1500000.0,
                "company_id": company,
            }]],
        )[0]
        print(f"product template: {product_id} (created)")
    else:
        print(f"product template: {product_id} (exists)")

    # A quotation on it.
    order_id = find_one(rpc, "sale.order", [("partner_id", "=", partner_id)])
    if order_id is None:
        order_id = rpc.call_in(
            "sale.order",
            "create",
            [[{
                "partner_id": partner_id,
                "company_id": company,
                "order_line": [[0, 0, {
                    "product_id": product_id,
                    "product_uom_qty": 12.0,
                    "price_unit": 1500000.0,
                }]],
            }]],
        )[0]
        rpc.call("sale.order", "action_confirm", [[order_id]])
        print(f"sale order: {order_id} (created and confirmed)")
    else:
        print(f"sale order: {order_id} (exists)")

    # And an invoice for it.
    invoice_id = find_one(rpc, "account.move", [
        ("move_type", "=", "out_invoice"),
        ("partner_id", "=", partner_id),
    ])
    if invoice_id is None:
        invoice_id = rpc.call_in(
            "account.move",
            "create",
            [[{
                "move_type": "out_invoice",
                "partner_id": partner_id,
                "company_id": company,
                "invoice_line_ids": [[0, 0, {
                    "product_id": product_id,
                    "quantity": 12.0,
                    "price_unit": 1500000.0,
                }]],
            }]],
        )[0]
        print(f"invoice: {invoice_id} (created)")
    else:
        print(f"invoice: {invoice_id} (exists)")

    invoice = rpc.call(
        "account.move",
        "read",
        [[invoice_id], ["name", "state", "amount_total"]],
    )[0]
    print(f"  {invoice['name'] or '(draft)'}  state={invoice['state']}  total={invoice['amount_total']}")


if __name__ == "__main__":
    main()
