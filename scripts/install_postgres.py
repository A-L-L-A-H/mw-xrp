#!/usr/bin/env python3
"""Start the PostgreSQL container with the tuned configuration.

The container's defaults are sized for a laptop. This starts it with the
tuned configuration instead, so the server sees a database that is sized
for the machine it runs on.

The container's name, credentials and port are read from the server's own
configuration file, so there is one place to change them.

Runs on the host.
"""

import re
import subprocess
import sys
from pathlib import Path

CONFIG = Path("/opt/xrp-runtime/xrp.conf")
CONF_DIR = Path("/opt/repository/A-L-L-A-H/.rebrand-xrp")
CONTAINER = "xrp-pg"
IMAGE = "postgres:15-alpine"
PG_CONFIG = CONF_DIR / "postgresql.conf"


def read_server_config():
    """The database settings, from the server's own configuration file."""
    values = {}
    if not CONFIG.is_file():
        return values
    for line in CONFIG.read_text(encoding="utf-8").splitlines():
        match = re.match(r"\s*(db_\w+)\s*=\s*(.+?)\s*$", line)
        if match:
            values[match.group(1)] = match.group(2)
    return values


def container_running():
    result = subprocess.run(
        ["docker", "ps", "--format", "{{.Names}}"],
        capture_output=True, text=True,
    )
    return CONTAINER in result.stdout.split()


def container_exists():
    result = subprocess.run(
        ["docker", "ps", "-a", "--format", "{{.Names}}"],
        capture_output=True, text=True,
    )
    return CONTAINER in result.stdout.split()


def main():
    db = read_server_config()
    user = db.get("db_user", "xrp")
    password = db.get("db_password", "xrp")
    name = db.get("db_name", "xrplive")
    port = db.get("db_port", "5432")
    host = db.get("db_host", "127.0.0.1")

    if not PG_CONFIG.is_file():
        raise SystemExit(f"missing {PG_CONFIG}")

    if container_running():
        print(f"  {CONTAINER} is already running")
        return

    if container_exists():
        # The old container carries the default configuration, so it is
        # replaced rather than restarted.
        subprocess.run(["docker", "rm", "-f", CONTAINER], check=True)
        print(f"  removed the unconfigured {CONTAINER}")

    subprocess.run(
        [
            "docker", "run", "-d",
            "--name", CONTAINER,
            "--restart", "unless-stopped",
            "-e", f"POSTGRES_USER={user}",
            "-e", f"POSTGRES_PASSWORD={password}",
            "-e", f"POSTGRES_DB={name}",
            "-p", f"{host}:{port}:5432",
            "-v", f"{PG_CONFIG}:/etc/postgresql/postgresql.conf:ro",
            IMAGE,
            "-c", "config_file=/etc/postgresql/postgresql.conf",
        ],
        check=True,
        capture_output=True,
    )
    print(f"  started {CONTAINER} with the tuned configuration")

    for _ in range(60):
        result = subprocess.run(
            ["docker", "exec", CONTAINER, "pg_isready", "-U", user],
            capture_output=True, text=True,
        )
        if result.returncode == 0:
            print("  the database is accepting connections")
            return
        import time

        time.sleep(1)

    raise SystemExit("the database did not come up in time")


if __name__ == "__main__":
    main()
