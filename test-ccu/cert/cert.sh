#!/bin/sh
# Gives the test CCU's https a certificate from a test CA ("install") or its own self-signed one
# back ("remove"). Runs inside the container; does nothing when the CCU already has the one asked for.
set -eu

OUT=/cert/out
PEM=/etc/config/server.pem
SELF_SIGNED=/etc/config/server.pem.self-signed
# The marker that makes lighttpd's start script leave the certificate alone (S50lighttpd).
MANAGED=/etc/config/server.pem.managed

has_test_certificate() {
  [ -f "$MANAGED" ] && [ -f "$OUT/ca.pem" ] && openssl verify -CAfile "$OUT/ca.pem" "$PEM" >/dev/null 2>&1
}

restart_web_server() {
  /etc/init.d/S50lighttpd restart >/dev/null
  # lighttpd takes a moment before it answers again.
  attempt=0
  until curl --silent --insecure --max-time 5 --output /dev/null https://127.0.0.1/; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 30 ]; then
      echo "the web server doesn't answer after its restart" >&2
      exit 1
    fi
    sleep 1
  done
}

install() {
  if has_test_certificate; then
    return
  fi
  mkdir -p "$OUT"
  if [ ! -f "$OUT/ca.pem" ]; then
    openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 -days 3650 \
      -keyout "$OUT/ca.key" -out "$OUT/ca.pem" -subj "/O=Test CCU/CN=Test CCU CA" \
      -addext "basicConstraints = critical,CA:true" -addext "keyUsage = critical,keyCertSign,cRLSign" 2>/dev/null
  fi
  [ -f "$SELF_SIGNED" ] || cp "$PEM" "$SELF_SIGNED"
  openssl req -new -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 -subj "/O=Test CCU/CN=127.0.0.1" \
    -keyout "$OUT/server.key" -out "$OUT/server.csr" 2>/dev/null
  printf 'subjectAltName = IP:127.0.0.1,DNS:localhost\nextendedKeyUsage = serverAuth\n' >"$OUT/server.ext"
  openssl x509 -req -in "$OUT/server.csr" -CA "$OUT/ca.pem" -CAkey "$OUT/ca.key" -CAcreateserial -days 825 \
    -extfile "$OUT/server.ext" -out "$OUT/server.pem" 2>/dev/null
  cat "$OUT/server.key" "$OUT/server.pem" >"$PEM"
  chmod 600 "$PEM"
  touch "$MANAGED"
  rm -f "$OUT/server.key" "$OUT/server.csr" "$OUT/server.ext" "$OUT/server.pem"
  restart_web_server
}

remove() {
  if [ ! -f "$MANAGED" ]; then
    return
  fi
  if [ -f "$SELF_SIGNED" ]; then
    mv -f "$SELF_SIGNED" "$PEM"
  fi
  # Without the marker, lighttpd's start script makes a new self-signed certificate if none is valid.
  rm -f "$MANAGED"
  restart_web_server
}

case "${1-}" in
  install) install ;;
  remove) remove ;;
  *)
    echo "usage: cert.sh install|remove" >&2
    exit 2
    ;;
esac
