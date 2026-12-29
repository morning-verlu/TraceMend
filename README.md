# TraceMend · 救板台

#嘉立创EDA AI生态热身赛　·　工具生态赛道

**板子已经打样，指示灯要换 GPIO，排针还得保持原样。断开哪段铜线？漏看一条背面旁路，会把哪两根信号连起来？**

[下载离线工作台](https://github.com/morning-verlu/TraceMend/raw/refs/heads/main/dist/TraceMend.html)　[试用任务](docs/试用任务.md)　[目标验收表](docs/验收表.md)　[跨工程验证](docs/跨工程验证.md)

![由命令行直接生成的指示灯改接方案。从 R4.2 改接到 J2.3 所在网络，原来的排针支路仍保持连通。](docs/preview.svg)

只读打开嘉立创 EDA 专业版 PCB。给出目标焊盘，或导入改版后的原理图网表。TraceMend 从焊盘、铜线、过孔重建局部连接，寻找满足限制的断点和跨接组合，逐对复算，再帮你查漏做了哪一步。全部在本机运行，无需账号、模型或密钥。

## 先试一个故意做错的例子

将单文件 HTML 保存到本机，用浏览器打开。下载整个仓库后也可以直接打开 `index.html`。

1. 从左上角切换到 **02　背面有旁路**，选「模拟漏断」。10 对焊盘只剩 4 对符合要求。
2. 点「查看误连路径」。跟着高亮走线，看信号怎样经过跨接、两个过孔和背面走线，回到原来的网络。
3. 点「漏步反查」。3 种漏法会产生完全相同的通断结果。根据这次模拟的操作记录，先选「×1 漏做」，再选「×2 已做」，就只剩一种解释。删除其中一条确认，其他解释重新出现。
4. 换到 **06　双支路换脚**。4 个断点加 4 条跨接，共 256 种操作组合。漏掉第一处断点，有 66 种组合与读数相符。展开列表可逐项查看。

| 你想检查什么 | 在工作台怎样做 |
| --- | --- |
| 改接后还有哪些原始支路 | 选 01，切换「原板」与「改接后」。点「逐对核对」中的焊盘对追踪铜路 |
| 这段线动不了怎么办 | 点步骤正文，保留这段走线并重算。跨接步骤可指定禁接焊盘。点「撤销上次」恢复 |
| 为什么至少需要两处断点 | 选 04，放宽断点上限后展开步骤下方的独立路径证明 |
| 怎样导入设计变更 | 选 05 查看两脚交换。自己的工程从「打开 PCB」分别指定原版和新版网表 |
| 怎么给同事复查 | 导出 JSON 记录、当前视图 SVG 或打印复核单。分享前检查坐标、网络名及器件位号 |

拖动平移，滚轮缩放，点焊盘可改目标。密集区域可一键放大，点击比例数字恢复。按 1 至 4 切换回放，0 适应画布，F 收起侧栏，? 查看帮助。底层虚线按顶视投影。

## 能验证到哪一步

| 数据 | 在指定输入下得到的结果 | 可复算证据 |
| --- | --- | --- |
| 嘉立创公开 RA6E2 的 4 张 PCB | 已布线两版共 8 项假设变更、104 种操作组合。另两张未布线文件的 8 次请求被拒绝 | [实验说明](docs/复现实验.md) · [结果](docs/ra6e2.csv) |
| 5 个社区仓库的 7 张 PCB | 7 项假设变更、352 种操作组合。3 份原版网表和 3 份飞针文件另作对照 | [输入来源](scripts/boards.json) · [结果](docs/community.csv) |
| 同一批社区案例的穷举对照 | 枚举 4,452 组候选断点，最少断点下的全部可行集合和首选得分与搜索结果一致 | [对照算法](scripts/baseline.js) · [分项记录](docs/baseline.json) |

合计 456 个完整或漏步组合，矢量接触图与 1 mil、0.5 mil 栅格逐对一致。15 个完整组合符合目标，441 个遗漏组合均不符合。三种计算共用解析器和原始轮廓。上述数字是固定样本的回归结果，未估计对任意工程的支持率。

**边界**　仅推演两组已确认低速信号的理想连接关系。敏感网络、原板开路、无法唯一解释的输入会触发保护，仍须设计者确认信号用途。候选仅来自满足条件的外层直线。未验证相邻覆铜、装配、阻焊、线长可行性、电气兼容或实物返修。请勿据图直接操作。

## 运行命令行与自动测试

需要 Node.js 20 或以上版本。无需安装第三方库。

```sh
git clone https://github.com/morning-verlu/TraceMend.git
cd TraceMend
npm test
node cli.js demo:branch move R4.2 J2.3
node cli.js demo:fork swap R4.2 J2.3 --max=4
node cli.js demo:branch move R4.2 J2.3 --format=svg > review.svg
```

默认输出 JSON。退出码 0 表示模型吻合或原始文件匹配，1 表示输入被拒绝或原始文件不符，2 表示在当前限制内没有方案。仅规划成功时 `--format=svg` 才输出首选方案图，调用方应先检查退出码。

| 案例 | 命令 | 预期 |
| --- | --- | --- |
| A · 单脚改接 | `node cli.js demo:branch move R4.2 J2.3` | 1 断 1 接，10 对符合，反查需 2 对 |
| B · 排针互换 | `node cli.js demo:branch swap J2.2 J2.3` | 2 断 2 接，12 种通断状态 |
| C · 旁路超限 | `node cli.js demo:loop move R4.2 J2.3 --max=1` | NO_PLAN |
| D · 放宽上限 | `node cli.js demo:loop move R4.2 J2.3` | 2 断 1 接，8 种组合产生 4 种通断状态 |
| E · 误选地线 | `node cli.js demo:branch move R4.2 C1.2` | REFUSED |
| F · 锁定后禁接 | `node cli.js demo:locked move R4.2 J2.3 --block=U1.14` | NO_PLAN |
| G · 原始网表对照 | `node cli.js demo:branch audit --enet=examples/before.enet` | CROSS_CHECK_MATCH，25 / 25 |
| H · 自动识别新版目标 | `node cli.js demo:branch eco examples/swap.enet --enet=examples/before.enet` | MODEL_MATCH，识别 J2.2 与 J2.3 互换 |
| I · 把新版当原版 | `node cli.js demo:branch audit --enet=examples/move.enet` | MISMATCH |
| J · 受两条分支约束的换脚 | `node cli.js demo:fork swap R4.2 J2.3 --max=4` | 4 断 4 接，89 种通断状态，最少检查 8 对 |

- `move A B` 仅将 A 归入 B 的网络，实际跨接可选该网络其他可用焊盘。`swap A B` 互换两脚所属网络。教学板由代码生成，仅供推演。
- 用实际 `pcb/*.epcb2` 替代 `demo:branch`。`--project=工程名.eprj3` 核对索引。`--enet=原版.enet` 和 `--probe=FlyingProbeTesting.json` 可一起核对。使用 `eco 新版.enet` 仅推断一次单脚改接或两脚互换。
- `--max=0` 至 `--max=4` 指定断点上限，默认 2。`--keep=tap1,main1` 保护线段，`--block=U1.14,R4.2` 禁接焊盘，`--margin=3` 指定额外净空，范围 0 至 1000 mil。
- `best.pairs` 保存首选方案的全部焊盘对。`best.diagnostics` 给出检查对和遗漏解释。浏览器的 `replay` 保留当前实际勾选状态，`observation` 保存读数与另行确认的步骤，`evidence` 保存当前选中的铜路证据。1 表示通、0 表示断、? 表示未知。

## 复现公开工程

```sh
node scripts/real-board.js --fetch
node scripts/community.js --fetch
node scripts/baseline.js
```

前两条命令从固定版本读取数据、核对摘要并执行断言。社区脚本还需系统提供 `unzip`，Windows 使用 `tar.exe`。下载完成后去掉 `--fetch` 即可断网复验。打开 `local/RA6E2.html` 和 `local/Workshop.html` 可逐项操作。这些本地文件包含第三方工程，请留在本机。公共单文件仅含原创教学案例。

`node scripts/pack.js` 生成 `local/TraceMend.html`。自动测试检查它与 `dist/TraceMend.html` 逐字节一致，也检查本文的方案图能由命令行重新生成。
