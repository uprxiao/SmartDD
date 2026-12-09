"use strict";
const node_fs = require("node:fs");
const Database = require("better-sqlite3");
const node_path = require("node:path");
function sameGateBinding(stored, current) {
  if (typeof stored !== "string") return false;
  const stable = (text) => {
    try {
      return JSON.stringify(JSON.parse(text), (key, value2) => key === "dev" ? void 0 : value2);
    } catch {
      return null;
    }
  };
  const value = stable(stored);
  return value !== null && value === stable(current);
}
const schema = "CREATE TABLE database_access_identity (id INTEGER PRIMARY KEY CHECK(id=1), binding TEXT NOT NULL)";
const busy = (error) => ["SQLITE_BUSY", "SQLITE_LOCKED"].includes(error.code ?? "");
async function acquireBusinessHostOwnership(rootInput, options = {}) {
  node_fs.mkdirSync(rootInput, { recursive: true, mode: 448 });
  const lease = await acquireGate(rootInput, ".business-host-owner.sqlite", "maintenance", "该数据目录已有运行中的 WillYou 宿主，未启动新的业务宿主", options);
  return { root: lease.root, binding: lease.binding, assertHeld: () => lease.assertHeld(), release: () => lease.release() };
}
async function acquireGate(rootInput, fileName, mode, busyMessage, options) {
  const root = node_fs.realpathSync(rootInput), rootStat = node_fs.lstatSync(root), file = node_path.join(root, fileName);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error("数据库协调根无效");
  try {
    const fd = node_fs.openSync(file, node_fs.constants.O_CREAT | node_fs.constants.O_EXCL | node_fs.constants.O_WRONLY | node_fs.constants.O_NOFOLLOW, 384);
    node_fs.closeSync(fd);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const identity = node_fs.lstatSync(file), binding = JSON.stringify({ schema: 1, root: { path: root, dev: rootStat.dev, ino: rootStat.ino }, gate: { dev: identity.dev, ino: identity.ino } });
  const check = () => {
    const current = node_fs.lstatSync(file), directory = node_fs.lstatSync(root);
    if (!current.isFile() || current.isSymbolicLink() || current.nlink !== 1 || current.dev !== identity.dev || current.ino !== identity.ino || directory.dev !== rootStat.dev || directory.ino !== rootStat.ino || node_fs.realpathSync(root) !== root) throw new Error("数据库协调门闩身份已变化");
    for (const suffix of ["-journal", "-wal", "-shm"]) try {
      const side = node_fs.lstatSync(file + suffix);
      if (!side.isFile() || side.isSymbolicLink() || side.nlink !== 1) throw new Error("数据库协调旁文件身份无效");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  };
  check();
  const timeout = options.timeoutMs ?? 3e3;
  if (!Number.isFinite(timeout) || timeout < 1 || timeout > 6e4) throw new Error("数据库协调时间预算无效");
  const deadline = performance.now() + timeout, connection = new Database(file, { fileMustExist: true, timeout: 0 });
  let released = false;
  const cancel = () => {
    if (options.signal?.aborted) throw new Error("数据库协调等待已取消");
  };
  const verify = () => {
    if (connection.pragma("journal_mode", { simple: true }) !== "delete") throw new Error("数据库协调模式无效");
    const tables = connection.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all();
    if (tables.length !== 1 || tables[0].sql !== schema || tables[0].name !== "database_access_identity" || connection.pragma("application_id", { simple: true }) !== 1465470028 || connection.pragma("user_version", { simple: true }) !== 1) throw new Error("数据库协调格式无法核验");
    const rows = connection.prepare("SELECT id,binding FROM database_access_identity").all();
    if (rows.length !== 1 || rows[0].id !== 1 || !sameGateBinding(rows[0].binding, binding)) throw new Error("数据库协调归属无法核验");
  };
  try {
    for (; ; ) {
      cancel();
      check();
      try {
        const tables = connection.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
        if (!tables.length) {
          connection.exec("BEGIN EXCLUSIVE");
          const fresh = connection.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
          if (!fresh.length) {
            if (connection.pragma("application_id", { simple: true }) !== 0 || connection.pragma("user_version", { simple: true }) !== 0) throw new Error("数据库协调初始化身份未知");
            connection.exec(schema);
            connection.prepare("INSERT INTO database_access_identity VALUES(1,?)").run(binding);
            connection.pragma("application_id=1465470028");
            connection.pragma("user_version=1");
          }
          verify();
          connection.exec("COMMIT");
        }
        connection.exec(mode === "maintenance" ? "BEGIN EXCLUSIVE" : "BEGIN");
        verify();
        check();
        cancel();
        return { root, mode, binding, assertHeld() {
          if (released || !connection.open || !connection.inTransaction) throw new Error("数据库协调占用已释放");
          check();
          verify();
        }, release() {
          if (released) return;
          released = true;
          try {
            if (connection.inTransaction) connection.exec("ROLLBACK");
          } finally {
            connection.close();
          }
        } };
      } catch (error) {
        if (connection.inTransaction) connection.exec("ROLLBACK");
        if (!busy(error)) throw error;
        cancel();
        if (performance.now() >= deadline) throw new Error(busyMessage);
        await new Promise((done) => setTimeout(done, Math.min(20, Math.max(1, deadline - performance.now()))));
      }
    }
  } catch (error) {
    connection.close();
    throw error;
  }
}
const data = process.argv[2];
if (!data.startsWith("/private/tmp/willyou-dev64-owner-") || !data.endsWith("/data") || node_fs.realpathSync(data) !== data) throw Error("private root identity");
void (async () => {
  const lease = await acquireBusinessHostOwnership(data, { timeoutMs: 180 });
  try {
    lease.assertHeld();
    process.stdout.write(JSON.stringify({ state: "acquired", root: lease.root, binding: lease.binding, pid: process.pid }) + "\n");
  } finally {
    lease.release();
  }
})().catch((error) => {
  process.stdout.write(JSON.stringify({ state: "blocked", message: String(error?.message), pid: process.pid }) + "\n");
  process.exitCode = 3;
});
