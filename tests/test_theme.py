"""Le frontend doit rester cohérent : chaque thème listé existe, les polices embarquées aussi."""
import re
from pathlib import Path

FRONT = Path(__file__).resolve().parent.parent / "frontend"


def _layouts_js() -> str:
    return (FRONT / "layouts.js").read_text(encoding="utf-8")


def _themes() -> list[str]:
    m = re.search(r"export const THEMES = \[(.*?)\]", _layouts_js())
    assert m, "THEMES introuvable dans layouts.js"
    return re.findall(r"'([a-z0-9_-]+)'", m.group(1))


def test_every_listed_theme_has_a_stylesheet_and_a_label():
    themes = _themes()
    assert themes and themes[0] == "overflow92"
    labels = _layouts_js()
    for t in themes:
        assert (FRONT / "themes" / f"{t}.css").is_file(), f"themes/{t}.css manquant"
        assert re.search(rf"\b{t}:\s*'", labels), f"libellé manquant pour {t}"


def test_default_theme_is_valid():
    m = re.search(r"export const DEFAULT_THEME = '([a-z0-9_-]+)'", _layouts_js())
    assert m and m.group(1) in _themes()


def test_embedded_fonts_exist_with_their_licences():
    css = (FRONT / "shared" / "fonts.css").read_text(encoding="utf-8")
    files = re.findall(r"url\('/fonts/([^']+)'\)", css)
    assert len(files) == 2
    for f in files:
        assert (FRONT / "fonts" / f).is_file(), f"police manquante : {f}"
    assert (FRONT / "fonts" / "OFL-Exo2.txt").is_file()
    assert (FRONT / "fonts" / "OFL-ShareTechMono.txt").is_file()


def test_pages_load_the_theme_boot_script_and_assets_exist():
    for page in ("dashboard.html", "sessions.html", "replay.html", "analysis.html"):
        assert "/shared/theme-boot.js" in (FRONT / page).read_text(encoding="utf-8"), page
    assert (FRONT / "assets" / "logo.svg").is_file()
    assert (FRONT / "assets" / "fh6-telemetry.ico").is_file()
