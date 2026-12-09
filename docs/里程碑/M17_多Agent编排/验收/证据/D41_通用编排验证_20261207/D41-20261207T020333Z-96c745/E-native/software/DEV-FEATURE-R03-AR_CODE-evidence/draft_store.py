"""Save a draft to a caller-authorized local path with an existing parent."""

import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import BinaryIO

__all__ = ["read_draft", "save_draft"]


def _target(path: str | Path) -> Path:
    if not isinstance(path, (str, Path)):
        raise TypeError("path must be a str or pathlib.Path")
    return Path(path)


def read_draft(path: str | Path) -> str | None:
    target = _target(path)
    try:
        data = target.read_bytes()
    except FileNotFoundError:
        return None
    return data.decode("utf-8", "surrogatepass")


def _write_payload(stream: BinaryIO, payload: bytes) -> None:
    if stream.write(payload) != len(payload):
        raise OSError("incomplete draft write")


def _commit_temp(temp_path: Path, target_path: Path) -> None:
    os.replace(temp_path, target_path)


def save_draft(path: str | Path, content: str) -> None:
    if not isinstance(content, str):
        raise TypeError("content must be a str")
    target = _target(path)
    payload = content.encode("utf-8", "surrogatepass")
    temp_path = None
    committed = False
    try:
        stream = NamedTemporaryFile(
            mode="wb", dir=target.parent, prefix="." + target.name + ".",
            suffix=".tmp", delete=False,
        )
        temp_path = Path(stream.name)
        with stream:
            _write_payload(stream, payload)
        _commit_temp(temp_path, target)
        committed = True
    finally:
        if temp_path is not None and not committed:
            # Unlink only this attempt's file; surface cleanup errors as-is.
            temp_path.unlink(missing_ok=True)
