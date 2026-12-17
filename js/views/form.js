// =============================================================
// 表单：地点草稿（搜索/选点结果）→ 打卡 / 想去；编辑地点资料
// =============================================================

import { $, $$, esc, toast, openSheet, compressImage } from '../util.js';
import * as store from '../storage.js';
import { CATEGORIES, catById } from '../config.js';
import { openDetailSheet } from './detail.js';

// -------------------------------------------------------------
// 通用小部件
// -------------------------------------------------------------
function pillsHTML(selected) {
  return `<div class="pills">${CATEGORIES.map((c) => `
    <button type="button" class="pill ${c.id === selected ? 'on' : ''}" data-cat="${c.id}" style="--c:${c.color}">${c.icon} ${c.name}</button>`).join('')}</div>`;
}

function bindPills(root, onChange) {
  $$('.pill', root).forEach((b) => b.addEventListener('click', () => {
    $$('.pill', root).forEach((x) => x.classList.toggle('on', x === b));
    onChange(b.dataset.cat);
  }));
}

function starInputHTML() {
  return `<div class="star-input">${[1, 2, 3, 4, 5]
    .map((v) => `<button type="button" class="si" data-v="${v}">★</button>`).join('')}</div>`;
}

function bindStars(root, get, set) {
  $$('.si', root).forEach((b) => b.addEventListener('click', () => {
    set(+b.dataset.v);
    $$('.si', root).forEach((x) => x.classList.toggle('on', +x.dataset.v <= get()));
  }));
}

function fmtCoord(n) {
  return Number(n).toFixed(5);
}

// -------------------------------------------------------------
// 地点草稿面板：搜索结果 / 地图选点后的第一步
// -------------------------------------------------------------
export function openDraftSheet(draft) {
  let cat = draft.category || 'food';
  const s = openSheet(`
    <div class="sheet-grab"></div>
    <div class="sheet-head">
      <h3>${draft.manual ? '📍 在地图上新增地点' : '添加这个地点'}</h3>
      <button class="sheet-close">✕</button>
    </div>
    <div class="sheet-body">
      <label class="field"><span>名称 *</span>
        <input id="d-name" maxlength="40" placeholder="店名 / 景点名" value="${esc(draft.name || '')}">
      </label>
      <label class="field"><span>地址</span>
        <input id="d-addr" maxlength="80" placeholder="选填，可补充详细地址" value="${esc(draft.address || '')}">
      </label>
      <div class="field"><span>类型</span>${pillsHTML(cat)}</div>
      ${draft.manual ? `<p class="field-tip">位置取自当前地图中心（${fmtCoord(draft.lng)}, ${fmtCoord(draft.lat)}）</p>` : ''}
    </div>
    <div class="sheet-foot row-btns">
      <button class="btn ghost" id="d-wish">⭐ 加入想去</button>
      <button class="btn primary" id="d-checkin">📝 立即打卡</button>
    </div>`);

  bindPills(s.root, (c) => { cat = c; });

  const collect = () => ({
    name: $('#d-name', s.root).value.trim(),
    address: $('#d-addr', s.root).value.trim(),
    category: cat,
    lng: draft.lng ?? null,
    lat: draft.lat ?? null,
    sourceId: draft.sourceId || null,
    source: draft.sourceId ? 'search' : 'manual',
  });

  $('#d-wish', s.root).addEventListener('click', () => {
    const data = collect();
    if (!data.name) return toast('请先填一个名称');
    s.close();
    openWishSheet({ draft: data });
  });
  $('#d-checkin', s.root).addEventListener('click', () => {
    const data = collect();
    if (!data.name) return toast('请先填一个名称');
    s.close();
    openCheckinSheet({ draft: data });
  });
}

// -------------------------------------------------------------
// 打卡表单（新地点或已有地点）
// -------------------------------------------------------------
export async function openCheckinSheet({ spotId, draft }) {
  let spot = null;
  if (spotId) {
    spot = await store.getSpot(spotId);
    if (!spot) return toast('地点不存在，可能已被删除');
  }
  const isNew = !spot;
  let cat = spot?.category || draft?.category || 'food';
  let rating = 0;
  const photos = []; // { blob, url }
  let saving = false;

  const catInfo = spot ? catById(spot.category) : null;
  const s = openSheet(`
    <div class="sheet-grab"></div>
    <div class="sheet-head">
      <h3>${isNew ? '📝 打卡 · 新地点' : '📝 再次打卡'}</h3>
      <button class="sheet-close">✕</button>
    </div>
    <div class="sheet-body">
      ${isNew ? `
        <label class="field"><span>名称 *</span>
          <input id="c-name" maxlength="40" placeholder="店名 / 景点名" value="${esc(draft?.name || '')}">
        </label>
        <div class="field"><span>类型</span>${pillsHTML(cat)}</div>` : `
        <div class="ci-spot">
          <span class="chip" style="--c:${catInfo.color}">${catInfo.icon} ${catInfo.name}</span>
          <strong>${esc(spot.name)}</strong>
        </div>`}
      <div class="field"><span>评分 *</span>${starInputHTML()}</div>
      <label class="field"><span>评论</span>
        <textarea id="c-comment" rows="3" maxlength="500" placeholder="环境、味道、价位…写下这次的感受"></textarea>
      </label>
      <div class="field"><span>照片（选填）</span>
        <div class="photo-grid" id="c-photos"></div>
        <button type="button" class="photo-add" id="c-add-photo">📷 拍照 / 从相册选择</button>
        <input type="file" id="c-file" accept="image/*" multiple hidden>
      </div>
    </div>
    <div class="sheet-foot">
      <button class="btn primary block" id="c-save">保存打卡</button>
    </div>`);

  if (isNew) bindPills(s.root, (c) => { cat = c; });
  bindStars(s.root, () => rating, (v) => { rating = v; });

  // 照片选择（先压缩成小图，保存时才入库）
  const grid = $('#c-photos', s.root);
  const fileInput = $('#c-file', s.root);
  $('#c-add-photo', s.root).addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      try {
        const blob = await compressImage(f);
        photos.push({ blob, url: URL.createObjectURL(blob) });
      } catch (e) {
        toast('有一张照片处理失败，已跳过');
      }
    }
    renderPhotos();
  });

  function renderPhotos() {
    grid.innerHTML = photos.map((p, i) => `
      <div class="ph">
        <img src="${p.url}" alt="打卡照片">
        <button type="button" class="ph-del" data-i="${i}">✕</button>
      </div>`).join('');
    $$('.ph-del', grid).forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.i;
      URL.revokeObjectURL(photos[i].url);
      photos.splice(i, 1);
      renderPhotos();
    }));
  }

  $('#c-save', s.root).addEventListener('click', async () => {
    if (saving) return;
    const nameVal = isNew ? $('#c-name', s.root).value.trim() : spot.name;
    if (isNew && !nameVal) return toast('请填写地点名称');
    if (!rating) return toast('请先打个分（点亮 1-5 颗星）');
    saving = true;
    const btn = $('#c-save', s.root);
    btn.disabled = true;
    btn.textContent = '保存中…';
    try {
      let target = spot;
      let reused = false;
      if (isNew) {
        // 同一地点（同 POI 或同名且相距 60 米内）自动并入，不重复建档
        const dup = await store.findExistingSpot({
          sourceId: draft?.sourceId,
          name: nameVal,
          lng: draft?.lng,
          lat: draft?.lat,
        });
        if (dup) {
          target = dup;
          reused = true;
        } else {
          target = await store.saveSpot({
            name: nameVal,
            category: cat,
            lng: draft?.lng ?? null,
            lat: draft?.lat ?? null,
            address: draft?.address || '',
            sourceId: draft?.sourceId || null,
            source: draft?.sourceId ? 'search' : 'manual',
          });
        }
      }
      const photoIds = [];
      for (const p of photos) photoIds.push(await store.addPhoto(target.id, p.blob));
      await store.addCheckin({
        spotId: target.id,
        rating,
        comment: $('#c-comment', s.root).value.trim(),
        photoIds,
      });
      s.close();
      toast(reused ? `已并入「${target.name}」的打卡记录 ✅` : '打卡成功 ✅');
    } catch (e) {
      toast('保存失败：' + (e.message || '请重试'));
      saving = false;
      btn.disabled = false;
      btn.textContent = '保存打卡';
    }
  });
}

// -------------------------------------------------------------
// 想去清单表单
// -------------------------------------------------------------
export async function openWishSheet({ spotId, draft }) {
  let spot = null;
  if (spotId) {
    spot = await store.getSpot(spotId);
    if (!spot) return toast('地点不存在');
  }
  const isNew = !spot;
  let cat = spot?.category || draft?.category || 'food';

  const s = openSheet(`
    <div class="sheet-grab"></div>
    <div class="sheet-head">
      <h3>⭐ 加入想去清单</h3>
      <button class="sheet-close">✕</button>
    </div>
    <div class="sheet-body">
      ${isNew ? `
        <label class="field"><span>名称 *</span>
          <input id="w-name" maxlength="40" value="${esc(draft?.name || '')}">
        </label>
        <label class="field"><span>地址</span>
          <input id="w-addr" maxlength="80" value="${esc(draft?.address || '')}">
        </label>` : `
        <div class="ci-spot"><strong>${esc(spot.name)}</strong></div>`}
      <div class="field"><span>类型</span>${pillsHTML(cat)}</div>
      <label class="field"><span>备注（选填）</span>
        <textarea id="w-note" rows="2" maxlength="200" placeholder="为什么想去？想吃什么 / 看什么">${esc(spot?.note || '')}</textarea>
      </label>
    </div>
    <div class="sheet-foot">
      <button class="btn primary block" id="w-save">加入想去</button>
    </div>`);

  bindPills(s.root, (c) => { cat = c; });

  $('#w-save', s.root).addEventListener('click', async () => {
    const btn = $('#w-save', s.root);
    btn.disabled = true;
    try {
      const note = $('#w-note', s.root).value.trim();
      let target;
      if (isNew) {
        const name = $('#w-name', s.root).value.trim();
        if (!name) { btn.disabled = false; return toast('请填写地点名称'); }
        const dup = await store.findExistingSpot({
          sourceId: draft?.sourceId, name, lng: draft?.lng, lat: draft?.lat,
        });
        target = dup || await store.saveSpot({
          name,
          category: cat,
          lng: draft?.lng ?? null,
          lat: draft?.lat ?? null,
          address: $('#w-addr', s.root).value.trim(),
          sourceId: draft?.sourceId || null,
          source: draft?.sourceId ? 'search' : 'manual',
        });
        await store.saveSpot({ ...target, want: true, note });
      } else {
        await store.saveSpot({ ...spot, want: true, note, category: cat });
      }
      s.close();
      toast('已加入想去清单 ⭐');
    } catch (e) {
      toast('保存失败：' + (e.message || '请重试'));
      btn.disabled = false;
    }
  });
}

// -------------------------------------------------------------
// 编辑地点资料
// -------------------------------------------------------------
export function openEditSheet(spot) {
  let cat = spot.category;
  const s = openSheet(`
    <div class="sheet-grab"></div>
    <div class="sheet-head">
      <h3>✏️ 编辑地点</h3>
      <button class="sheet-close">✕</button>
    </div>
    <div class="sheet-body">
      <label class="field"><span>名称</span>
        <input id="e-name" maxlength="40" value="${esc(spot.name)}">
      </label>
      <label class="field"><span>地址</span>
        <input id="e-addr" maxlength="80" value="${esc(spot.address || '')}">
      </label>
      <div class="field"><span>类型</span>${pillsHTML(cat)}</div>
      <label class="field"><span>想去备注</span>
        <input id="e-note" maxlength="200" value="${esc(spot.note || '')}">
      </label>
    </div>
    <div class="sheet-foot">
      <button class="btn primary block" id="e-save">保存</button>
    </div>`);

  bindPills(s.root, (c) => { cat = c; });

  $('#e-save', s.root).addEventListener('click', async () => {
    const name = $('#e-name', s.root).value.trim();
    if (!name) return toast('名称不能为空');
    await store.saveSpot({
      ...spot,
      name,
      address: $('#e-addr', s.root).value.trim(),
      note: $('#e-note', s.root).value.trim(),
      category: cat,
    });
    s.close();
    toast('已保存 ✅');
    openDetailSheet(spot.id);
  });
}
