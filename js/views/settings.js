// =============================================================
// 设置页：高德 Key、备份导出/导入、清空数据、使用帮助
// =============================================================

import { $, esc, toast, confirmSheet } from '../util.js';
import * as store from '../storage.js';
import { APP_NAME, APP_VERSION } from '../config.js';

export async function activate() {
  const root = $('#settings-root');
  const cfg = (await store.getSetting('amap')) || {};

  root.innerHTML = `
    <h2 class="page-title">设置</h2>

    <div class="set-card">
      <h3>🗺️ 地图服务（高德）</h3>
      <p class="set-desc">免费申请：电脑打开 <b>lbs.amap.com</b> → 注册并实名 → 控制台 → 应用管理 → 创建新应用 → 添加 Key，类型选「<b>Web端(JS API)</b>」。生成后把 <b>Key</b> 和旁边的<b>安全密钥 jscode</b> 两个都复制回来，成对填到下面（缺一个地图不会显示）。</p>
      <label class="field"><span>Key *</span>
        <input id="amap-key" autocomplete="off" placeholder="粘贴高德 Key" value="${esc(cfg.key || '')}">
      </label>
      <label class="field"><span>安全密钥 jscode *</span>
        <input id="amap-jscode" autocomplete="off" placeholder="与 Key 成对显示在控制台，必须一起填" value="${esc(cfg.jscode || '')}">
      </label>
      <button class="btn primary block" id="amap-save">保存并刷新</button>
    </div>

    <div class="set-card">
      <h3>💾 数据与备份</h3>
      <p class="set-desc">所有数据（含照片）只保存在这台手机的本地存储里，不上传任何服务器。换手机、卸载 App 或清理浏览器数据前，请务必先「导出备份」。</p>
      <div class="row-btns">
        <button class="btn ghost" id="btn-export">📤 导出备份</button>
        <button class="btn ghost" id="btn-import">📥 导入备份</button>
        <button class="btn danger" id="btn-clear">🗑 清空</button>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
    </div>

    <div class="set-card">
      <h3>📱 装进 iPhone 主屏幕</h3>
      <ol class="set-steps">
        <li>用 <b>Safari</b> 打开本应用的网址</li>
        <li>点底部工具栏的「分享」按钮</li>
        <li>往上滑，选「添加到主屏幕」</li>
      </ol>
      <p class="set-desc">之后从主屏幕图标进入，就是全屏无地址栏的 App 体验，离线也能查看已保存的记录（地图和搜索需要联网）。</p>
    </div>

    <div class="set-card">
      <h3>ℹ️ 关于</h3>
      <p class="set-desc">${APP_NAME} v${APP_VERSION} · 一个人的探店打卡地图<br>景点 🏞️ / 美食 🍜 / 酒馆 🍺 · 数据仅存本机</p>
    </div>`;

  // 高德 Key
  $('#amap-save', root).addEventListener('click', async () => {
    const key = $('#amap-key', root).value.trim();
    const jscode = $('#amap-jscode', root).value.trim();
    if (!key) return toast('请先填写 Key');
    await store.setSetting('amap', { key, jscode });
    toast('已保存，正在刷新…');
    setTimeout(() => location.reload(), 900);
  });

  // 导出
  $('#btn-export', root).addEventListener('click', async () => {
    try {
      const data = await store.exportAll();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `足迹打卡备份-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('备份文件已生成 📤');
    } catch (e) {
      toast('导出失败：' + (e.message || '请重试'));
    }
  });

  // 导入
  const fileInput = $('#import-file', root);
  $('#btn-import', root).addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const ok = await confirmSheet(
        '导入会覆盖当前设备上的全部数据（地点、记录、照片和设置），确定继续？',
        { danger: true, okText: '覆盖导入' },
      );
      if (!ok) return;
      await store.importAll(data);
      toast('导入完成 ✅');
    } catch (e) {
      toast('导入失败：' + (e.message || '文件格式不正确'));
    }
  });

  // 清空
  $('#btn-clear', root).addEventListener('click', async () => {
    const ok = await confirmSheet(
      '确定清空全部数据吗？地点、打卡记录、照片都会被删除，且无法恢复！',
      { danger: true, okText: '全部清空' },
    );
    if (!ok) return;
    await store.clearAllData();
    toast('已清空');
    activate();
  });
}
