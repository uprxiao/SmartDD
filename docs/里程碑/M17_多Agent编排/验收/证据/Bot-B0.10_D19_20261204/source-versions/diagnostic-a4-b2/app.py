"""Local inventory application entry point."""
import sys
from pathlib import Path

from inventory.cli import HOST, parse_args
from inventory.db import init_db
from inventory.errors import StartupError
from web.server import create_server


def main(argv=None):
    config = parse_args(argv)
    try:
        init_db(config.db_path)
    except StartupError as exc:
        messages = {
            "db_not_sqlite": "指定文件不是 SQLite 数据库",
            "schema_mismatch": "数据库结构版本不符",
        }
        message = messages.get(exc.code)
        if message is None:
            if not Path(config.db_path).parent.is_dir():
                message = "数据库所在目录不存在"
            else:
                message = exc.message
        print(message, file=sys.stderr)
        return 1

    try:
        server = create_server(config.db_path, config.port)
    except OSError as exc:
        print(f"服务启动失败：{exc}", file=sys.stderr)
        return 1

    try:
        print(f"服务已启动 http://{HOST}:{server.server_port}/", flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
