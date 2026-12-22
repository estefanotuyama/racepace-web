"""python -m pipeline 2026 abu-dhabi/race mexico-city/race"""

import argparse
import sys
from pathlib import Path

from .prepare import prepare
from .sources import Downloads

HERE = Path(__file__).parent


def main() -> int:
    parser = argparse.ArgumentParser(prog="pipeline", description="Prepare F1 sessions as files.")
    parser.add_argument("year", type=int)
    parser.add_argument("sessions", nargs="+", help="such as abu-dhabi/race")
    parser.add_argument("--out", type=Path, default=HERE / "out")
    asked = parser.parse_args()

    report = prepare(Downloads(HERE / ".cache"), asked.out, asked.year, asked.sessions)
    for place, checks in report.checks.items():
        print(f"\n{asked.year} {place}")
        for check in checks:
            print(f"  {'ok  ' if check.passed else 'FAIL'}  {check.name}  {check.note}".rstrip())
            for problem in check.problems[:10]:
                print(f"          {problem}")
            if len(check.problems) > 10:
                print(f"          and {len(check.problems) - 10} more")
    print()
    for name, size in report.sizes.items():
        print(f"{size / 1000:8.0f} KB  {name}")
    if not report.passed:
        print("Nothing was published.")
    return 0 if report.passed else 1


if __name__ == "__main__":
    sys.exit(main())
