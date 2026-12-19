import './comments.js';
import { loadSnapshot } from './data.js';
import { mount } from './dashboard.js';

const main = document.querySelector('main');
const loading = document.getElementById('loading');
const label = document.getElementById('loadingText');
const retry = document.getElementById('retry');

retry.onclick = () => location.reload();
try {
  const snapshot = await loadSnapshot((done, count) => {
    if (!retry.hidden) return;
    label.textContent = '正在载入小时挂单… ' + done + ' / ' + count;
  });
  loading.hidden = true;
  main.hidden = false;
  mount(snapshot);
} catch (error) {
  main.hidden = true;
  loading.hidden = false;
  label.textContent = '小时数据暂未加载完整，请稍后重试。';
  retry.hidden = false;
  console.error('Hourly snapshot unavailable', error);
}
