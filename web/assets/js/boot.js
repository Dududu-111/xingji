/* 只做一件事：把 html 标记成 js 可用，让 CSS 里的入场动画生效。
   独立成文件是为了让 CSP 的 script-src 'self' 能通过，不放开 inline。 */
document.documentElement.className = 'js';
