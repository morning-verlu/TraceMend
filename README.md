# TraceMend · 救板台

#嘉立创EDA AI生态热身赛

已经打样的板子上，要把一盏指示灯换到另一根 GPIO，排针还得保持原样。怎么知道哪段线不能动？

TraceMend 从嘉立创 EDA 专业版的原板文件中读取铜线、焊盘和过孔，计算哪些断开与跨接组合能保留其余支路。跳过一步，就能看到哪些焊盘意外连通或断开。它还会选出能区分这些结果的最少焊盘对，并列出靠通断数据分不清的遗漏。

参赛方向为工具生态赛道。项目在本机运行，无需调用模型或提供 API 密钥。

[目标验收表](docs/验收表.md) · [官方工程复现实验](docs/复现实验.md) · [16 次请求的结果](docs/ra6e2.csv) · [独立试用任务](docs/试用任务.md)

## 30 秒试用

[下载单文件 TraceMend.html](https://github.com/morning-verlu/TraceMend/raw/refs/heads/main/dist/TraceMend.html)，保存后用浏览器打开。也可下载仓库后打开 index.html。导入自己的文件时数据留在本机。

1. 第一例选择「模拟漏断」，观察 10 对焊盘中 6 对意外连通。
2. 切换「背面有旁路」，再选「模拟漏断」。点「查看误连路径」追踪过孔和底层走线，再选「漏步反查」。三种遗漏都能解释读数。
3. 选「断点受限」，点「最多允许 2 个断点并重算」，再展开「为什么至少需要 2 个断点？」。新方案保留了锁定段，代价是要接窄焊盘。
4. 真实文件可从「打开 PCB」导入单张 .epcb2，在「改接条件」中设定源、目标和约束。导出的 JSON 中 best 是原方案，replay 是当前勾选状态。

工作台可直接点选焊盘、拖动画布、切换图层、定位步骤，支持导出 JSON、当前 SVG 和打印复核单。按 1 至 4 选择回放状态，0 复位视角，F 隐藏侧栏。底层虚线按顶视方向投影。

## 当前范围

- 只读解析真实文件夹式 `.eprj3` 工程的 `pcb/*.epcb2`，保留源对象 ID、图层和坐标。
- 对低速信号的单脚改接、两脚互换，给出受约束的候选方案。保留分支，显式检查旁路。
- 原板已经断路或数据不足时停止，走线被锁定时避开该段。阻止已识别的电源、地、差分对等敏感网络。
- 在本地重算，提供可以独立复验的测试、命令行输出和交互视图。

工作范围限设计文件内的连接关系。目标由设计者指定，软件不判断更改电路功能是否合理。推演不代替实板测量、工艺审查或电气安全评估。

## 本地试用

下载仓库并解压，或执行 `git clone https://github.com/morning-verlu/TraceMend.git` 后进入 `TraceMend` 目录。使用 Node.js 20 及以上，无需安装其他依赖。每条命令都可单独运行，结果写入标准输出。

| 案例 | 命令 | 预期结果和退出码 |
| --- | --- | --- |
| A · 指示灯单脚改接 | `node cli.js demo:branch move R4.2 J2.3` | 1 断 1 接，保住排针，10 对符合目标，反查需 2 对。0 |
| B · 排针换脚 | `node cli.js demo:branch swap J2.2 J2.3` | 2 断 2 接，12 种通断状态，反查需 4 对。0 |
| C · 旁路超限 | `node cli.js demo:loop move R4.2 J2.3 --max=1` | NO_PLAN。2 |
| D · 放宽上限 | `node cli.js demo:loop move R4.2 J2.3` | 2 断 1 接，8 个操作组合只产生 4 种通断状态。0 |
| E · 误选地线 | `node cli.js demo:branch move R4.2 C1.2` | REFUSED，说明保护原因。1 |
| F · 锁定后禁接 | `node cli.js demo:locked move R4.2 J2.3 --block=U1.14` | NO_PLAN。2 |

复制以下命令复现正常路径和自动测试。

```sh
node cli.js demo:branch move R4.2 J2.3
node cli.js demo:branch swap J2.2 J2.3
node cli.js demo:loop move R4.2 J2.3
npm test
```

`move A B` 仅把 A 改归 B 所属网络，B 是网络锚点。程序可以在同一网络的其他可用焊盘跨接。`swap A B` 互换两脚所属网络。教学样本由代码生成，仅测试解析和推演，不能用来打板。

可选参数 `--max` 表示断点上限，可用 `--max=0`、`--max=1` 直至 `--max=4`，默认 2。`--keep=tap1,main1` 禁止选择列出的线段，`--block=U1.14,R4.2` 禁止用这些焊盘做跨接端点，`--margin=3` 设置额外净空，范围 0 到 1000 mil。线段 ID 和焊盘名必须存在，拼写错误会拒绝请求。

结果 JSON 的 `best.pairs` 是首选方案所有焊盘对的目标与计算值。`best.diagnostics` 包含最少检查对及遗漏解释。代码中的 1 表示通、0 表示断、? 表示未知。浏览器额外记录当前回放 `replay` 和模拟读数 `observation`。限制条件变化后请先点「重新计算」。

## 复现真实工程

`node scripts/real-board.js --fetch` 从[嘉立创公开示例](https://github.com/easyeda/easyeda-viewer/tree/7f63cd8ce207f8300eea9dc37fedff44d488d672/samples/RA6E2-eprj3)获取固定版本的索引和 4 张 PCB，核对文件摘要后保存在被 Git 忽略的 local 子目录，并运行回归。成功后双击 `local/RA6E2.html` 即可体验真实样本。之后运行 `node scripts/real-board.js` 可以离线复验。也可传入已经下载的原始工程目录。

```sh
node cli.js local/RA6E2/pcb/PCB1.epcb2 move R4.2 H2.17 --project=local/RA6E2/RA6E2.eprj3
```

试验在原始设计上提出假设变更，并不表示原板有误。两张已布线文件各做 4 项验证，另两张未布线文件应拒绝相同请求。矢量接触图与两套栅格分别重算，三者共用源文件解析及轮廓。验证范围限于软件模型，尚无实板测量。

若要重建单文件教学版，运行 `node scripts/pack.js`。生成的 `local/TraceMend.html` 应与 `dist/TraceMend.html` 完全相同。
