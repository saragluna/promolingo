"""Endpoint normalization for OpenAI v1-compatible Foundry APIs."""

from urllib.parse import urlsplit, urlunsplit


def openai_v1_base_url(endpoint: str) -> str:
    """Normalize a project or images endpoint to an OpenAI v1 base URL."""

    parts = urlsplit(endpoint.strip())
    path = parts.path.rstrip("/")
    for suffix in ("/images/generations", "/images/edits"):
        if path.endswith(suffix):
            path = path[: -len(suffix)]
            break
    if not path.endswith("/openai/v1"):
        path = f"{path}/openai/v1"
    return urlunsplit((parts.scheme, parts.netloc, f"{path}/", "", ""))
