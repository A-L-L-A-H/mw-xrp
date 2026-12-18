{
    "name": "XRP Aksi Massal",
    "category": "Hidden",
    "version": "3.0",
    "author": "A-L-L-A-H",
    "license": "LGPL-3",
    "depends": ["base", "web", "xrp_bulk"],
    "auto_install": True,
    "description": """
Aksi massal yang sebenarnya.

Lembar aksi massal sudah ada; ini yang mengisinya. Arsipkan, hapus,
salin dan tandai — semuanya bekerja pada seluruh baris yang dipilih
sekaligus, dan hanya ditawarkan pada model yang memang mendukung
mereka. Model tanpa kolom `active` tidak offered arsip; model tanpa
kolom boolean tidak offered tandai.

Setiap aksi yang berhasil memberitahukan lewat toast. Arsipkan dan
tandai dapat diambil kembali: toast-nya membawa tombol undo yang
mengembalikan baris-baris itu seperti semula. Hapus tidak dapat
diambil kembali, dan toast-nya mengatakannya terus terang — tidak ada
tombol yang tidak melakukan apa pun.
""",
    "assets": {
        "web.assets_backend": [
            "xrp_bulk_actions/static/src/js/bulk_actions.js",
        ],
    },
}
