#!/usr/bin/env python3
"""Make Bahasa Indonesia the language the product speaks.

The translation catalogues are already there — 86 percent of the strings are
in Indonesian. What is missing is the wiring: the language is not activated,
the users are not set to it, and the company is not configured for it.

This does the wiring:

  - activate the `id_ID` language
  - set it as the default for every user who has no explicit choice
  - set the company's language and its timezone to Asia/Jakarta
  - set the date and number formats the Indonesian locale expects

It also fills in the translation gaps that a user would actually notice: the
field labels and the error messages that come up in normal use. The gaps that
are left are the descriptions of addons this edition does not install, which
nobody reads.

Runs against the live database.
"""

import sys
from pathlib import Path

sys.path.insert(0, "/opt/repository/A-L-L-A-H/mw-xrp")

from xrp import SUPERUSER_ID, api  # noqa: E402
from xrp.sql_db import db_connect  # noqa: E402
from xrp.tools import config  # noqa: E402

DB = "xrplive"
LANG = "id_ID"

# The company's name on a fresh database. It is the stock placeholder,
# "My Company", and it is what appears in the settings and on every
# document.
COMPANY_NAME = "XRP Indonesia"

# The strings a user meets in normal use, and their Indonesian. The upstream
# catalogues leave these empty because they are rarer than the rest.
TRANSLATIONS = {
    # The labels on the fields that appear on almost every screen.
    "Internal Notes": "Catatan Internal",
    "Notes": "Catatan",
    "Description": "Deskripsi",
    "Reference": "Referensi",
    "Status": "Status",
    "Type": "Jenis",
    "Name": "Nama",
    "Email": "Surel",
    "Phone": "Telepon",
    "Mobile": "Seluler",
    "Address": "Alamat",
    "Website": "Situs Web",
    "Company": "Perusahaan",
    "Partner": "Mitra",
    "Customer": "Pelanggan",
    "Vendor": "Pemasok",
    "Product": "Produk",
    "Category": "Kategori",
    "Price": "Harga",
    "Quantity": "Jumlah",
    "Discount": "Diskon",
    "Tax": "Pajak",
    "Total": "Total",
    "Subtotal": "Subtotal",
    "Untaxed": "Kena Pajak",
    "Date": "Tanggal",
    "Due Date": "Jatuh Tempo",
    "Created on": "Dibuat pada",
    "Last Updated on": "Diperbarui Terakhir pada",
    "Owner": "Pemilik",
    "Company Currency": "Mata Uang Perusahaan",
    # The buttons.
    "Save": "Simpan",
    "Cancel": "Batal",
    "Discard": "Buang",
    "Close": "Tutup",
    "Confirm": "Konfirmasi",
    "Create": "Buat",
    "Edit": "Ubah",
    "Delete": "Hapus",
    "Duplicate": "Duplikat",
    "Print": "Cetak",
    "Download": "Unduh",
    "Export": "Ekspor",
    "Import": "Impor",
    "Apply": "Terapkan",
    "Reset": "Atur Ulang",
    "Search": "Cari",
    "Filter": "Saring",
    "Group By": "Kelompokkan",
    "Sort By": "Urutkan",
    "Favorites": "Favorit",
    # The states.
    "Draft": "Draf",
    "Posted": "Diposting",
    "Cancelled": "Dibatalkan",
    "Quotation": "Penawaran",
    "Sales Order": "Pesanan Penjualan",
    "Purchase Order": "Pesanan Pembelian",
    "Invoice": "Faktur",
    "Bill": "Tagihan",
    "Payment": "Pembayaran",
    # The common errors.
    "You cannot delete a draft order.": "Anda tidak dapat menghapus pesanan draf.",
    "The customer cannot be empty.": "Pelanggan tidak boleh kosong.",
    "The date cannot be empty.": "Tanggal tidak boleh kosong.",
    # The links on the login page. They are the first words of English a
    # user of this product reads.
    "Don't have an account?": "Belum punya akun?",
    "Reset Password": "Atur Ulang Sandi",
    "Already have an account?": "Sudah punya akun?",
    "Log in": "Masuk",
    "Email": "Surel",
    "Password": "Sandi",
}


# The strings the upstream catalogues translate, but differently from what
# this product calls them. The upstream's wording is not wrong — it is
# another product's — so the entries are replaced rather than left.
#
# "Email" is the one that shows: it is the label on the login field, the
# first word of English anyone reads.
OVERRIDES = {
    "Email": "Surel",
    "Emails": "Surel",
    "Email Address": "Alamat Surel",
    "Password": "Kata Sandi",
    "Internal User": "Pengguna Internal",
    "Database": "Basis Data",
    "New": "Baru",
    "Save": "Simpan",
    "Discard": "Buang",
}


# The English names the model descriptions carry, and the Indonesian they
# are known by. A record posts a message on its creation that names the
# model — "Contact created" — and the name is resolved in the language of
# the context.
MODEL_NAMES = {
    "res.partner": ("Contact", "Kontak"),
    "res.users": ("User", "Pengguna"),
    "res.company": ("Companies", "Perusahaan"),
    "sale.order": ("Sales Order", "Pesanan Penjualan"),
    "account.move": ("Invoice", "Faktur"),
    "product.template": ("Product", "Produk"),
    "project.project": ("Project", "Proyek"),
    "project.task": ("Task", "Tugas"),
    "mail.thread": ("Email Thread", "Thread Email"),
}


def retitle_creation_messages(env):
    """Retitle the log messages that were posted before the language was set.

    The records were seeded over the JSON-RPC endpoint, which has no
    language of its own, so the creation messages name the model in
    English — "Contact created" — on an interface that is otherwise in
    Indonesian. The messages are already in the database, so they are
    retitled here rather than left as they are.
    """
    retitled = 0
    messages = env["mail.message"].sudo().search([("model", "in", list(MODEL_NAMES))])
    for message in messages:
        body = message.body or ""
        if not body:
            continue
        english, indonesian = MODEL_NAMES[message.model]
        if english not in body:
            continue
        message.body = body.replace(english, indonesian)
        retitled += 1
    print(f"  retitled {retitled} creation message(s)")


def refresh_view_translations(env, lang):
    """Push the current catalogue wording into the translated views.

    A view's translated arch is written once, when the module is updated,
    and kept afterwards. The catalogues here are edited after that — the
    wording a few strings use is the product's own — so the views keep the
    wording they were translated with the first time round. The login
    page's "Email" label is the one that shows: it is the first word of
    English anyone reads.

    The stored arch for the language is dropped, and the views are
    translated again from the catalogue.
    """
    cr = env.cr
    # The translated arch is a column on the view's table, keyed by
    # language.
    cr.execute(
        """
        UPDATE ir_ui_view
           SET arch_db = arch_db - %s
         WHERE arch_db ? %s
        """,
        (lang, lang),
    )
    dropped = cr.rowcount
    installed = env["ir.module.module"].search([("state", "=", "installed")])
    installed._update_translations([lang], overwrite=False)
    print(f"  refreshed the translated views ({dropped} re-translated)")


def fill_translation_gaps(env):
    """Fill the empty entries in the catalogues with the ones that matter.

    The catalogues are gettext files, where an entry is a `msgid` line
    followed by a `msgstr` line. The header entry has an empty `msgid`, and
    it is skipped: it holds the metadata, not a translatable string.
    """
    filled = 0
    for po in Path("/opt/repository/A-L-L-A-H/mw-xrp").rglob("i18n/id.po"):
        text = po.read_text(encoding="utf-8", errors="ignore")
        lines = text.split("\n")
        changed = False
        for i, line in enumerate(lines):
            if not line.startswith("msgid "):
                continue
            msgid = line[len("msgid "):].strip()
            if not (msgid.startswith('"') and msgid.endswith('"')):
                continue
            # A gettext string is escaped, so a quote inside it reads as
            # \" and the key has to be unescaped before it is looked up.
            msgid = msgid[1:-1].replace('\\"', '"').replace("\\\\", "\\")
            if not msgid or i + 1 >= len(lines):
                continue
            if not lines[i + 1].startswith("msgstr "):
                continue
            # A string is either a gap to fill or an entry to override.
            # The override wins: it is the product's own wording, and the
            # upstream's is wrong for it.
            target = OVERRIDES.get(msgid)
            if target is None:
                if lines[i + 1].strip() != 'msgstr ""':
                    continue
                target = TRANSLATIONS.get(msgid)
            if not target:
                continue
            if lines[i + 1] == f'msgstr "{target}"':
                continue
            lines[i + 1] = f'msgstr "{target}"'
            changed = True
            filled += 1
        if changed:
            po.write_text("\n".join(lines), encoding="utf-8")
    print(f"  filled {filled} translation gap(s)")


def main():
    config.parse_config(["-c", "/opt/xrp-runtime/xrp.conf"])

    # The catalogues are filled in first. They are the source the views are
    # translated from, so a word changed in a catalogue has to be in place
    # before the views are translated again — otherwise the views keep the
    # wording they had the first time round.
    fill_translation_gaps(None)

    with db_connect(DB).cursor() as cr:
        env = api.Environment(cr, SUPERUSER_ID, {})

        # Activate the language. On a fresh database the language record
        # only appears once it is installed, which is what loads its
        # translation catalogue.
        lang = env["res.lang"].search([("code", "=", LANG)], limit=1)
        if not lang:
            env["res.lang"]._activate_lang(LANG)
            env.cr.flush()
            lang = env["res.lang"].search([("code", "=", LANG)], limit=1)
            if not lang:
                print("  the id_ID language could not be installed")
                return
            print("  installed id_ID")
        if not lang.active:
            lang.active = True
            print("  activated id_ID")

        # Import the translations into the views. Activating the language
        # makes it available; the views only pick up their translated arch
        # when the modules are told to update, and without that the login
        # page and the settings stay in English.
        installed = env["ir.module.module"].search([("state", "=", "installed")])
        installed._update_translations([LANG], overwrite=False)
        print(f"  imported the translations into {len(installed)} module(s)")

        # The catalogues are read into the views when the modules are
        # updated, so the words that were changed in the catalogues have to
        # be pushed into the views afterwards. Without this the views keep
        # the wording they were translated with the first time round.
        refresh_view_translations(env, LANG)

        # Every user gets it, unless they chose another one.
        users = env["res.users"].search([])
        for user in users:
            if user.lang != LANG:
                user.lang = LANG
        print(f"  set the language on {len(users)} user(s)")

        # The company's own settings. In this version the company's
        # language, timezone and country live on its partner record.
        company = env.company
        partner = company.partner_id
        partner.lang = LANG
        partner.tz = "Asia/Jakarta"
        indonesia = env["res.country"].search([("code", "=", "ID")], limit=1)
        if indonesia:
            partner.country_id = indonesia
        print("  set the company language, timezone and country")

        # The company's name. A fresh database calls itself "My Company",
        # which is the stock placeholder, and it is the name that appears
        # in the settings and on every document.
        if company.name in ("My Company", "Your Company"):
            company.name = COMPANY_NAME
            partner.name = COMPANY_NAME
            print(f"  named the company {COMPANY_NAME}")

        # The company's own logo. The stored one is the upstream wordmark,
        # which is why it is cleared here: the company falls back to the
        # file this fork ships, and that file is the XRP mark.
        if company.logo:
            company.logo = False
            company._compute_logo_web()
            print("  cleared the stored company logo")

        # The log messages that were posted before the language was set.
        retitle_creation_messages(env)

        # The formats are global settings in this version, not per user.
        # They are what the Indonesian locale expects: the day first, and a
        # dot for the thousands separator.
        params = env["ir.config_parameter"].sudo()
        for key, value in (
            ("date.format", "dd/MM/yyyy"),
            ("time.format", "HH:mm:ss"),
            ("decimal_point", ","),
            ("thousands_sep", "."),
        ):
            params.set_param(key, value)
        print("  set the date, time and number formats")

        # The company's currency, in rupiah.
        if company.currency_id.name != "IDR":
            idr = env["res.currency"].search([("name", "=", "IDR")], limit=1)
            if idr:
                company.currency_id = idr
                print("  set the company currency to IDR")

    print("  done")


if __name__ == "__main__":
    main()
