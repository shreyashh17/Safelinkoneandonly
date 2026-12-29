#!/usr/bin/env bash
set -euo pipefail
APP=com.shreyashborikar.safelink.admin
APK="$GITHUB_WORKSPACE/admin-native/app/build/outputs/apk/release/app-release.apk"
test -f "$APK"
adb install -r "$APK"
adb logcat -c
adb shell am force-stop "$APP"
adb shell am start -W -n "$APP/.MainActivity"
sleep 8
adb shell pidof "$APP"
adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | grep "$APP"
adb shell uiautomator dump /sdcard/safelink-ui.xml
adb shell cat /sdcard/safelink-ui.xml | grep -q 'Admin Login'
adb pull /sdcard/safelink-ui.xml /tmp/safelink-ui.xml
read -r X Y < <(python3 -c 'import xml.etree.ElementTree as E,re; root=E.parse("/tmp/safelink-ui.xml"); node=next(n for n in root.iter("node") if "Admin Login" in n.attrib.get("text","")); a,b,c,d=map(int,re.findall(r"\d+",node.attrib["bounds"])); print((a+c)//2,(b+d)//2)')
adb shell input tap "$X" "$Y"
sleep 2
adb shell uiautomator dump /sdcard/safelink-ui.xml
adb shell cat /sdcard/safelink-ui.xml | grep -q 'Administrator sign in'
adb shell cat /sdcard/safelink-ui.xml | grep -q 'Sign in securely'
adb shell screencap -p /sdcard/safelink-admin-startup.png
adb pull /sdcard/safelink-admin-startup.png "$GITHUB_WORKSPACE/safelink-admin-startup.png"
adb logcat -d -b crash | tee "$GITHUB_WORKSPACE/safelink-admin-crash.log"
if grep -F "Process: $APP" "$GITHUB_WORKSPACE/safelink-admin-crash.log"; then exit 1; fi
echo "PASS: native SafeLink Admin launch, visible login, active process."
