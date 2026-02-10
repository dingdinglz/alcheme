"""一次性回填：将现有用户标记为已完成档案、已看过21天目标，避免老用户再次看到。"""
import sys
from pathlib import Path
from urllib.parse import quote_plus

if not Path("config.yml").exists() and Path("backend/config.yml").exists():
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from sqlalchemy import create_engine, text
from config import get_config


def main():
    config = get_config()
    db = config.database
    encoded_password = quote_plus(db.password)
    url = (
        f"mysql+pymysql://{db.user}:{encoded_password}"
        f"@{db.host}:{db.port}/{db.database}?charset=utf8mb4"
    )
    engine = create_engine(url)
    with engine.connect() as conn:
        r = conn.execute(text("UPDATE users SET has_onboarded = 1, has_seen_guide = 1"))
        conn.commit()
        print(f"Backfill ok, rows updated: {r.rowcount}")
    print("Done.")


if __name__ == "__main__":
    main()
