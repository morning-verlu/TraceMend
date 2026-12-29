# TraceMend · 救板台

#嘉立创EDA AI生态热身赛

已经打样的板子上，要把一盏指示灯换到另一根 GPIO，排针还得保持原样。怎么知道哪段线不能动？

TraceMend 是一个面向嘉立创 EDA 专业版的本地改接推演工具，目标是从原版 PCB 的铜线、焊盘和过孔重建连接关系，按目标引脚分组搜索断线与跨接组合。对每个建议，逐对复核受影响的所有焊盘，并能模拟漏断、漏接的后果。

## 30 秒试用

[下载单文件 TraceMend.html](https://github.com/morning-verlu/TraceMend/raw/refs/heads/main/dist/TraceMend.html)，保存后用浏览器打开。也可下载仓库后打开 index.html。导入自己的文件时数据留在本机。

1. 第一例选择「模拟漏断」，观察 10 对焊盘中 6 对意外连通。
2. 切换「背面有旁路」，跳过底层断点，看漏掉一条路径会产生什么后果。
3. 选「断点受限」，把最多断点改成 2 处，再点「重新计算」。新方案保留了锁定段，代价是要接窄焊盘。
4. 真实文件可从「打开 PCB」导入单张 .epcb2，再在下方表单设定源、目标和约束。导出的 JSON 中 best 是原方案，replay 是当前勾选状态。

## 原型阶段的验收目标

- 只读解析真实文件夹式 `.eprj3` 工程的 `pcb/*.epcb2`，保留源对象 ID、图层和坐标。
- 对低速信号的单脚改接、两脚互换，给出受约束的候选方案。保留分支，显式检查旁路。
- 原板已经断路、走线被锁定或数据不足时给出原因。拒绝对电源、地、差分对等敏感场景自动规划。
- 在本地重算，提供可以独立复验的测试、命令行输出和交互视图。

工作范围限设计文件内的连接关系。目标由设计者指定，软件不判断更改电路功能是否合理。推演不代替实板测量、工艺审查或电气安全评估。

## 本地试用

Node.js 20 及以上，无需安装依赖。在项目目录执行以下命令，输出为 JSON。前两例应有方案，第三例受上限约束，应返回 NO_PLAN 和退出码 2。

```sh
node cli.js demo:branch move R4.2 J2.3
node cli.js demo:branch swap J2.2 J2.3
node cli.js demo:loop move R4.2 J2.3 --max=1
node cli.js demo:loop move R4.2 J2.3
npm test
```

`move A B` 仅把 A 改归 B 所属网络，B 是网络锚点。程序可以在同一网络的其他可用焊盘跨接。`swap A B` 互换两脚所属网络。教学样本由代码生成，仅测试解析和推演，不能用来打板。

## 复现真实工程

`node scripts/real-board.js --fetch` 从[嘉立创公开示例](https://github.com/easyeda/easyeda-viewer/tree/7f63cd8ce207f8300eea9dc37fedff44d488d672/samples/RA6E2-eprj3)获取固定版本的索引和 4 张 PCB，核对文件摘要后保存在被 Git 忽略的 local 子目录，并运行回归。之后运行 `node scripts/real-board.js` 可以离线复验。也可传入已经下载的原始工程目录。

```sh
node cli.js local/RA6E2/pcb/PCB1.epcb2 move R4.2 H2.17 --project=local/RA6E2/RA6E2.eprj3
```

试验在原始设计上提出假设变更，并不表示原板有误。两张已布线文件各做 4 项验证，另两张未布线文件应拒绝相同请求。矢量接触图与两套栅格分别重算，三者共用源文件解析及轮廓。这些是软件测试，不是实板测量。
