# 功能清单（Function Tree）— w3d-terrain-generator

> **本仓唯一锚点。** 需求、设计、测试都引用这里的 ID。
> 不在这里的 ID 是悬空引用。**改功能，先改这份表。**
> 本仓属 w3d 家族（导出走 `export_handoff_family.py`），fn 映射在
> `xr-code-suite/scripts/family_fn_maps/w3d-terrain-generator.json`，改功能两处同步。

## 编号规则

| 层级 | 名称 | 格式 | 含义 |
|---|---|---|---|
| 一级 | 功能模块 | `M0x` | 业务域边界 |
| 二级 | 功能 | `M0x.F0y` | 一个完整闭环能力 |
| 三级 | 功能子项 | `M0x.F0y.I0z` | 技术交付单元（一个接口 / 一个页面 / 一个引擎件） |

**硬规则**

1. 编号单调递增，永不复用。废弃改状态，不删行。
2. 子项编号必须以父级为前缀。
3. 拆不出子项的功能 → 它其实是子项，往上并。子项超 20 个 → 它其实是模块，往下拆。

**状态**：`规划` | `开发中` | `已上线` | `已废弃`
**子项类型**：`接口` | `页面` | `组件` | `引擎` | `服务层`

## 本仓定位

程序化地形生成器案例（w3d 家族）：**seed + 预设 ⇒ 确定性 3D 生态沙盘**。
后端 Node22 + Fastify 提供参数化生成（value-noise 高度场 + 泊松散布 prop + 巡检闭环路径，
全部自实现零三方算法库，同 seed 同 preset 输出逐字节相同）；前端 vanilla TS + Vite + Three.js
渲染沙盘（高程分层着色 / InstancedMesh 合批 / OrbitControls），三层护法（防抖 + AbortController
+ 世代序号）治理重新生成的竞态。

## 模块总览

| 模块 ID | 模块名称 | 说明 | 状态 |
|---|---|---|---|
| M00 | 服务壳 | Fastify 装配工厂 / 端口 fail-fast / 家族探活 | 已上线 |
| M01 | 预设管理 | 预设数据 + 启动期结构校验 + 预设查询接口 | 已上线 |
| M02 | 地形生成内核 | 种子随机源 / value-noise 高度场 / props 散布 / 巡检路径 / 文档总装——全仓核心 | 已上线 |
| M03 | 地形生成接口 | POST /api/terrain：校验、错误映射、确定性文档下发 | 已上线 |
| M04 | 前端接入层 | 生成客户端薄包装 + 重新生成三层护法纯逻辑 | 已上线 |
| M05 | 3D 渲染场景 | 渲染器工厂接缝 / 生态沙盘装配 / 场景编排与生命周期 | 已上线 |
| M06 | 交互面板 | 种子/预设参数面板与样式 + 输出转义防线 | 已上线 |

---

## M00 服务壳

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M00.F01 | 服务装配与启动 | buildServer 路由注册工厂（不监听可注入）+ APP_PORT fail-fast 启动 | 已上线 |
| M00.F02 | 健康探活 | 家族统一形状 GET /api/health | 已上线 |

### M00.F01 服务装配与启动

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M00.F01.I01 | 装配工厂 | 服务层 | 后端 | buildServer：fastify(logger) + 启动期 loadPresets 注入 + 三路由 register 挂载；测试可 inject | 已上线 |
| M00.F01.I02 | 启动入口 | 服务层 | 后端 | main：APP_PORT 缺失/非正整数即抛（禁默认端口兜底），bind 0.0.0.0 供容器部署；仅直跑本文件才起服 | 已上线 |

### M00.F02 健康探活

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M00.F02.I01 | 探活端点 | 接口 | 后端 | GET /api/health → `{"ok":true,"mode":"terrain-generator"}`；response schema 与 health.test 深等断言双护栏 | 已上线 |

---

## M01 预设管理

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M01.F01 | 预设加载与校验 | 数据驱动铁律：内容全在 JSON，代码只持校验与类型，坏数据启动即抛 | 已上线 |
| M01.F02 | 预设查询接口 | GET /api/presets 全文下发，供前端面板消费 | 已上线 |

### M01.F01 预设加载与校验

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M01.F01.I01 | 预设数据 | 引擎 | 后端 | data/presets.json：温带森林 / 荒漠戈壁 / 火山群岛三预设（gridSize/octaves/waterLevel/seedDefault/minSpacing/propTypes/palette） | 已上线 |
| M01.F01.I02 | 结构校验 | 服务层 | 后端 | loadPresets：启动期逐字段校验（整数下界/区间/枚举/十六进制色/id 去重），非法即 throw（fail-fast），返回以 id 为键的 PresetMap | 已上线 |

### M01.F02 预设查询接口

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M01.F02.I01 | 预设列表 | 接口 | 后端 | GET /api/presets：数组每项含 id/label/params 全文；路由层零校验零硬编码，数据源由装配期校验后注入 | 已上线 |

---

## M02 地形生成内核 ★（本仓突出点）

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M02.F01 | 种子随机源 | mulberry32 seeded PRNG，内核唯一随机源 | 已上线 |
| M02.F02 | 噪声高度场 | 自实现 value-noise + fBm 叠加出确定性高度场 | 已上线 |
| M02.F03 | props 散布 | 带种泊松圆盘采样（dart throwing + 空间哈希）+ 高程/坡度规则 | 已上线 |
| M02.F04 | 巡检路径 | 高程成本贪心最近邻闭环航点 | 已上线 |
| M02.F05 | 地形文档总装 | seed + preset ⇒ TerrainDocument 五键全文 | 已上线 |

### M02.F01 种子随机源

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M02.F01.I01 | mulberry32 | 引擎 | 后端 | makeRng：32 位整数运算（Math.imul）跨平台逐位一致，输出均匀 [0,1)；非负整数种子守卫；全程禁 Math.random/Date.now | 已上线 |

### M02.F02 噪声高度场

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M02.F02.I01 | value-noise 2D | 引擎 | 后端 | makeNoise2D：格点混合哈希（Murmur3 finalizer 风格）+ smoothstep 插值，位置纯函数、对 seed 敏感 | 已上线 |
| M02.F02.I02 | fBm 叠加 | 引擎 | 后端 | fbm2D：octaves 层叠加，每层频率翻倍/振幅减半，按总振幅归一回 [0,1] | 已上线 |
| M02.F02.I03 | 高度场生成 | 引擎 | 后端 | generateTerrainHeights：相位偏移从 seed 派生一次，gridSize² 行优先一维高度场，值归一 [0,1] | 已上线 |
| M02.F02.I04 | 高程取样 | 引擎 | 后端 | sampleHeight：归一坐标最近格心取样，clamp 防越界，不可达分支宁 throw 不静默 | 已上线 |

### M02.F03 props 散布

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M02.F03.I01 | 泊松散布 | 引擎 | 后端 | scatterProps：dart throwing + 空间哈希 O(1) 间距判定；水下禁生/树类峭壁禁生（四邻高差阈值）；全水下退化返回空数组不 throw | 已上线 |

### M02.F04 巡检路径

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M02.F04.I01 | 贪心闭环 | 引擎 | 后端 | planPatrol：候选池=prop 跨步抽样+rng 补池（陆地点优先），每步取距离+高程差惩罚最小者；复制首点收尾保证首点深等尾点 | 已上线 |

### M02.F05 地形文档总装

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M02.F05.I01 | 文档总装 | 引擎 | 后端 | generateTerrain：高度场/props/路径三内核各自从 seed 派生随机性，同 seed+同 preset ⇒ 文档逐字节相同（双钉测试） | 已上线 |

---

## M03 地形生成接口

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M03.F01 | 地形生成端点 | POST /api/terrain：边界校验 + 错误码映射 + 确定性文档下发 | 已上线 |

### M03.F01 地形生成端点

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M03.F01.I01 | 生成端点 | 接口 | 前端+后端 | POST /api/terrain（seed+presetId）⇒ TerrainDocument 五键全文；response schema 只供序列化，契约漂移护栏是深等断言测试 | 已上线 |
| M03.F01.I02 | 校验与错误映射 | 服务层 | 后端 | parseTerrainRequest（seed 正整数/presetId 字符串，不合即 BAD_REQUEST 400）+ Object.hasOwn 防原型链键 + UNKNOWN_PRESET/BAD_REQUEST 错误体 {code,message}；错误码→状态映射只在路由层 | 已上线 |

---

## M04 前端接入层

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M04.F01 | 生成客户端 | 后端契约的前端薄包装：类型镜像 + 两请求 + 错误归一 | 已上线 |
| M04.F02 | 重新生成护法 | 300ms 防抖 + 世代序号两件纯逻辑（第三层 AbortController 在编排层） | 已上线 |

### M04.F01 生成客户端

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M04.F01.I01 | 契约类型镜像 | 服务层 | 前端 | TerrainDocument/Preset/Prop/Waypoint 前端本地镜像（与后端同形注释互指） | 已上线 |
| M04.F01.I02 | 请求函数 | 服务层 | 前端 | fetchPresets（GET /api/presets）+ postTerrain（POST /api/terrain，只透传 signal 不收 RequestInit 全集） | 已上线 |
| M04.F01.I03 | 错误归一 | 服务层 | 前端 | TerrainError：fetch reject → NETWORK；非 2xx 解析 {error:{code,message}}；响应体非 JSON → HTTP_<status> 兜底 | 已上线 |

### M04.F02 重新生成护法

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M04.F02.I01 | 防抖器 | 组件 | 前端 | createDebouncer：固定延时防抖，连续触发只发末次，可 cancel | 已上线 |
| M04.F02.I02 | 世代守卫 | 组件 | 前端 | createGenerationGuard：begin 领号/isCurrent 验号，晚到旧响应按序号静默丢弃（禁 catch 错误类型判 staleness） | 已上线 |

---

## M05 3D 渲染场景

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M05.F01 | 渲染器工厂 | 全仓唯一创建 renderer 的接缝，WebGPU 双轨回填点 | 已上线 |
| M05.F02 | 生态沙盘装配 | TerrainDocument ⇒ 地形网格+水位面+实例化 props+路径闭环线 | 已上线 |
| M05.F03 | 场景编排与生命周期 | 启动流/挂载取景/重入回收/错误降级的总编排 | 已上线 |

### M05.F01 渲染器工厂

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M05.F01.I01 | 渲染器接缝 | 组件 | 前端 | createRenderer：WebGLRenderer（antialias + sRGB 输出）；此外禁 `new THREE.WebGLRenderer`，WebGPU 回填只动本文件 | 已上线 |

### M05.F02 生态沙盘装配

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M05.F02.I01 | 地形网格 | 组件 | 前端 | heightmap 顶点位移（PlaneGeometry 行主序同址）+ palette 高程分层顶点着色 + 法线重算 | 已上线 |
| M05.F02.I02 | 水位面 | 组件 | 前端 | 整盘半透明水平面，y = waterLevel×HEIGHT_SCALE | 已上线 |
| M05.F02.I03 | props 合批 | 组件 | 前端 | 按 kind 各建 InstancedMesh（树锥/岩十二面体原型共享），实例色沿 palette 确定性循环；count=0 合法零绘制 | 已上线 |
| M05.F02.I04 | 路径闭环线 | 组件 | 前端 | Waypoint 落世界坐标 + heightmap 取样抬离地面，LineLoop 闭环；空 path 不建线 | 已上线 |
| M05.F02.I05 | rebuild 自释放 | 组件 | 前端 | rig.rebuild：换 seed 重建内容子树前 dispose 每轮几何/材质/实例缓冲；模块级共享原型几何 identity 比对跳过 | 已上线 |

### M05.F03 场景编排与生命周期

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M05.F03.I01 | 启动流 | 组件 | 前端 | start/bootOnce：拉预设（失败全页降级）→ 面板就位 → 首盘地形（与交互请求共用护法）→ 挂场景；starting 守卫防并发重入 | 已上线 |
| M05.F03.I02 | 场景挂载 | 组件 | 前端 | mountScene：渲染器/场景/三点光源 + 包围盒自动取景 + OrbitControls（阻尼/距离限位）+ resize 回路 + rAF 循环 | 已上线 |
| M05.F03.I03 | 重入回收 | 组件 | 前端 | teardownPreviousScene：cancelAnimationFrame + 摘 resize 监听 + dispose/forceContextLoss 防句柄累积；同 preset 换 seed 走 rig.rebuild，换 preset 整场重建 | 已上线 |
| M05.F03.I04 | 错误降级 | 组件 | 前端 | showFatalError：全页错误态 + 重试按钮重走完整启动流；TerrainError 5xx/NETWORK 归一「服务暂不可用」话术 | 已上线 |

---

## M06 交互面板

| 功能 ID | 功能名称 | 说明 | 状态 |
|---|---|---|---|
| M06.F01 | 参数面板 | 种子输入 + 预设下拉 + 重新生成按钮 + 状态行 | 已上线 |
| M06.F02 | 输出转义防线 | 服务端 payload 内插前的统一 HTML 转义 | 已上线 |

### M06.F01 参数面板

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M06.F01.I01 | 面板骨架与事件 | 页面 | 前端 | createTerrainPanel：静态骨架一次构建，input/change/click 三事件汇入 onRequest 上报；切预设重置该预设默认种子；setStatus/getSeed/getPresetId 契约 | 已上线 |
| M06.F01.I02 | 面板样式 | 组件 | 前端 | style.css：右侧浮层深色半透明面板 + 全页错误态样式 + 全屏画布（背景与 scene.background 同值防闪白） | 已上线 |

### M06.F02 输出转义防线

| 子项 ID | 名称 | 类型 | 交付 | 说明 | 状态 |
|---|---|---|---|---|---|
| M06.F02.I01 | escapeHtml | 组件 | 前端 | &/<>/" 四替换统一实现；面板状态行与预设选项内插前一律过此防线 | 已上线 |
