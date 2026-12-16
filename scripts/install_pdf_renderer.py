#!/usr/bin/env python3
"""Install the PDF renderer and wire it into the server.

The server shells out to a `wkhtmltopdf` binary. wkhtmltopdf is
unmaintained, its rendering engine is a decade-old WebKit, and it executes
the report's own JavaScript and fetches its sub-resources, which makes it a
security liability as well as a slow one.

This installs a shim of the same name that renders with WeasyPrint instead:
a modern CSS renderer that runs no JavaScript and makes no network requests.
The server's report code is untouched; the swap is one file on the PATH.

The shim also sets the report's own font, so a report uses Rubik like the
rest of the product rather than whatever the system has.

Runs on the host, not inside the tree: it touches /usr/local/bin and the
server's configuration.
"""

import os
import shutil
import stat
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEST = Path("/opt/repository/A-L-L-A-H/mw-xrp")
BIN_DIR = Path("/usr/local/bin")
RUNTIME_VENV = Path("/opt/xrp-runtime/venv")


def install_shim():
    """Put the shim where the server will find it."""
    BIN_DIR.mkdir(parents=True, exist_ok=True)
    target = BIN_DIR / "wkhtmltopdf"
    shutil.copy2(HERE / "wkhtmltopdf", target)
    target.chmod(target.stat().st_mode | stat.S_IEXEC | stat.S_IXGRP | stat.S_IXOTH)
    print(f"  installed {target}")

    # The shim needs the runtime virtualenv's WeasyPrint. A small launcher
    # keeps the shebang pointing at an interpreter that has it.
    launcher = target.with_name("wkhtmltopdf.real")
    shutil.move(str(target), str(launcher))
    target.write_text(
        f'#!/bin/sh\nexec "{RUNTIME_VENV}/bin/python" "{launcher}" "$@"\n',
        encoding="utf-8",
    )
    target.chmod(0o755)
    print(f"  the shim runs on {RUNTIME_VENV}/bin/python")


def check_version():
    result = subprocess.run(
        [str(BIN_DIR / "wkhtmltopdf"), "--version"],
        capture_output=True,
        text=True,
    )
    print(f"  {result.stdout.strip() or result.stderr.strip()}")


def main():
    install_shim()
    check_version()


if __name__ == "__main__":
    main()
