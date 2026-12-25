import sys
from pathlib import Path

# Ensure repo root is importable for `packages`, `ai`, and `apps.api`
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from apps.api.main import app  # noqa: E402, F401
