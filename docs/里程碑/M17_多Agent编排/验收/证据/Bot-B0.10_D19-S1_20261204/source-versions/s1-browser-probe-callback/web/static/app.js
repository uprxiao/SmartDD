(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const value = id => $(id).value;
  const setText = (id, text) => { $(id).textContent = String(text); };
  const on = (id, event, handler) => $(id).addEventListener(event, handler);
  const pages = { mat: 1, stock: 1, mv: 1 };
  const locks = { form: false, in: false, out: false };
  const ready = { form: false, in: false, out: false };
  let screen = '', epoch = 0, revision = 0, editId = null, lowOnly = false;

  function toast(message, kind = 'error') {
    $('toast').dataset.kind = kind;
    setText('toast-text', message);
    $('toast').hidden = false;
  }
  function syncButtons() {
    $('f-save').disabled = locks.form || !ready.form;
    for (const p of ['in', 'out']) $(p + '-submit').disabled = locks[p] || !ready[p];
  }
  function clearPage(p) {
    $(p + '-rows').replaceChildren();
    setText(p + '-page-info', '');
    $(p + '-prev').disabled = true;
    $(p + '-next').disabled = true;
    $(p + '-empty').hidden = true;
  }
  function option(label, id) {
    const node = document.createElement('option');
    node.value = String(id);
    node.textContent = label;
    return node;
  }
  function options(id, items, first, selected = value(id)) {
    $(id).replaceChildren(option(first, ''), ...items.map(m => option(`${m.sku} ${m.name}（库存 ${m.stock} 件）`, m.id)));
    $(id).value = String(selected);
  }
  function clearCurrent() {
    if (screen === 'materials') clearPage('mat');
    if (screen === 'stock') clearPage('stock');
    if (screen === 'movements') {
      clearPage('mv');
      options('mv-material', [], '全部');
    }
    if (screen === 'stock-in' || screen === 'stock-out') {
      const p = screen === 'stock-in' ? 'in' : 'out';
      options(p + '-material', [], '请选择');
      $(p + '-empty').hidden = true;
      ready[p] = false;
    }
    if (screen === 'material-form') {
      ready.form = false;
      setText('f-stock', '');
      $('f-stock').value = '';
    }
    if (screen === 'stats') {
      for (const id of ['st-in', 'st-out', 'st-net', 'ov-count', 'ov-stock', 'ov-low']) setText(id, '—');
      $('st-hint').hidden = true;
      $('st-stale').hidden = false;
    }
    syncButtons();
  }
  function showError(error) {
    if (error instanceof TypeError) {
      revision++;
      clearCurrent();
      toast('无法连接服务，请确认程序已启动');
    } else toast(error.message || '请求失败，请重试');
  }
  async function api(path, params, method = 'GET', body) {
    const query = new URLSearchParams();
    for (const [key, val] of Object.entries(params || {})) {
      if (val !== '' && val !== null && val !== undefined) query.set(key, String(val));
    }
    const suffix = query.toString();
    const init = { method, credentials: 'same-origin', mode: 'same-origin', redirect: 'error', headers: { Accept: 'application/json' } };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const response = await fetch('/api/' + path + (suffix ? '?' + suffix : ''), init);
    let data;
    try { data = await response.json(); }
    catch (_) { throw new Error('服务响应格式错误，请重试'); }
    if (!response.ok || data.ok !== true) {
      const info = data.error || {};
      const error = new Error(info.message || '请求失败，请重试');
      error.code = info.code;
      error.field = info.field;
      error.details = info.details || {};
      error.status = response.status;
      throw error;
    }
    return data;
  }
  async function read(work, apply, failed = clearCurrent) {
    const e = epoch, r = ++revision;
    try {
      const data = await work();
      if (e === epoch && r === revision) apply(data);
    } catch (error) {
      if (e !== epoch || r !== revision) return;
      if (!(error instanceof TypeError)) failed(error);
      showError(error);
    }
  }
  function categories(id, data, selected = value(id)) {
    $(id).replaceChildren(option('全部', ''), ...data.categories.map(c => option(c, c)));
    $(id).value = selected;
  }
  function row(values, action) {
    const tr = document.createElement('tr');
    for (const val of values) {
      const td = document.createElement('td');
      td.textContent = String(val);
      tr.append(td);
    }
    if (action) {
      const td = document.createElement('td');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => { location.hash = action.hash; });
      td.append(button);
      tr.append(td);
    }
    return tr;
  }
  function renderPage(p, data, rows, emptyText) {
    pages[p] = data.page;
    $(p + '-rows').replaceChildren(...rows);
    setText(p + '-page-info', `第 ${data.page} 页 / 共 ${data.total} 条`);
    $(p + '-prev').disabled = data.total === 0 || data.page <= 1;
    $(p + '-next').disabled = data.total === 0 || data.page >= data.total_pages;
    setText(p + '-empty', emptyText);
    $(p + '-empty').hidden = data.total !== 0;
  }
  function loadMaterials() {
    const q = value('mat-q').trim(), category = value('mat-category');
    $('mat-clear').hidden = !q && !category;
    return read(() => Promise.all([api('categories'), api('materials', { q, category, low_only: 0, page: pages.mat })]), ([cats, data]) => {
      categories('mat-category', cats, category);
      renderPage('mat', data, data.items.map(m => row([m.sku, m.name, m.category, m.stock, m.low_threshold, m.low_stock ? '低库存' : ''], { label: '编辑', hash: '#/materials/' + encodeURIComponent(m.id) + '/edit' })), q || category ? '没有符合条件的物料' : '暂无物料，请先新增物料');
    });
  }
  function loadStock() {
    const category = value('stock-category'), low = lowOnly;
    $('stock-clear').hidden = !category;
    for (const [id, selected] of [['stock-tab-all', !low], ['stock-tab-low', low]]) {
      $(id).setAttribute('aria-selected', String(selected));
      $(id).tabIndex = selected ? 0 : -1;
      $(id).classList.toggle('active', selected);
    }
    $('stock-panel').setAttribute('aria-labelledby', low ? 'stock-tab-low' : 'stock-tab-all');
    return read(() => Promise.all([api('categories'), api('materials', { category, low_only: low ? 1 : 0, page: pages.stock })]), ([cats, data]) => {
      categories('stock-category', cats, category);
      renderPage('stock', data, data.items.map(m => row([m.sku, m.name, m.category, m.stock, m.low_threshold], { label: '入库', hash: '#/stock-in?material_id=' + encodeURIComponent(m.id) })), low ? '当前没有低库存物料' : category ? '没有符合条件的物料' : '暂无物料');
    });
  }
  function clearFieldErrors() {
    for (const field of ['sku', 'name', 'category', 'low_threshold']) {
      setText('err-' + field, '');
      const input = $(field === 'low_threshold' ? 'f-threshold' : 'f-' + field);
      input.removeAttribute('aria-invalid');
    }
  }
  function loadForm(id) {
    editId = id;
    ready.form = false;
    $('material-form').reset();
    $('f-stock').value = '';
    $('f-stock-wrap').hidden = !id;
    setText('material-form-title', id ? '编辑物料' : '新增物料');
    clearFieldErrors();
    syncButtons();
    return read(() => Promise.all([api('categories'), id ? api('materials/' + id) : Promise.resolve(null)]), ([cats, result]) => {
      $('category-options').replaceChildren(...cats.categories.map(c => option(c, c)));
      if (result) {
        const m = result.material;
        $('f-sku').value = m.sku;
        $('f-name').value = m.name;
        $('f-category').value = m.category;
        $('f-threshold').value = m.low_threshold;
        $('f-stock').value = m.stock;
      }
      ready.form = true;
      syncButtons();
    });
  }
  async function saveMaterial(event) {
    event.preventDefault();
    if (locks.form || !ready.form) return;
    locks.form = true;
    syncButtons();
    clearFieldErrors();
    const e = epoch, id = editId;
    try {
      const body = { request_id: crypto.randomUUID(), sku: value('f-sku'), name: value('f-name'), category: value('f-category'), low_threshold: value('f-threshold') };
      await api(id ? 'materials/' + id : 'materials', null, id ? 'PUT' : 'POST', body);
      if (e === epoch) {
        toast('物料已保存', 'success');
        pages.mat = 1;
        location.hash = '#/materials';
      }
    } catch (error) {
      if (e === epoch) {
        const target = error.field && $('err-' + error.field);
        if (target && !(error instanceof TypeError)) {
          target.textContent = error.message;
          $(error.field === 'low_threshold' ? 'f-threshold' : 'f-' + error.field).setAttribute('aria-invalid', 'true');
        } else showError(error);
      }
    } finally {
      locks.form = false;
      syncButtons();
    }
  }
  function loadOptions(p, selected = value(p + '-material')) {
    const q = value(p + '-search').trim();
    ready[p] = false;
    syncButtons();
    return read(() => api('material-options', { q }), data => {
      options(p + '-material', data.items, '请选择', selected);
      setText(p + '-empty', '暂无物料，请先新增物料');
      $(p + '-empty').hidden = data.items.length !== 0;
      ready[p] = data.items.length !== 0;
      syncButtons();
    });
  }
  async function submitStock(event, p) {
    event.preventDefault();
    if (locks[p]) return;
    const materialId = value(p + '-material');
    if (!materialId) { toast('请选择物料'); return; }
    if (!ready[p]) return;
    locks[p] = true;
    syncButtons();
    const e = epoch;
    try {
      const result = await api(p === 'in' ? 'stock-in' : 'stock-out', null, 'POST', { request_id: crypto.randomUUID(), material_id: Number(materialId), quantity: value(p + '-qty') });
      if (e === epoch) {
        const m = result.material, quantity = result.movement.quantity;
        toast(`${p === 'in' ? '入库' : '出库'}成功：${m.sku} ${p === 'in' ? '+' : '-'}${quantity}，当前库存 ${m.stock}`, 'success');
        $(p + '-qty').value = '';
        await loadOptions(p);
      }
    } catch (error) {
      if (e === epoch) {
        if (error.status === 409 && error.code === 'insufficient_stock') toast(`库存不足：当前库存 ${error.details.available} 件，申请出库 ${error.details.requested} 件`);
        else showError(error);
      }
    } finally {
      locks[p] = false;
      syncButtons();
    }
  }
  function invalidDates(from, to) { return Boolean(from && to && from > to); }
  function loadMovements() {
    const params = { material_id: value('mv-material'), direction: value('mv-direction'), date_from: value('mv-from'), date_to: value('mv-to'), page: pages.mv };
    const filtered = Boolean(params.material_id || params.direction !== 'ALL' || params.date_from || params.date_to);
    $('mv-clear').hidden = !filtered;
    setText('mv-date-error', '');
    if (invalidDates(params.date_from, params.date_to)) {
      revision++;
      setText('mv-date-error', '起始日期不能晚于结束日期');
      clearPage('mv');
      return;
    }
    return read(() => Promise.all([api('material-options'), api('movements', params)]), ([materials, data]) => {
      options('mv-material', materials.items, '全部', params.material_id);
      renderPage('mv', data, data.items.map(m => row([m.occurred_at + ' UTC', m.sku, m.name, m.direction === 'IN' ? '入库' : '出库', m.quantity, m.stock_after])), filtered ? '没有符合条件的流水' : '暂无库存流水');
    });
  }
  function loadStats(defaultDates = false) {
    const category = value('st-category');
    const params = { category };
    if (!defaultDates) {
      params.date_from = value('st-from');
      params.date_to = value('st-to');
    }
    setText('st-date-error', '');
    if (invalidDates(params.date_from, params.date_to)) {
      revision++;
      setText('st-date-error', '起始日期不能晚于结束日期');
      $('st-stale').hidden = false;
      return;
    }
    $('st-stale').hidden = false;
    return read(() => Promise.all([api('categories'), api('stats', params), api('overview', { category })]), ([cats, stats, overview]) => {
      categories('st-category', cats, category);
      $('st-from').value = stats.date_from;
      $('st-to').value = stats.date_to;
      for (const [id, val] of [['st-in', stats.in_total], ['st-out', stats.out_total], ['st-net', stats.net], ['ov-count', overview.material_count], ['ov-stock', overview.stock_total], ['ov-low', overview.low_count]]) setText(id, val);
      setText('st-hint', '所选期间没有出入库记录');
      $('st-hint').hidden = stats.movement_count !== 0;
      $('st-stale').hidden = true;
    }, error => {
      if (error.code === 'date_invalid' || error.code === 'date_range_invalid') {
        setText('st-date-error', error.message);
      }
      $('st-stale').hidden = false;
    });
  }
  function route() {
    const raw = location.hash.slice(1), separator = raw.indexOf('?');
    const path = separator < 0 ? raw : raw.slice(0, separator);
    const params = new URLSearchParams(separator < 0 ? '' : raw.slice(separator + 1));
    const edit = /^\/materials\/([1-9]\d*)\/edit$/.exec(path);
    const routes = { '/materials': 'materials', '/materials/new': 'material-form', '/stock-in': 'stock-in', '/stock-out': 'stock-out', '/stock': 'stock', '/movements': 'movements', '/stats': 'stats' };
    const next = edit ? 'material-form' : routes[path];
    if (!next) { location.hash = '#/materials'; return; }
    epoch++;
    revision++;
    screen = next;
    document.querySelectorAll('section[data-screen]').forEach(node => { node.hidden = node.dataset.screen !== screen; });
    const nav = screen === 'material-form' ? 'materials' : screen;
    document.querySelectorAll('nav a').forEach(node => {
      const active = node.id === 'nav-' + nav;
      node.classList.toggle('active', active);
      if (active) node.setAttribute('aria-current', 'page');
      else node.removeAttribute('aria-current');
    });
    clearCurrent();
    if (screen === 'materials') loadMaterials();
    else if (screen === 'material-form') loadForm(edit ? edit[1] : null);
    else if (screen === 'stock') loadStock();
    else if (screen === 'movements') loadMovements();
    else if (screen === 'stats') loadStats(true);
    else {
      const p = screen === 'stock-in' ? 'in' : 'out';
      $(p + '-search').value = '';
      $(p + '-qty').value = '';
      const selected = p === 'in' ? params.get('material_id') || '' : '';
      loadOptions(p, selected);
    }
  }

  on('toast-close', 'click', () => { $('toast').hidden = true; });
  on('mat-new', 'click', () => { location.hash = '#/materials/new'; });
  on('f-cancel', 'click', () => { location.hash = '#/materials'; });
  on('material-form', 'submit', saveMaterial);
  const searchMaterials = () => { pages.mat = 1; loadMaterials(); };
  on('mat-search', 'click', searchMaterials);
  on('mat-q', 'input', searchMaterials);
  on('mat-category', 'change', searchMaterials);
  on('mat-q', 'keydown', event => { if (event.key === 'Enter') { event.preventDefault(); searchMaterials(); } });
  on('mat-clear', 'click', () => { $('mat-q').value = ''; $('mat-category').value = ''; searchMaterials(); });
  const searchStock = () => { pages.stock = 1; loadStock(); };
  on('stock-category', 'change', searchStock);
  on('stock-clear', 'click', () => { $('stock-category').value = ''; searchStock(); });
  for (const [id, low] of [['stock-tab-all', false], ['stock-tab-low', true]]) {
    on(id, 'click', () => { lowOnly = low; searchStock(); });
    on(id, 'keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      lowOnly = event.key === 'Home' ? false : event.key === 'End' ? true : !lowOnly;
      $(lowOnly ? 'stock-tab-low' : 'stock-tab-all').focus();
      searchStock();
    });
  }
  for (const p of ['in', 'out']) {
    on('stock-' + p + '-form', 'submit', event => submitStock(event, p));
    on(p + '-search', 'input', () => loadOptions(p));
    on(p + '-search', 'keydown', event => { if (event.key === 'Enter') { event.preventDefault(); loadOptions(p); } });
    on(p + '-reset', 'click', () => {
      $(p + '-search').value = '';
      $(p + '-qty').value = '';
      $(p + '-material').value = '';
      loadOptions(p, '');
    });
  }
  const searchMovements = () => { pages.mv = 1; loadMovements(); };
  on('mv-query', 'click', searchMovements);
  for (const id of ['mv-material', 'mv-direction', 'mv-from', 'mv-to']) on(id, 'change', searchMovements);
  on('mv-clear', 'click', () => {
    for (const id of ['mv-material', 'mv-from', 'mv-to']) $(id).value = '';
    $('mv-direction').value = 'ALL';
    searchMovements();
  });
  for (const [p, loader] of [['mat', loadMaterials], ['stock', loadStock], ['mv', loadMovements]]) {
    for (const [suffix, delta] of [['prev', -1], ['next', 1]]) on(p + '-' + suffix, 'click', () => {
      if ($(p + '-' + suffix).disabled) return;
      pages[p] = Math.max(1, pages[p] + delta);
      loader();
    });
  }
  on('st-apply', 'click', () => loadStats());
  on('st-reset', 'click', () => { $('st-category').value = ''; loadStats(true); });
  for (const id of ['st-from', 'st-to', 'st-category']) on(id, 'change', () => {
    revision++;
    $('st-stale').hidden = false;
    setText('st-date-error', invalidDates(value('st-from'), value('st-to')) ? '起始日期不能晚于结束日期' : '');
  });
  window.addEventListener('hashchange', route);
  route();
})();
