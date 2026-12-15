# Bundled in the APK. No arguments, paths or shell input come from the WebView.
[ "$(id -u)" = 0 ] || exit 1
echo root
node=
for file in /sys/devices/platform/lge-unified-nodes/charging_enable \
            /sys/class/power_supply/battery/battery_charging_enabled \
            /sys/class/power_supply/battery/charging_enabled
do
  [ -r "$file" ] && [ -w "$file" ] || continue
  case "$(cat "$file")" in
    1) node=$file; break ;;
    0) echo busy; exit 1 ;;
  esac
done
[ -n "$node" ] || { echo unsupported; exit 1; }

# Only undo our own pause. EOF (app exit) and missing heartbeats release it too.
owned=0
release() {
  [ "$owned" = 1 ] || return 0
  if [ "$(cat "$node")" = 0 ]; then
    echo 1 > "$node" || return 1
  fi
  [ "$(cat "$node")" = 1 ] || return 1
  owned=0
}
trap 'release' EXIT
trap 'exit 1' HUP INT TERM
case "$node" in
  */lge-unified-nodes/charging_enable) echo ready:lge ;;
  */battery_charging_enabled) echo ready:battery ;;
  *) echo ready:charger ;;
esac
while read -r -t 75 request; do
  case "$request" in
    pause)
      if [ "$owned" = 0 ]; then
        [ "$(cat "$node")" = 1 ] || { echo busy; exit 1; }
        owned=1
        echo 0 > "$node" || { echo failed; exit 1; }
      fi
      [ "$(cat "$node")" = 0 ] || { echo failed; exit 1; }
      echo paused ;;
    allow)
      release || { echo failed; exit 1; }
      [ "$(cat "$node")" = 1 ] || { echo busy; exit 1; }
      echo ready ;;
    stop)
      release || { echo failed; exit 1; }
      echo off; exit 0 ;;
    *) exit 1 ;;
  esac
done
