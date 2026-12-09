const $ = (id) => document.getElementById(id);
const stateNames = { draft: "草稿", open: "报名开放", closed: "报名已关闭" };
const registrationNames = { confirmed: "已确认", waiting: "候补中", cancelled: "已取消" };
let selected = null;
let current = null;
let editing = null;

async function request(path, method = "GET", body) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "请求失败");
  return result;
}

function feedback(message, error = false) {
  $("feedback").textContent = message;
  $("feedback").className = `notice${error ? " error" : ""}`;
  $("feedback").hidden = false;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function reload(preferred = selected) {
  const events = await request("/api/events");
  $("event-count").textContent = `${events.length} 项`;
  selected = events.some((item) => item.id === preferred) ? preferred : events[0]?.id ?? null;
  const nodes = events.map((item) => {
    const button = element("button", undefined, `event-item${item.id === selected ? " active" : ""}`);
    button.type = "button";
    button.setAttribute("aria-label", `选择活动 ${item.title}`);
    button.setAttribute("aria-pressed", String(item.id === selected));
    button.append(element("strong", item.title), element("span", `${stateNames[item.state]} · ${item.capacity} 人`));
    button.addEventListener("click", () => guard(() => reload(item.id)));
    return button;
  });
  $("event-list").replaceChildren(...nodes);
  $("empty").hidden = selected !== null;
  $("detail").hidden = selected === null;
  if (selected === null) {
    current = null;
    return;
  }
  current = await request(`/api/events/${selected}`);
  renderDetail(current);
}

function renderDetail({ event, stats, registrations }) {
  $("event-title").textContent = event.title;
  $("event-time").textContent = `${event.startsAt.replace("T", " ")} · 人数上限 ${event.capacity}`;
  $("state").textContent = stateNames[event.state];
  $("state").className = `tag ${event.state}`;
  for (const name of ["confirmed", "waiting", "remaining", "cancelled"]) {
    $(`${name}-count`).textContent = stats[name];
  }
  $("edit-event").hidden = event.state !== "draft";
  $("publish-event").hidden = event.state !== "draft";
  $("close-event").hidden = event.state !== "open";
  $("registration-help").textContent = event.state === "open" ? "满员后自动进入候补" : event.state === "closed" ? "活动已关闭，无法新增报名" : "请先发布活动";
  $("signup-button").disabled = event.state !== "open";
  $("participant").disabled = event.state !== "open";
  const rows = registrations.map((registration) => {
    const tr = element("tr");
    tr.dataset.registrationId = registration.id;
    const status = element("td");
    status.append(element("span", registrationNames[registration.status], `tag ${registration.status}`));
    const action = element("td");
    if (registration.status !== "cancelled") {
      const button = element("button", "取消报名", "secondary danger");
      button.type = "button";
      button.setAttribute("aria-label", `取消 ${registration.participant}`);
      button.addEventListener("click", () => guard(async () => {
        const result = await request(`/api/events/${event.id}/registrations/${registration.id}/cancel`, "POST");
        await reload(event.id);
        feedback(result.promotedId ? "报名已取消，最早候补已递补" : "报名已取消");
      }));
      action.append(button);
    }
    tr.append(element("td", String(registration.id)), element("td", registration.participant), status, action);
    return tr;
  });
  if (!rows.length) {
    const tr = element("tr");
    const td = element("td", "暂无报名记录", "empty-row");
    td.colSpan = 4;
    tr.append(td);
    rows.push(tr);
  }
  $("registrations").replaceChildren(...rows);
}

async function guard(action) {
  try { await action(); } catch (error) { feedback(error.message, true); }
}

function resetEditor() {
  editing = null;
  $("event-form").reset();
  $("form-title").textContent = "新建活动";
  $("save-event").textContent = "创建活动";
  $("clear-form").hidden = true;
}

$("event-form").addEventListener("submit", (event) => {
  event.preventDefault();
  guard(async () => {
    const data = { title: $("title").value, capacity: Number($("capacity").value), startsAt: $("starts-at").value };
    const wasEditing = editing !== null;
    const result = wasEditing ? await request(`/api/events/${editing}`, "PATCH", data) : await request("/api/events", "POST", data);
    resetEditor();
    await reload(result.id);
    feedback(wasEditing ? "草稿已保存" : "活动草稿已创建");
  });
});
$("edit-event").addEventListener("click", () => {
  if (!current) return;
  const event = current.event;
  editing = event.id;
  $("title").value = event.title;
  $("capacity").value = event.capacity;
  $("starts-at").value = event.startsAt;
  $("form-title").textContent = "编辑草稿";
  $("save-event").textContent = "保存草稿";
  $("clear-form").hidden = false;
  $("title").focus();
});
$("clear-form").addEventListener("click", resetEditor);
$("publish-event").addEventListener("click", () => guard(async () => {
  const event = await request(`/api/events/${selected}/publish`, "POST");
  await reload(event.id);
  feedback("活动已发布，报名已开放");
}));
$("close-event").addEventListener("click", () => guard(async () => {
  const event = await request(`/api/events/${selected}/close`, "POST");
  await reload(event.id);
  feedback("报名已关闭，历史记录仍可查看");
}));
$("signup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  guard(async () => {
    const result = await request(`/api/events/${selected}/registrations`, "POST", { participant: $("participant").value });
    $("participant").value = "";
    await reload(result.eventId);
    feedback(result.status === "confirmed" ? "报名已确认" : "活动满员，已加入候补");
  });
});

guard(() => reload());
