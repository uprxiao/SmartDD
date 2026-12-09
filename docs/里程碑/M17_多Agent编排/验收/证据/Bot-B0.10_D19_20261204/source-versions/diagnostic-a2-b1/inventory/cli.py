'''启动参数解析（R21）。'''

from __future__ import annotations

import argparse
from dataclasses import dataclass

HOST = '127.0.0.1'


def _port(value: str) -> int:
    try:
        port = int(value)
    except (TypeError, ValueError):
        raise argparse.ArgumentTypeError('端口必须是整数') from None
    if isinstance(value, bool) or not (1 <= port <= 65535):
        raise argparse.ArgumentTypeError('端口必须在 1..65535 之间')
    return port


@dataclass(frozen=True)
class StartupConfig:
    db_path: str
    port: int


def parse_args(argv: list[str] | None = None) -> StartupConfig:
    parser = argparse.ArgumentParser(prog='inventory')
    parser.add_argument('--db', required=True, help='SQLite 文件路径')
    parser.add_argument('--port', required=True, type=_port, help='监听端口 1..65535')
    args = parser.parse_args(argv)
    return StartupConfig(db_path=args.db, port=args.port)
