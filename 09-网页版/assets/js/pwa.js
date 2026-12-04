/* 离线可用：注册 service worker。file:// 下不注册（协议不支持），直接用本地文件即可 */
(function () {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {
      /* 注册失败不影响使用，只是没有离线缓存 */
    });
  });
})();
