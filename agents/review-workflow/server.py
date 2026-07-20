# Minimal HTTP host exposing the Agent Framework workflow to the Node backend.
#
#   POST /invoke   { prompt, size, quality, images: [{ contentType, data(base64) }] }
#     -> { image: { data(base64), contentType },
#          review: { compliant, attempts, regenerated, issues } }
#   GET  /health
#
# The Node backend (server/) owns uploads, prompt composition, storage, and the
# public API; it calls this service for the generate->review orchestration.
from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from dotenv import load_dotenv

from review_agent import ImageInput
from workflow import WorkflowRequest, run_workflow

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("review-workflow")

# The functional @workflow instance is a singleton and does not allow concurrent
# executions, so serialize invocations across the threaded HTTP server.
_workflow_lock = threading.Lock()

MAX_IMAGES = int(os.environ.get("MAX_INPUT_IMAGES", "5"))
MAX_IMAGE_BYTES = int(os.environ.get("MAX_IMAGE_BYTES", str(10 * 1024 * 1024)))
ALLOWED_SIZES = {"1024x1024", "1024x1536", "1536x1024", "auto"}
ALLOWED_QUALITIES = {"low", "medium", "high", "auto"}


def _decode_images(raw) -> list[ImageInput]:
    if not isinstance(raw, list) or not raw:
        raise ValueError('"images" must be a non-empty array.')
    if len(raw) > MAX_IMAGES:
        raise ValueError(f"At most {MAX_IMAGES} images are allowed.")
    images: list[ImageInput] = []
    for index, item in enumerate(raw):
        if not isinstance(item, dict) or not isinstance(item.get("data"), str):
            raise ValueError(f"Image {index + 1} is missing base64 data.")
        data = base64.b64decode(item["data"], validate=True)
        if not data or len(data) > MAX_IMAGE_BYTES:
            raise ValueError(f"Image {index + 1} is empty or too large.")
        images.append(ImageInput(data=data, content_type=item.get("contentType") or "image/png"))
    return images


def _handle_invoke(body: dict) -> dict:
    prompt = body.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        raise ValueError('"prompt" is required.')
    size = body.get("size", "1024x1536")
    quality = body.get("quality", "high")
    if size not in ALLOWED_SIZES:
        raise ValueError(f'"size" must be one of {sorted(ALLOWED_SIZES)}.')
    if quality not in ALLOWED_QUALITIES:
        raise ValueError(f'"quality" must be one of {sorted(ALLOWED_QUALITIES)}.')
    images = _decode_images(body.get("images"))

    language = body.get("language")
    if language is not None and not isinstance(language, str):
        raise ValueError('"language" must be a string when provided.')

    request = WorkflowRequest(
        prompt=prompt.strip(),
        reference_images=images,
        size=size,
        quality=quality,
        language=(language.strip() or None) if isinstance(language, str) else None,
    )
    with _workflow_lock:
        result = asyncio.run(run_workflow(request))
    return {
        "image": {"data": result.image_base64, "contentType": result.content_type},
        "review": {
                "compliant": result.compliant,
            "attempts": result.attempts,
            "regenerated": result.regenerated,
                # The reason the poster was regenerated (issues from the first
                # non-compliant review); empty when nothing was ever flagged.
                "issues": [issue.model_dump() for issue in result.flagged_issues],
            },
        }


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, obj: dict) -> None:
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):  # keep logs quiet; workflow logs its own lines
        pass

    def do_GET(self):
        if self.path == "/health":
            return self._send(200, {"status": "ok"})
        return self._send(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/invoke":
            return self._send(404, {"error": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self._send(400, {"error": "Request body must be valid JSON."})
        try:
            logger.info("workflow invoke: prompt=%s...", str(body.get("prompt"))[:60])
            result = _handle_invoke(body)
            logger.info(
                "workflow done: compliant=%s attempts=%s regenerated=%s",
                result["review"]["compliant"],
                result["review"]["attempts"],
                result["review"]["regenerated"],
            )
            return self._send(200, result)
        except ValueError as exc:
            return self._send(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            logger.exception("workflow failed")
            return self._send(502, {"error": f"{type(exc).__name__}: {exc}"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "3003"))
    logger.info("Review workflow listening on http://0.0.0.0:%d (POST /invoke)", port)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
