/* 一口气把目录里所有测试跑一遍，提交前跑这个就够了：

       node 测试全部.js

   规则：文件名带「测试」的 .js 都算（同步测试-*.js、搬家测试.js、视频脚本测试.js ……），
   每个单独起一个 node 进程，退出码非 0 就算挂。全都是纯 node 加桩件，不用网络、不用浏览器。
   新写的测试只要按这个命名放在根目录，自动就会被带上。 */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const HERE = __dirname;
const files = fs.readdirSync(HERE).filter(f => /测试.*\.js$/.test(f) && f !== path.basename(__filename)).sort();
if (!files.length) { console.error("一个测试都没找到"); process.exit(2); }

const failed = [];
const t0 = Date.now();
for (const f of files) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(HERE, f)], { cwd: HERE, encoding: "utf8" });
  const ms = Date.now() - t;
  const out = (r.stdout || "") + (r.stderr || "");
  const tail = out.trim().split(/\r?\n/).pop() || "";
  if (r.status === 0) console.log(`✓ ${f}  ${ms}ms  ${tail}`);
  else {
    failed.push(f);
    console.log(`✗ ${f}  ${ms}ms  退出码 ${r.status}`);
    console.log(out.trim().split(/\r?\n/).map(l => "    " + l).join("\n"));
  }
}
console.log(`\n${files.length} 个测试文件，${failed.length} 个失败，共 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
if (failed.length) console.log("失败的：" + failed.join("  "));
process.exit(failed.length ? 1 : 0);
