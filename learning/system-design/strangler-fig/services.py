"""uvicorn --factory entry points; the database path comes from DB_PATH."""
import os

from legacy import create_legacy
from orders_v2 import create_orders_v2
from shared_db import Db
from users_v2 import create_users_v2


def _db() -> Db: return Db(os.environ["DB_PATH"])
def legacy_app(): return create_legacy(_db())
def users_app(): return create_users_v2(_db())
def orders_app(): return create_orders_v2(_db())
