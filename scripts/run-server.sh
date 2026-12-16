#!/usr/bin/env bash
# Start the XRP server.
#
# The virtualenv and the configuration live outside the repository, so the
# checkout can be rebuilt from scratch without losing the runtime.
#
# The database is a container; it is started here if it is not already
# running, because the server cannot do anything without it.

set -euo pipefail

REPO="/opt/repository/A-L-L-A-H/mw-xrp"
VENV="/opt/xrp-runtime/venv"
CONFIG="/opt/xrp-runtime/xrp.conf"
CONTAINER="xrp-pg"
PORT="8069"

cd "$REPO"

# The database container.
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
        docker start "$CONTAINER" >/dev/null
    else
        echo "the $CONTAINER container is missing; start it with:" >&2
        echo "  docker run -d --name $CONTAINER -e POSTGRES_USER=xrp \\" >&2
        echo "    -e POSTGRES_PASSWORD='<password>' -e POSTGRES_DB=xrplive \\" >&2
        echo "    -p 127.0.0.1:5432:5432 postgres:15-alpine" >&2
        exit 1
    fi
    # Wait for it to accept connections.
    for _ in $(seq 1 30); do
        if docker exec "$CONTAINER" pg_isready -U xrp >/dev/null 2>&1; then
            break
        fi
        sleep 1
    done
fi

exec "$VENV/bin/python" setup/xrp -c "$CONFIG" --http-port="$PORT"
