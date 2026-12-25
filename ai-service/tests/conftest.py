"""Pytest path setup so tests resolve ai-service and dataset modules cleanly."""

from __future__ import annotations

import sys
from pathlib import Path

AI_SERVICE_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = AI_SERVICE_ROOT.parent

for path in (str(AI_SERVICE_ROOT), str(PROJECT_ROOT)):
    if path not in sys.path:
        sys.path.insert(0, path)
