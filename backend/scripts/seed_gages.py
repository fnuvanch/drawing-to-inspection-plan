"""Seed the shop gage inventory. Safe to re-run; use --replace to rebuild."""

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db import SessionLocal, init_db
from app.seed import seed_gages


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed shop gage inventory")
    parser.add_argument("--replace", action="store_true", help="Delete existing gages and reseed")
    args = parser.parse_args()
    init_db()
    db = SessionLocal()
    try:
        count = seed_gages(db, replace=args.replace)
        print(f"Gage inventory count: {count}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
