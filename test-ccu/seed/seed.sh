#!/bin/sh
# Seeds the test CCU. Runs inside the container, where ReGa takes HM Script without a login.
# Every step leaves alone what is already there, so the script can run again.
set -eu

# One line per CUxD device: the fields of the form on CUxD's "Geräte" page except the name (dname),
# then the name.
CUXD_DEVICES='dtype=28&dtype2=0&dserial=1&dbase=10025 Test timer
dtype=28&dtype2=1&dserial=1&dbase=10030&dcontrol=1 Test switch
dtype=28&dtype2=1&dserial=2&dbase=10048&dcontrol=3 Test dimmer
dtype=90&dtype2=0&dserial=1&dbase=10004 Test transform'

send() {
  curl --silent --show-error --fail --max-time 60 "$@"
}

# Sends the HM Script on stdin to ReGa and prints what it writes, without the XML ReGa appends and
# with WriteLine's CRLF as LF.
run_hm_script() {
  send --data-binary @- http://127.0.0.1:8181/tclrega.exe | sed 's/<xml><exec>.*$//' | tr -d '\r'
}

call_json_rpc() {
  send --data-binary "$1" http://127.0.0.1/api/homematic.cgi
}

# Prints the session ID of a login as Admin with the given password, or nothing when it's refused.
log_in_as_admin() {
  call_json_rpc "{\"method\":\"Session.login\",\"params\":{\"username\":\"Admin\",\"password\":\"$1\"}}" |
    sed -n 's/.*"result": *"\([^"]*\)".*/\1/p'
}

# Calls a JSON-RPC method that answers true, with the session and, when given, one more parameter
# as its name and value, and stops the seed when it answers anything else.
call_in_session() {
  if ! call_json_rpc "{\"method\":\"$1\",\"params\":{\"_session_id_\":\"$session_id\"${2+,\"$2\":\"$3\"}}}" | grep -q '"result": *true'; then
    echo "$1 failed" >&2
    exit 1
  fi
}

wait_until() {
  attempts=0
  until "$@"; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 60 ]; then
      echo "gave up waiting for: $*" >&2
      exit 1
    fi
    sleep 2
  done
}

rega_answers() {
  [ "$(echo 'Write("up");' | run_hm_script 2>/dev/null)" = "up" ]
}

# CUxD names a device as the last step of creating it, and drops a request that comes before that.
has_device_named() {
  echo 'string id; foreach (id, dom.GetObject(ID_DEVICES).EnumUsedIDs()) { WriteLine(dom.GetObject(id).Name()); }' |
    run_hm_script | grep -q -x "$1"
}

is_cuxd_connected_to_rega() {
  grep -q "cuxd.*RPC-server from HM-CCU" /var/log/messages
}

if [ ! -d /usr/local/addons/cuxd ]; then
  archive=$(ls /usr/local/tmp/addons/cuxd_*.tar.gz 2>/dev/null | head -n 1)
  if [ -z "$archive" ]; then
    echo "no cuxd_*.tar.gz in test-ccu/addons: download it first, see test-ccu/README.md" >&2
    exit 1
  fi
  cp "$archive" /usr/local/tmp/new_addon.tar.gz
  /bin/install_addon
  /etc/config/rc.d/cuxdaemon start
  # ReGa reads its interfaces only when it starts.
  /etc/init.d/S70ReGaHss restart
  wait_until rega_answers
  wait_until is_cuxd_connected_to_rega
  echo "installed CUxD"
fi

session_id=$(log_in_as_admin "")
if [ -n "$session_id" ]; then
  admin_id=$(echo 'Write(dom.GetObject(ID_USERS).Get("Admin").ID());' | run_hm_script)
  # ReGa sets a password only in the request the WebUI sends for it (saveUserPwd), not in a script.
  if ! send --data-binary "string action = 'saveUserPwd';integer userId = $admin_id;string pw = '$CCU_ADMIN_PASSWORD';" \
    "http://127.0.0.1/esp/system.htm?sid=@$session_id@" | grep -q "Password for user Admin set"; then
    echo "setting the password of Admin failed" >&2
    exit 1
  fi
  echo "set the password of Admin"
  # A new CCU logs every WebUI visitor in as Admin; the WebUI's password dialog switches that off.
  echo 'object users = dom.GetObject(ID_USERS); users.UsersDefaultLogin(dwcPC, 0); users.UsersDefaultLogin(dwcPDA, 0);' |
    run_hm_script
else
  session_id=$(log_in_as_admin "$CCU_ADMIN_PASSWORD")
  if [ -z "$session_id" ]; then
    echo "Admin has another password than CCU_ADMIN_PASSWORD in test-ccu/.env" >&2
    exit 1
  fi
fi

# The WebUI asks for these on the first login: the security level (with it the firewall) and the
# confirmations of its security hint and install wizard.
if [ ! -e /etc/config/firewallConfigured ]; then
  call_in_session CCU.setSecurityLevel level HIGH
  call_in_session CCU.setSecurityHint
  call_in_session CCU.setUserAckInstallWizard
  # Last, because it creates the file this block is skipped for.
  call_in_session CCU.setFirewallConfigured
  echo "answered the WebUI's first-login dialogs with security level HIGH"
fi

# Also asked for on the first login.
if [ ! -e /etc/config/systemLanguage ]; then
  call_in_session CCU.setSystemLanguage lang de
  echo "set the system language to de"
fi

echo "$CUXD_DEVICES" | while read -r form_fields name; do
  if ! has_device_named "$name"; then
    send --data "$form_fields" --data-urlencode "dname=$name" "http://127.0.0.1/addons/cuxd/index.ccc?sid=@$session_id@&m=3" >/dev/null
    wait_until has_device_named "$name"
    echo "created CUxD device $name"
  fi
done

call_in_session Session.logout

seed_output=$(run_hm_script </usr/local/tmp/seed/seed.hms)
echo "$seed_output"
if ! echo "$seed_output" | grep -q -x "seed complete"; then
  echo "seed.hms stopped before its end" >&2
  exit 1
fi
