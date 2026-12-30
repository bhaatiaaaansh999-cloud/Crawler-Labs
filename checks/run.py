"""python checks/run.py build/bracelet.glb        report for one file
   python checks/run.py --all                     every file in build/, saved to build/report.json"""
import json
import sys
from pathlib import Path

from checks import inspect

args = sys.argv[1:]
files = sorted(Path("build").glob("*_*.glb")) if "--all" in args else [Path(a) for a in args]
result, failed = {}, False
for f in files:
    result[f.stem] = report = inspect(f)
    print(f"\n{f.stem}")
    for name, r in report.items():
        print(f"  {'pass' if r['ok'] else 'FAIL'}  {name:<10} {r['note']}")
        failed |= not r["ok"]
if "--all" in args:
    Path("build/report.json").write_text(json.dumps(result, indent=1))
elif failed:
    sys.exit(1)
