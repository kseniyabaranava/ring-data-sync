"""Map a local Oura daily activity CSV to the values-only staging schema."""
import csv
from datetime import date
import os
from pathlib import Path
import sys


def map_activity(source, target):
    reader = csv.reader(source, delimiter=";", strict=True)
    names = next(reader, [])
    required = ("day", "steps", "score")
    if any(names.count(name) != 1 for name in required):
        raise ValueError("header")
    indices = [names.index(name) for name in required]
    writer = csv.writer(target, delimiter="\t", lineterminator="\n")
    writer.writerow(["day", "steps", "activity_score", "sleep_score", "readiness_score"])
    mapped = rejected = 0
    for row in reader:
        try:
            if len(row) != len(names):
                raise ValueError("columns")
            day, steps, score = (row[i] for i in indices)
            if date.fromisoformat(day).isoformat() != day or not (steps or score):
                raise ValueError("incomplete")
            for value, maximum in [(steps, 2**53 - 1), (score, 100)]:
                if value and not (value.isascii() and value.isdigit() and int(value) <= maximum):
                    raise ValueError("value")
        except ValueError:
            rejected += 1
            continue
        writer.writerow([day, steps, score, "", ""])
        mapped += 1
    return mapped, rejected


def main(args):
    import io
    try:
        source, target = map(Path, args)
        if target.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
            raise ValueError("choose a private directory")
        result = io.StringIO()
        with source.open(encoding="utf-8-sig", newline="") as stream:
            mapped, rejected = map_activity(stream, result)
        with open(target, "x", encoding="utf-8", newline="",
                         opener=lambda path, flags: os.open(path, flags, 0o600)) as output:
            output.write(result.getvalue())
    except (OSError, ValueError, csv.Error, TypeError):
        print("Check the input format and choose a new output file outside this repository.", file=sys.stderr)
        return 1
    print(f"Mapped {mapped}, rejected {rejected}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
