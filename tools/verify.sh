#!/usr/bin/env bash
# Numeric + syntax + UI unit checks for index.html (the options guide)
set -e
cd "$(dirname "$0")/.."
sed -n '/P-CORE-START/,/P-CORE-END/p' index.html > /tmp/pcore-check.js
cat /tmp/pcore-check.js tools/assert-core.js > /tmp/pcore-run.js
node /tmp/pcore-run.js
# concatenate both <script> blocks, syntax-check, then trim the boot section for UI tests
awk '/<script>/{f=1;next}/<\/script>/{f=0}f' index.html > /tmp/ui-full.js
node --check /tmp/ui-full.js && echo "JS SYNTAX OK"
sed '/---------- boot/,$d' /tmp/ui-full.js > /tmp/ui-trim.js
node tools/test-ui.js
echo "VERIFY OK"
