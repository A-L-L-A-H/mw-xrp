{
    "name": "XRP Tempel Spreadsheet",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "auto_install": True,
    "description": """
Menempel baris dari spreadsheet ke daftar.

Pilih beberapa baris di Excel, salin, klik ke dalam daftar, lalu tekan
Ctrl+V. Baris-baris itu muncul — terisi dan sudah cocok dengan
kolomnya.

Sebelum apa pun ditulis, sebuah panel meminta konfirmasi: berapa baris
yang akan dibuat, kolom mana yang akan terisi, dan beberapa baris
pertama seperti apa hasilnya. Tempel yang mendarat di tempat yang
salah tertangkap sebelum menjadi empat puluh catatan yang salah.

Baris pertama hasil tempel dianggap sebagai judul bila daftar punya
kolom dengan nama itu; kalau tidak, kolomnya dicocokkan menurut
urutan. Kolom yang tidak bisa diisi tempel dilewati, dan panel
mengatakannya.

Catatan yang dibuat bisa dihapus lagi dari notifikasi, dan tempel
yang gagal di tengah menghapus catatan yang sudah dibuatnya.
""",
    "assets": {
        "web.assets_backend": [
            "xrp_sheet/static/src/scss/sheet.scss",
            "xrp_sheet/static/src/xml/paste.xml",
            "xrp_sheet/static/src/js/paste_service.js",
            "xrp_sheet/static/src/js/patch_list_view.js",
        ],
    },
}
