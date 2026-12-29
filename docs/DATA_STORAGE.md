# 本机数据目录与迁移规范

## 自然地图、地区点亮与足迹

- `learning/nature/geography.json`：schemaVersion 1、稳定 ID `nature-geography`、创建/更新时间、revision、地区 adcode 点亮列表与 UUID 足迹记录；每条足迹固定 GCJ-02 坐标与地图快照时间。
- `media/nature-footprints/<UUID>.webp`、`<UUID>.thumb.webp`：重新编码去 EXIF 的本机照片与缩略图，不写 Git 或 public。单进程写队列、原子替换、私有权限；记录发布失败回滚本次图片。未知版本/损坏文件拒绝覆盖；第一阶段没有个人旧档需要迁移。
- `cache/nature-maps/{china,world}.json.gz`：公开地图离线缓存，可通过安装脚本重建。个人备份应同时包含元数据与整个照片目录；公开缓存可选保留。本次不更改默认数据根目录或导入导出格式。详见 `NATURE_GEOGRAPHY.md`。

- 数学「华容道」按用户要求使用浏览器缓存 `mumu:sliding-puzzle:v1`（schemaVersion 1，UUID/创建更新时间），保存图片裁剪、完整打乱轨迹、棋盘与可撤销的玩家历史。读取重放校验、写入失败重试、冲突停止编辑；不新建服务端数据文件，清除站点数据会删除此缓存，不纳入服务端备份。详见 `SLIDING_PUZZLE.md`。

- 数学「2048」通过通用持久化 API 保存于 `learning/math/2048-state.json`（稳定 ID `math-2048`，外壳与载荷版本 1），包含三种尺寸各自的棋盘、分数、最高分与生成档位，以及上次选择。复用仓库外目录、UUID/时间、串行原子写入与 0600 权限；不使用浏览器长期存储。没有旧档迁移，未知版本拒绝覆盖；未来备份需包含此文件，不更改既有目录或备份格式。详见 `2048.md`。

- 物理「盖房子」v3 使用 `learning/physics/house-workspace.v2.json`（稳定 ID `physics-house-workspace`，载荷 v2）缓存布局、参数、随机任务、显示开关与视角；`learning/physics/house-history.json`（`physics-house-history`，载荷 v1，记录 modelVersion=2/3，新 v3 含造价 result.cost，旧 v2 保留不重算）保存通关报告与完整方案。旧 `house-design.json`（`physics-house`，v1）只作为缺少新缓存时的迁移源，保留不覆盖，支持回退。通用外壳仍为 v1，沿用私有权限与串行原子写入；记录按 UUID 幂等追加合并，最多 1000 条，损坏/未来版本拒绝覆盖。倒塌不覆盖原布局，清空不删历史。未来备份应包含这三个文件，数据根目录与备份格式不变。详见 `HOUSE_BUILDING.md`。

## 跳操数据

- `learning/games/workout.json`：schemaVersion 2，稳定 ID `kids-workout`，动作池与休息/节奏配置、锁定课程与进度。v1 保留原规则迁移，首次写入前保存原始 .v1.bak；缺失时默认十五个动作，损坏/未来版本拒绝覆盖，串行原子保存。
- 能量币钱包兼容新增默认 0 的 `workoutRewardTotal`。每组完成先保存资格并即时到账，一节合计 200 能量币；有部分奖励的会话永久保留；重试与重启补发不重复奖励。
- 备份恢复必须同时包含跳操文件和能量币钱包。没有改变默认数据目录、导入导出格式，不存储摄像头数据。详见 `WORKOUT.md`。

状态：**已实现**

## 1. 默认位置

所有长期运行数据默认写入仓库同级的 `../data/`。例如仓库位于：

```text
/Users/example/github/MumuIsTheBest/
```

则数据目录为：

```text
/Users/example/github/data/
```

这个目录不在 Git 工作树内，因此在仓库中执行 `git reset`、`git clean` 或重新拉取代码都不会触及它。仍需注意：显式删除 `../data/`、磁盘损坏或整机丢失不在 Git 隔离的保护范围内，重要数据仍应定期备份。

可用绝对路径环境变量 `APP_DATA_DIR` 更换位置。相对路径会被拒绝，避免因启动目录变化而写到意外位置。`./init_and_start.sh` 会在启动服务前检查并创建数据根目录、`run/` 和 `logs/`，权限设为 `0700`；直接运行服务时，Fastify 启动过程也会检查并创建数据根目录。启动日志只显示最终目录，不显示文件内容。

## 2. 完整持久化清单

以下路径都相对于 `../data/` 或 `APP_DATA_DIR`：

| 功能 | 文件 | 内容 |
|---|---|---|
| ASR 本机配置 | `config/asr-settings.json` | 阿里云端点与 API Key；页面永不回显 Key |
| 加减练习 | `learning/math/add-subtract-history.json` | 完整场次、逐题首次正确与耗时 |
| 算数大战 | `learning/math/arithmetic-battle-history.json` | 难度、并行题目、解题顺序与耗时 |
| 乘法小能手 | `learning/math/multiplication-history.json` | 档位、乘除题目、正确率与耗时 |
| 24点 | `learning/math/twenty-four-state.json` | 八选四题目、算式、撤销、服务端计时、参考解状态、通关与待发知识币；详见 `TWENTY_FOUR.md` |
| 数学知识塔 | `learning/math/knowledge-tower-progress.json` | 已点亮知识灯与目录版本 |
| 常用汉字 | `learning/chinese/common-characters-progress.json` | 学习、掌握、继续复习次数与时间 |
| 英语回声岛 | `learning/english/echo-island-progress.json` | 学习池、完成次数、标记与幂等事件 |
| 宝石迷阵 | `learning/games/bejeweled-state.json` | 完整续玩棋盘、模式、等级、总得分、总消除数、七色消除数与幂等版本；详见 `BEJEWELED.md` |
| 切水果、星际极速赛与能量币 | `learning/games/fruit-slice-history.json` | 六个家庭角色的切水果逐局战报、星际极速赛批量关卡奖励、独立能量币余额与幂等收支账本 |
| 宝石连连看 | `learning/games/gem-connect-history.json` | 新版 60—312 颗通关时间、规则版本、提示/重排次数、幂等 ID 与双钱包待发状态；不保存姓名或未完成棋盘 |
| 物质塔与知识币 | `learning/world-tower/progress.json` | 节点、知识币余额、奖励场次、英语连续播放批次额度、幂等标记与交易 |
| 岩石与矿物 | `learning/nature/rock-minerals-state.json` | 当前 5 × 6 地层、深度、地质锤、样本库存、发现与研究词条 |
| 反应熔炉 | `learning/chemistry/reaction-furnace-state.json` | 当前批次、原子、稳定结构与批次编号 |
| 分子工厂 | `learning/chemistry/molecule-factory-state.json` | 原子、原子团、收藏、选项与中断状态。收藏 ID 上限由 600 放宽至 765，原 v1 结构和路径不变，无需迁移。目标及温压等操作不写盘 |
| 画图 | `creative/drawing-studio-state.json` | 进行中的画布、视口、作品信息、图元和永久预制件目录 |
| 节拍器作品集 | `creative/metronome-library.json` | 外壳 v1、作品集 v2；作品、乐器音轨、音符、节奏、四档节拍声、混音设置与递增 revision；详见 `METRONOME.md` |
| 画图作品清单 | `creative/drawing-studio-works/<作品 UUID>.json` | 主动保存的独立作品、缩略图、名称、作者、创作时间、全部图元与预制件 |
| 画图已移除作品 | `creative/drawing-studio-works/trash/<原 UUID>-<随机 UUID>.json` | 用户确认删除后的完整作品恢复文件，不进入作品清单 |
| 界面偏好 | `preferences/experience.json` | 界面语言与朗读模式 |
| 游戏控制偏好 | `preferences/game-controllers.json` | 按游戏保存人数、玩家输入方式、手柄型号/同型号序号与动作键位；不保存输入轨迹 |
| 启动辅助 | `run/mumu-dev.pid`、`logs/mumu-dev.log` | 当前启动进程号与不含个人内容/密钥的日志 |
| 后台更新辅助 | `run/mumu-update.pid`、`run/mumu-update.lock/`、`run/mumu-updater.sh`、`logs/mumu-update.log` | 启动后异步执行 Git 快进拉取与依赖安装所需的进程号、互斥锁、脚本副本和日志；不包含学习数据或密钥 |

画图作品外壳为 schemaVersion 2，包含 locked 状态；内部画布继续为版本 3。旧作品默认未锁定，首次更新前保留同目录 `.json.v1.bak` 私有恢复点，未来备份应一并包含作品、恢复点和 trash。锁定作品禁止覆盖及删除；只有显式解锁后才允许，重命名不改变图元。删除只将原文件原子移动到回收目录，不自动清理；恢复可将回收文件复制回 `<原 UUID>.json`，若该 ID 已存在应先另存现有文件，避免覆盖。

知识币不是浏览器独立余额；它与物质塔进度共用同一服务端文件，矿物研究按事件 ID 幂等消费。能量币是体感游戏共享的独立钱包，仍只存放在切水果历史文件中；服务端按木木的切水果完成分数幂等发放，也按星际极速赛连续点亮关数每关 10 币批量发放，并只允许“岩石与矿物”按固定 30 币购买地质锤。家长功能页的一次提交会用同一个密码分别设置两种钱包的目标余额；两个钱包仍各自经过对应的单写入队列、原子替换和管理账目，不会迁移或混写个人数据。切水果只保存角色、设置和结算统计；星际极速赛只保存关卡号、有效耗时、碰撞次数、连续点亮数和奖励账目。两者都绝不保存摄像头帧、身体/人脸/手部坐标、头像裁切或移动轨迹。找数字、猫鼠游戏等玩法当前只通过知识币文件记录奖励，不保存独立答题历史。神秘函数、拼音星桥、元素周期表、实验大师、声律启蒙等当前不保存个人进度。

`fruit-slice-history.json` 当前为 `schemaVersion: 2`。读取第一版文件时，服务端在内存中补齐第二版合同；下一次能量币或战报写入通过同一原子替换流程保存为第二版。迁移不改变原有切水果战报、能量币余额或地质锤/家长管理账目，只扩展可记录的星际极速赛幂等奖励类型。

反应熔炉、分子工厂及界面偏好旧版本曾写入浏览器 `localStorage`。新版本只把它作为一次性迁移来源：当服务端文件为空时读取旧记录、校验后写入上表对应文件；服务端已有记录时始终以服务端为准。会话内“本次已播放欢迎语”只使用 `sessionStorage`，关闭会话即失效，不属于长期数据。

宝石迷阵当前为 `schemaVersion: 3`，棋盘为 12 列 × 10 行。第一、二版升级将原 8 × 8 宝石保留在左上角并补齐新区域，保留全部历史及已有奖励，revision 增加 1 防止旧坐标提交；首次升级写入前在同目录保存对应来源版本的 `.v1.bak` 或 `.v2.bak` 恢复点，历史消除不补发奖励。知识币与能量币原文件增加默认 0 的 `bejeweledRewardTotal` 游标，仍各用原有写队列与原子替换；游标不随消费、管理余额或日志截断而改变。备份/恢复须同时包含宝石存档与两个钱包，不能单独回滚一种文件；详见 `BEJEWELED.md`。

宝石连连看历史为 `schemaVersion: 3`，27 种宝石、十五关使用 `rulesVersion: 5`，旧版成绩保留为 `rulesVersion: 1/2/3/4` 且与新榜单隔离。版本 1/2 首次升级写入前在同目录生成不可覆盖的 `gem-connect-history.json.v1.bak` 或 `.v2.bak` 私有恢复点；不重复发放已到账奖励，旧待发状态仍可恢复。新版每关发放关卡号 × 10 枚知识币和同量能量币；历史先持久化待发记录，再通过两个钱包原有队列发币。知识币、能量币文件新增可缺省的 `gemConnectRewards`（UUID→关卡）去重收据，旧文件默认空；启动与读取历史会恢复未完全结算记录。备份和恢复必须同时保留两钱包收据和历史，不能单删收据或只回滚余额。详见 `GEM_CONNECT.md`。

## 3. 旧 `var/` 迁移

全站音乐偏好通过已有持久化 API 保存于 `preferences/audio.json`：文件及 payload 均为 schemaVersion 1，含稳定 ID、时间、三首曲目 ID、音乐/宝石音效开关和独立音量。文件缺失使用默认值，不迁移或覆盖原有语言设置；无浏览器存储副本。未来备份应包含该偏好文件。详见 `BACKGROUND_AUDIO.md`。

游戏控制偏好通过已有持久化 API 保存于 `preferences/game-controllers.json`：外壳和 payload 均为 schemaVersion 1，稳定 ID 与时间由服务端维护，串行原子写入、0600 权限。文件不存在使用产品默认键位；新增游戏动作只补充未冲突的默认绑定，已有自定义键位保留。非法或未来版本拒绝覆盖，未来备份应包含该文件；没有新增导出格式。它不更改既有数据目录，也不迁移或覆盖成绩和其他偏好。详见 `GAME_CONTROLLERS.md`。

使用默认 `../data/` 时，服务端启动会递归检查仓库内旧 `var/`：

- 只复制目标目录中尚不存在的普通文件；
- 目标已有文件时保持目标不变；
- 先复制到目标目录临时文件，再以不覆盖方式落盘；
- 新目录权限为 `0700`，迁移文件权限为 `0600`；
- 拒绝跟随符号链接；
- 不删除或修改旧 `var/`，因此迁移可重复验证和回滚。

迁移成功后，后续所有写入只进入新数据目录。旧 `var/` 可保留到家长确认数据完整；即使之后被 `git clean -fdx` 清除，新目录中的数据也不会受影响。配置自定义 `APP_DATA_DIR` 时不会自动混入仓库旧数据，需要家长明确选择迁移来源。

## 4. 文件安全规则

节拍器作品集使用独立 v3 契约（外壳仍 v1）、版本比较与串行原子保存。新增可选绝对 MIDI 音高 pitch，旧键盘音符语义不变。v1/v2 在内存校验迁移，第一次保存 v3 前串行保留原文到 `creative/metronome-library.json.v1.<SHA-256>.bak` 或 `.v2.<SHA-256>.bak`（0600、同步后原子链接、不覆盖已有恢复点）；失败不改原档。读取不写盘，未知版本/损坏文件拒绝覆盖。音乐模块导出 WAV 和 v3 可编辑作品集 JSON，兼容导入 v1/v2/v3、校验迁移后以新 ID 追加。哼唱原声只临时保留在本页内存供试听，不上传或持久化。个人作品仅在仓库外保存；未来备份包含作品文件与迁移恢复点，既有全站备份格式与数据根目录不变。

- 所有输入和磁盘文件都经过 schema 校验；损坏或未来版本不会被当成有效进度。
- 新增或升级的持久化格式必须包含 `schemaVersion`、稳定 ID、`createdAt` 和 `updatedAt`；既有格式按各玩法规范兼容读取，并在其版本升级时补齐。
- 业务写入使用单写入队列、同目录临时文件、原子替换和 `0600` 权限。
- API Key、音频、ASR 识别原文和未匹配语音结果不进入学习记录或日志。
- 测试只使用操作系统临时目录，绝不触碰真实 `../data/`。

## 星页数独数据

- `learning/games/sudoku-state.json`：schemaVersion 1，稳定 ID `game-sudoku`；保存当前唯一解题目、候选过程、撤销、通关记录与待补发资格，服务端拥有答案。
- 知识币 `learning/world-tower/progress.json` 和能量币 `learning/games/fruit-slice-history.json` 各兼容增加默认空的 `sudokuRewards` 回执表，按局 ID 防重；现有余额和其他玩法记录保持兼容。
- 两种币各按难度发放 `30 + 20 ×（难度序号 − 1）`。先持久保存通关资格，再发币；中断后由服务端补齐，已到账一方不重复发放。
- 试玩数据不自动迁入正式目录。未知数独版本拒绝读写；未来备份和恢复必须同时包含数独存档及两个钱包文件，不单独回退回执。详细契约见 `SUDOKU.md`。

宝石连连看的进行中棋盘按用户要求例外保存在浏览器 localStorage：`mumu:gem-connect:session:v1:rules5:<关卡号>`，另以 `active` 保存上次关卡。每关独立恢复棋盘、活动时间和实例 ID；新一局仅覆盖该关，切关不累计离开时间。缓存按规则版本隔离，损坏仅影响对应关卡，浏览器禁用存储时降级为页面内保留。该缓存不写入 Git 或服务器文件，也不纳入服务器备份；清除浏览器站点数据会清除进行中的棋盘。正式成绩与钱包仍按既有服务端规则持久化。

盖房子手调任务使用嵌套 challenge.layoutVersion=2，验证高度、目标坐标、1/2 段互不重叠的地基范围；未标记版本的旧 seed 任务按旧校验读取，不改写历史。外层工作区 v2、记录 v3、存储路径与备份格式不变，任务风震复用已有 settings/view 字段。

- 物理自建关卡独立保存到仓库外 `learning/physics/house-levels.json`（稳定 ID `physics-house-levels`，外壳 v1，载荷 schemaVersion=1），包含布局、连接、任务区域、风震配置和视角；最多 500 个，按 ID 合并新增、revision 控制重命名、防止旧页面覆盖。默认空库，无预置关卡；不迁移或改写原缓存/通关历史，未来备份需包含此文件。任务布局 v3 新增独立区域并兼容旧布局。

- 物理组合预制件独立保存至 `learning/physics/house-prefabs.json`（`physics-house-prefabs`，载荷 v1），最多 100 条，保存独立积木阵列及组内已有连接；新 ID 幂等追加，损坏/未来版本和同 ID 冲突拒绝覆盖。备份应包含该文件，系统组合不写个人库。物理设置新增可选 quakeAmplitude（米），旧加速度配置仍可读取。
