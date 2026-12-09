# 本机设备报修服务

需要 Python 3.10+，仅使用标准库。以下命令从项目根目录运行，SQLite 数据保存在 `tickets.sqlite`；重启后仍可读取。服务仅允许监听 `127.0.0.1`，用于本机实验数据，无鉴权。

```sh
python3 - <<'PY'
from datetime import datetime, timezone
from repair.storage import Storage
from repair.service import RepairService
from repair.http_api import make_server

service = RepairService(Storage('tickets.sqlite'),
                        lambda: datetime.now(timezone.utc).isoformat())
server = make_server(service, port=8000)
print('Listening on http://127.0.0.1:8000', flush=True)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
PY
```

在另一个终端创建工单：

```sh
curl -i http://127.0.0.1:8000/tickets \
  -H 'Content-Type: application/json' \
  -d '{"device_id":"router-1","category":"network","description":"无法连接","priority":"P1","reporter":"小王"}'
curl http://127.0.0.1:8000/tickets
curl http://127.0.0.1:8000/reports
```

新建返回 201；同设备、类别的活跃工单合并返回 200。`GET /tickets/{id}` 读取单条工单；`POST /tickets/{id}/transition` 传入当前 `version` 和目标 `state`。状态路径为 NEW → ASSIGNED → IN_PROGRESS → AWAITING_ACCEPTANCE → CLOSED 或 REJECTED；指派另需 `assignee`，驳回另需 `reason`。

```sh
curl -i http://127.0.0.1:8000/tickets/1/transition \
  -H 'Content-Type: application/json' \
  -d '{"version":1,"state":"ASSIGNED","assignee":"技师"}'
```

使用读取结果中的当前版本；重复报修也会增加版本。错误均返回 JSON `{"error":{"code":"...","message":"..."}}`：非法请求 400、缺失路径或工单 404、不支持的方法 405（含 Allow）、旧版本冲突 409。路径严格匹配，不支持尾斜杠。写入请求必须为 UTF-8 JSON 对象，带 `Content-Type: application/json` 和 Content-Length。

运行全套作者测试（包含真实 loopback HTTP 和 SQLite 重启验证）：

```sh
python3 -m unittest discover -s tests
```

程序中也可调用 `make_server(service, port=0)` 选择空闲端口，通过 `server.server_address` 获取地址。导入模块不会启动服务；后台运行时先调用 `shutdown()`，再 `server_close()`。
