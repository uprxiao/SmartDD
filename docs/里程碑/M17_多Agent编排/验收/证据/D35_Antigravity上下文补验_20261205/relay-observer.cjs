var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/main/core/agent/drivers/gemini-response-relay.ts
var import_node_crypto = require("node:crypto");
var import_node_events = require("node:events");
var http = __toESM(require("node:http"));
var https = __toESM(require("node:https"));
var import_node_net = require("node:net");
var import_promises = require("node:stream/promises");
var import_node_string_decoder = require("node:string_decoder");
var import_node_zlib = require("node:zlib");

// src/main/core/agent/driver.ts
var DriverError = class extends Error {
  constructor(code, message, nativeCode) {
    super(message);
    this.code = code;
    this.nativeCode = nativeCode;
  }
};

// src/main/core/agent/drivers/gemini-response-relay.ts
var host = "127.0.0.1";
var hopHeaders = ["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"];
var decoders = /* @__PURE__ */ new Map([
  ["gzip", import_node_zlib.createGunzip],
  ["deflate", import_node_zlib.createInflate],
  ["br", import_node_zlib.createBrotliDecompress],
  ["zstd", import_node_zlib.createZstdDecompress]
]);
function forwardedHeaders(incoming) {
  const headers = { ...incoming };
  for (const name of headers.connection?.toLowerCase().split(",") ?? [])
    delete headers[name.trim()];
  for (const name of hopHeaders)
    delete headers[name];
  return headers;
}
function normalizeDataLine(line) {
  if (!line.startsWith("data:"))
    return line;
  const payload = line.slice("data:".length);
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return line;
  }
  const headers = event?.sdkHttpResponse?.headers;
  if (!headers || typeof headers !== "object" || Array.isArray(headers))
    return line;
  const names = Object.keys(headers).filter((name) => typeof headers[name] === "string");
  if (!names.length)
    return line;
  for (const name of names)
    headers[name] = [headers[name]];
  return `data: ${JSON.stringify(event)}${line.endsWith("\r") ? "\r" : ""}`;
}
async function* normalizeStream(source) {
  const decoder = new import_node_string_decoder.StringDecoder("utf8");
  let pending = "";
  for await (const chunk of source) {
    const lines = (pending + decoder.write(chunk)).split("\n");
    pending = lines.pop();
    for (const line of lines)
      yield `${normalizeDataLine(line)}
`;
  }
  pending += decoder.end();
  if (pending)
    yield normalizeDataLine(pending);
}
async function forwardResponse(upstream, downstream, target, prefix, route) {
  const status = upstream.statusCode ?? 502;
  const headers = forwardedHeaders(upstream.headers);
  if (headers.location && status >= 300 && status < 400) {
    const location = new URL(headers.location, target);
    delete headers.location;
    if (location.origin === target.origin && location.pathname.startsWith(`${prefix}/`)) {
      headers.location = route + location.pathname.slice(prefix.length + 1) + location.search;
    }
  }
  const media = headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
  const encoding = headers["content-encoding"]?.trim().toLowerCase();
  const decode = decoders.get(encoding ?? "");
  if (status >= 200 && status < 300 && media === "text/event-stream" && (!encoding || encoding === "identity" || decode)) {
    delete headers["content-length"];
    delete headers["content-encoding"];
    downstream.writeHead(status, headers).flushHeaders();
    if (decode)
      await (0, import_promises.pipeline)(upstream, decode(), normalizeStream, downstream);
    else
      await (0, import_promises.pipeline)(upstream, normalizeStream, downstream);
  } else {
    downstream.writeHead(status, headers);
    await (0, import_promises.pipeline)(upstream, downstream);
  }
}
// D34 observer: metadata only, no original request/response body or headers stored.
const d34Rows = [];
const d34Role = process.env.D35_ROLE || "D35-AGY-ROLE";
const d34Contract = process.env.D35_CONTRACT || "D35-AGY-CONTRACT";
const d34Warm = "D35-WARM-";
const d34Assess = "D35-ASSESS-";
const D35_APPEND = JSON.parse(require("node:fs").readFileSync(process.env.D35_APPEND_MAP,"utf8"));
const D35_PROGRESS=process.env.D35_OBSERVER_PROGRESS;
function d35Progress(){if(D35_PROGRESS)require("node:fs").writeFileSync(D35_PROGRESS,JSON.stringify(d34Rows,null,2));}
const d34Sha = b => require("node:crypto").createHash("sha256").update(b).digest("hex");
function d34Inspect(body) {
  const walk = o => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) { for (const v of o) walk(v); return; }
    for (const [k,v] of Object.entries(o)) {
      if (/^system_?instruction$/i.test(k)) systemFields.push(v);
      if (k === "contents" && Array.isArray(v)) conversations.push(v);
      if (v && typeof v === "object") walk(v);
    }
  };
  const systemFields = [], conversations = [];
  try {
    const object = JSON.parse(body.toString("utf8")); walk(object);
    const system = JSON.stringify(systemFields), conversation = JSON.stringify(conversations);
    const strings=[]; const grab=o=>{if(typeof o==="string")strings.push(o);else if(Array.isArray(o))o.forEach(grab);else if(o&&typeof o==="object")Object.values(o).forEach(grab);};grab(systemFields);
    const rawSystem=strings.join("\n");
    const exactAppends=Object.fromEntries(Object.entries(D35_APPEND).map(([key,value])=>[key,rawSystem.includes(value)]));
    return {parseOk:true, bodyBytes:body.length, bodySha256:d34Sha(body),
      systemFieldCount:systemFields.length,systemSha256:d34Sha(system),exactAppends,
      roleInSystem:system.includes(d34Role),contractInSystem:system.includes(d34Contract),
      roleInConversation:conversation.includes(d34Role),contractInConversation:conversation.includes(d34Contract),
      warmInConversation:conversation.includes(d34Warm),assessmentInConversation:conversation.includes(d34Assess),
      conversationChars:conversation.length, contentsCount:conversations.reduce((n,a)=>n+a.length,0)};
  } catch { return {parseOk:false,bodyBytes:body.length,bodySha256:d34Sha(body)}; }
}
async function startGeminiResponseRelay(endpoint, env) {
  const base = new URL(endpoint);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.hash) {
    throw new DriverError("REJECTED", "Gemini \u670D\u52A1\u5730\u5740\u65E0\u6548");
  }
  const prefix = base.pathname.replace(/\/$/, "");
  const route = `/${(0, import_node_crypto.randomUUID)()}/`;
  const transport = base.protocol === "https:" ? https : http;
  const local = base.hostname === "localhost" || base.hostname === "[::1]" || (0, import_node_net.isIP)(base.hostname) === 4 && base.hostname.startsWith("127.");
  const proxyEnv = local || process.env.D35_DIRECT==="1" ? {} : {
    HTTP_PROXY: env.HTTP_PROXY || env.http_proxy,
    HTTPS_PROXY: env.HTTPS_PROXY || env.https_proxy,
    NO_PROXY: env.NO_PROXY || env.no_proxy
  };
  const agentOptions = { keepAlive: true, maxSockets: 4, proxyEnv };
  const agent = new transport.Agent(agentOptions);
  let last = { count: 0, credentialMatched: null, httpStatus: null };
  const expected = env.GEMINI_API_KEY;
  const server = http.createServer((req, res) => {
    if (!req.url?.startsWith(route)) {
      res.writeHead(404).end();
      return;
    }
    const incoming = new URL(req.url, `http://${host}`);
    if (!incoming.pathname.startsWith(route)) {
      res.writeHead(404).end();
      return;
    }
    const target = new URL(base);
    target.pathname = prefix + incoming.pathname.slice(route.length - 1);
    for (const name of incoming.searchParams.keys())
      target.searchParams.delete(name);
    for (const [name, value] of incoming.searchParams)
      target.searchParams.append(name, value);
    const generation = /:\s*(?:streamGenerateContent|generateContent)$/.test(incoming.pathname);
    const count = generation ? last.count + 1 : 0;
    if (generation) {
      const provided = [req.headers["x-goog-api-key"], ...incoming.searchParams.getAll("key")].filter((v) => v !== void 0);
      const matched = expected ? provided.length > 0 && provided.every((v) => typeof v === "string" && v === expected) : null;
      last = { count, credentialMatched: matched, httpStatus: null };
      if (matched === false) {
        last.httpStatus = 401;
        res.writeHead(401, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: 401, status: "UNAUTHENTICATED", message: "WillYou: configured Gemini credential did not match the native request" } }));
        return;
      }
    }
    let observation;
    if (generation) {
      observation = {seq:count,at:new Date().toISOString(),forwarded:false,httpStatus:null};
      d34Rows.push(observation);
      const match=incoming.pathname.match(/models\/([^/:]+):(streamGenerateContent|generateContent)$/);
      if(match){observation.modelPath=match[1];observation.method=match[2];}
      d35Progress();
      const cap=Number(env.D34_MAX_GENERATIONS || "9");
      if (count>cap) {
        observation.localLimit=true; observation.httpStatus=429;
        last.httpStatus=429;
        req.resume();
        res.writeHead(429,{"content-type":"application/json"}).end(JSON.stringify({error:{code:429,status:"RESOURCE_EXHAUSTED",message:"D34 isolated experiment request limit"}})); return;
      }
      const chunks = []; let len = 0, oversized = false;
      req.on("data",chunk=>{len+=chunk.length;if(len<=1024*1024)chunks.push(chunk);else oversized=true;});
      req.on("end",()=>{Object.assign(observation,oversized?{parseOk:false,limit:true,bodyBytes:len}:d34Inspect(Buffer.concat(chunks)));chunks.length=0;d35Progress();});
      observation.forwarded=true;
    }
    const headers = forwardedHeaders(req.headers);
    delete headers.host;
    const request = transport.request(target, { method: req.method, headers, agent }, (upstream) => {
      if (generation && last.count === count)
        last.httpStatus = upstream.statusCode ?? 502;
      if(observation){observation.httpStatus=upstream.statusCode ?? 502;d35Progress();upstream.once("end",()=>{observation.responseFinished=true;d35Progress();});}
      void forwardResponse(upstream, res, target, prefix, route).catch(() => {
        upstream.destroy();
        res.destroy();
      });
    });
    request.once("error", (error) => {
      if (generation && last.count === count)
        last.httpStatus = 502;
      if(observation){observation.httpStatus=502;observation.transportErrorCode=String(error?.code||error?.name||"unknown");d35Progress();}
      if (!res.headersSent)
        res.writeHead(502).end("Gemini service connection failed");
      else
        res.destroy();
    });
    req.once("error", () => request.destroy());
    res.once("close", () => {
      if (!res.writableFinished)
        request.destroy();
    });
    req.pipe(request);
  });
  const close = () => {
    server.close();
    server.closeAllConnections();
    agent.destroy();
  };
  try {
    server.listen(0, host);
    await (0, import_node_events.once)(server, "listening");
    server.unref();
    const { port } = server.address();
    return { endpoint: `http://${host}:${port}${route}`, close, diagnostics: () => ({ ...last, observations:d34Rows.map(x=>({...x})) }) };
  } catch (error) {
    close();
    throw error;
  }
}

// ../../../../../private/tmp/willyou-d19-stock-e5vUJm/harness/relay-entry.ts
var import_node_readline = require("node:readline");
async function main() {
  const r = await startGeminiResponseRelay(process.env.D34_GEMINI_ENDPOINT, process.env);
  console.log(JSON.stringify({ ready: true, endpoint: r.endpoint }));
  const rl = (0, import_node_readline.createInterface)({ input: process.stdin });
  for await (const line of rl) {
    if (line === "diag")
      console.log(JSON.stringify({ diagnostics: r.diagnostics() }));
    if (line === "close") {
      r.close();
      break;
    }
  }
  r.close();
  rl.close();
}
main().catch((e) => {
  console.error("relay_start_failed", e?.name);
  process.exitCode = 1;
});
