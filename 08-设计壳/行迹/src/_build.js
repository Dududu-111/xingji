// 生成两个 index*.html：_shell.html + _style.css + _app.js
// 用法：node src/_build.js   —— 在哪个目录执行都行
// 产物：…/行迹/index.html（白色）、index-night.html（夜间）
const fs = require("fs");
const path = require("path");

const SRC = __dirname;                     // …/行迹/src
const OUT = path.resolve(__dirname, ".."); // …/行迹

const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const shell = read("_shell.html");
const css = read("_style.css");
const js = read("_app.js");

for (const marker of ["/*@@CSS@@*/", "/*@@JS@@*/"]) {
  if (!shell.includes(marker)) {
    console.error("构建中止：_shell.html 里找不到标记 " + marker);
    process.exit(1);
  }
}

const out = shell
  .replace("/*@@CSS@@*/", () => css)
  .replace("/*@@JS@@*/", () => js)
  .replace(/\r\n/g, "\n"); // 产物统一 LF，避免每次构建都报换行改动

const withPalette = (name) =>
  out.replace("<body>", name ? '<body data-palette="' + name + '">' : "<body>");

const files = {
  "index.html": "cold",
  "index-night.html": "night",
};

for (const [file, palette] of Object.entries(files)) {
  const v = withPalette(palette);
  fs.writeFileSync(path.join(OUT, file), v, "utf8");
  console.log(file + "  " + (v.length / 1024).toFixed(1) + "KB  [" + palette + "]");
}
