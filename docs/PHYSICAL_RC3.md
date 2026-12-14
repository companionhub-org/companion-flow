# Physical qualification — RC3 (not yet run on physical hardware)
Keep the original RC2 archive and RC3 archive separate. On macOS M1, unpack both in the same directory. Use Node >=22, Python 3, TypeScript exactly 5.8.3. Record `sw_vers`, `uname -m`, `node -v`, `npm -v`, `python3 -V`, `tsc -v`. Verify the archive checksums before modifying generated files. From the RC3 root:

```sh
shasum -a 256 -c SHA256SUMS.txt > /tmp/flow-rc3-integrity.log
npm install --ignore-scripts
export PATH="$PWD/node_modules/.bin:$PATH"
bash scripts/verify-rc.sh > /tmp/flow-rc3-regression.log 2>&1
printf '%s\n' "$?" > /tmp/flow-rc3-regression.exit
bash scripts/verify-rc3.sh ../Companion-Flow-RC2 > /tmp/flow-rc3-benchmark.json 2> /tmp/flow-rc3-benchmark.err
printf '%s\n' "$?" > /tmp/flow-rc3-benchmark.exit
node bin/flow-change.mjs audit research/change-audit/applications/inventory/audit.json > /tmp/flow-rc3-audit.json
printf '%s\n' "$?" # 2 for this seeded difference, not an infrastructure failure
node bin/flow-change.mjs verify research/change-audit/applications/inventory/audit.json /tmp/flow-rc3-audit.json
open index.html
```
Use an idle machine on power; do not run other benchmarks concurrently. Save the exact archives/hash, environment, logs, both exit codes and JSON. For Safari/Chrome/Firefox: run all 16 examples, replay, pin a baseline and compare identity then a changed version, export comparison, import/export project and trace, tamper rejection, source cap/recursive event and cancellation checks. Capture screenshots and actual status. Repeat on real HTTPS origin after approval; confirm no network execution and privacy. If a command fails, retain the logs and stop interpretation. Do not aggregate repeated test counts as distinct tests. RC1 physical M1 results do not qualify RC3; RC3 Linux results are developer-run, not independent certification.
