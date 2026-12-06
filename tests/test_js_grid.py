"""Lance les tests JavaScript de la logique de grille (Node.js) ; ignorés si Node n'est pas installé."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


def _node():
    found = shutil.which("node")
    if found:
        return found
    default = Path(r"C:\Program Files\nodejs\node.exe")
    return str(default) if default.exists() else None


def test_grid_logic_with_node():
    node = _node()
    if not node:
        pytest.skip("Node.js n'est pas installé")
    result = subprocess.run(
        [node, "--test", "tests/js/grid.test.mjs"], cwd=ROOT, capture_output=True, text=True, timeout=120,
    )
    assert result.returncode == 0, result.stdout + result.stderr
