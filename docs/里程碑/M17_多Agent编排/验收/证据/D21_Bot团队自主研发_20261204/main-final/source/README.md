# 本机设备报修服务

Python 3.10+，仅使用标准库，SQLite 持久化。HTTP 仅允许绑定 `127.0.0.1`；导入模块不会启动服务器。无鉴权，仅用于本机实验数据。

在项目根目录运行：

```sh
python3 -m unittest discover -s tests
```

可用以下 Python 示例启动服务器（保存为项目根目录之外或直接在 Python 中运行）：

```python
from datetime import datetime, timezone
from repair.storage import Storage
from repair.service import RepairService
from repair.http_api import make_server

service = RepairService(Storage('tickets.sqlite'),
                        lambda: datetime.now(timezone.utc).isoformat())
server = make_server(service, port=8000)  # port=0 自动分配空闲端口
print(server.server_address)
try:
    server.serve_forever()
finally:
    server.server_close()
```

另一个终端调用：

```sh
curl -i http://127.0.0.1:8000/tickets -H 'Content-Type: application/json' \
  -d '{"device_id":"pump-1","category":"mechanical","description":"漏水","priority":"P1","reporter":"Ann"}'
curl http://127.0.0.1:8000/tickets
curl http://127.0.0.1:8000/tickets/1
curl http://127.0.0.1:8000/tickets/1/transition -H 'Content-Type: application/json' \
  -d '{"version":1,"state":"ASSIGNED","assignee":"Bob"}'
curl http://127.0.0.1:8000/reports
```

新建返回 201，重复活跃报修合并返回 200。状态依次为 NEW → ASSIGNED → IN_PROGRESS → AWAITING_ACCEPTANCE → CLOSED 或 REJECTED。每次变更传当前 version；驳回时传 reason。旧版本返回 409/CONFLICT，非法输入返回 400/INVALID，缺失记录或未知路径返回 404/NOT_FOUND，不支持的方法返回 405/METHOD_NOT_ALLOWED 和 Allow 头。错误正文统一为 `{"error":{"code":"...","message":"..."}}`。

重启时使用同一 SQLite 文件即可读取原数据。报表按工单记录计数；仅 CLOSED 参与 SLA，关闭时刻等于到期时刻也算达成。
