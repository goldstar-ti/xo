"""Fail when a browser test looks for UI wording by its literal text instead of through W().

The owner edits content/text often, so a test that finds a button by "Save" breaks on the next
wording change. This check reads every wording value in content/text and flags a string literal in
tests/e2e*.py that equals one of them and sits where a test matches on text: a locator's name,
has_text, get_by_text, get_by_label, get_by_placeholder, select_option, or an expect on text, value
or an attribute. A literal the test supplies itself (it types it, fills it, or passes it as a label in
script it runs) is test data and is not flagged. Any other match that is not wording (an option's
value, say) can stay: end its line with `# wording-ok`.

Run by `make lint`. Usage: python tests/check_wording.py [ROOT]
"""

import ast
import re
import sys
from pathlib import Path

import yaml

TEXT_CALLS = {
    "get_by_text",
    "get_by_label",
    "get_by_placeholder",
    "get_by_title",
    "select_option",
    "to_have_text",
    "to_contain_text",
    "to_have_value",
    "to_have_attribute",
}
TEXT_KWARGS = {"name", "has_text", "has_not_text", "label"}


def wording_values(folder: Path) -> dict[str, str]:
    """Return every wording string in the folder, mapped to one key that holds it.

    Args:
        folder: The content/text folder.

    Returns:
        A map from text to a dotted key.
    """
    found: dict[str, str] = {}

    def walk(node, path):
        if isinstance(node, dict):
            for k, v in node.items():
                walk(v, f"{path}.{k}" if path else str(k))
        elif isinstance(node, list):
            for i, v in enumerate(node):
                walk(v, f"{path}.{i}")
        elif isinstance(node, str) and len(node.strip()) >= 2:
            found.setdefault(node.strip(), path)

    for f in sorted(folder.glob("*.yaml")):
        walk(yaml.safe_load(f.read_text()), "")
    return found


def literals(call: ast.Call) -> list[ast.Constant]:
    """Return the string literals a call matches text with.

    Args:
        call: One call in a test.

    Returns:
        The literal arguments in text positions.
    """
    name = call.func.attr if isinstance(call.func, ast.Attribute) else getattr(call.func, "id", "")
    out = []
    if name in TEXT_CALLS:
        args = call.args[1:2] if name == "to_have_attribute" else call.args[:1]
        out += [a for a in args if isinstance(a, ast.Constant) and isinstance(a.value, str)]
    for kw in call.keywords:
        if kw.arg in TEXT_KWARGS and isinstance(kw.value, ast.Constant) and isinstance(kw.value.value, str):
            out.append(kw.value)
    return out


def main(root: Path) -> int:
    """Check every browser test file and print each literal that should be a W() lookup.

    Args:
        root: The project folder.

    Returns:
        The exit status: 0 when clean, 1 when a literal was found.
    """
    words = wording_values(root / "content" / "text")
    bad = 0
    for f in sorted((root / "tests").glob("e2e*.py")):
        src = f.read_text()
        lines = src.splitlines()
        tree = ast.parse(src)
        calls = [n for n in ast.walk(tree) if isinstance(n, ast.Call)]
        texts = [lit for c in calls for lit in literals(c)]
        seen = {id(lit) for lit in texts}
        # Every other string in the file: what the test types, fills or builds itself.
        consts = [n for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, str)]
        data = [n.value for n in consts if id(n) not in seen]
        for lit in texts:
            key = words.get(lit.value.strip())
            if not key or "# wording-ok" in lines[lit.lineno - 1]:
                continue
            word = re.compile(r"(?<!\w)" + re.escape(lit.value.strip()) + r"(?!\w)")
            if any(word.search(d) for d in data):
                continue
            bad += 1
            print(f"{f.relative_to(root)}:{lit.lineno}: {lit.value!r} is wording; use W({key!r})")
    if bad:
        print(f"{bad} wording literal(s) in the browser tests.")
        print("Use W() from tests/wording.py, or end the line with # wording-ok.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else ".")))
