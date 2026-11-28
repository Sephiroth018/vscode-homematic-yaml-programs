#!/bin/sh
# Seeds the test CCU. Runs inside the container, where ReGa takes HM Script without a login.
set -eu

# Sends the HM Script on stdin to ReGa and prints what it writes, without the XML ReGa appends.
run_hm_script() {
  curl --silent --show-error --fail --max-time 60 --data-binary @- http://127.0.0.1:8181/tclrega.exe |
    sed 's/<xml><exec>.*$//'
}

call_json_rpc() {
  curl --silent --show-error --fail --max-time 60 --data-binary "$1" http://127.0.0.1/api/homematic.cgi
}

# Prints the session ID of a login as Admin with the given password, or nothing when it's refused.
log_in_as_admin() {
  call_json_rpc "{\"method\":\"Session.login\",\"params\":{\"username\":\"Admin\",\"password\":\"$1\"}}" |
    sed -n 's/.*"result": *"\([^"]*\)".*/\1/p'
}

run_hm_script </seed/seed.hms

session_id=$(log_in_as_admin "")
if [ -n "$session_id" ]; then
  admin_id=$(echo 'Write(dom.GetObject(ID_USERS).Get("Admin").ID());' | run_hm_script)
  # ReGa sets a password only in the request the WebUI sends for it (saveUserPwd), not in a script.
  curl --silent --show-error --fail --max-time 60 \
    --data-binary "string action = 'saveUserPwd';integer userId = $admin_id;string pw = '$CCU_ADMIN_PASSWORD';" \
    "http://127.0.0.1/esp/system.htm?sid=@$session_id@"
  echo
  call_json_rpc "{\"method\":\"Session.logout\",\"params\":{\"_session_id_\":\"$session_id\"}}" >/dev/null
else
  echo "Admin already has a password"
fi
