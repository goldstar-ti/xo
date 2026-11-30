"""Read the app's wording from /api/text, so a test never hard-codes text the owner edits in content/text."""

import json
import urllib.request


def wording(base: str):
    """Return W(key), which looks up a dotted key such as 'app.side.bills' in the served wording.

    Args:
        base: The app's base URL.

    Returns:
        A function from a dotted key to its text.
    """
    with urllib.request.urlopen(f"{base}/api/text") as r:
        data = json.load(r)

    def W(key: str, /, **vars) -> str:
        node = data
        for part in key.split("."):
            node = node[int(part)] if isinstance(node, list) else node[part]
        out = str(node)
        for k, v in vars.items():
            out = out.replace("{" + k + "}", str(v))
        return out

    return W
