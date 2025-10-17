# Solana LP 监控系统

一个用于监控 Solana 主网流动性池创建和变化的实时系统。支持主流 AMM 协议包括 Orca Whirlpools、Raydium CLMM/CPMM、Meteora DLMM/DAMM 等。

## 🚀 功能特性

- **全量扫描**: 使用 `getProgramAccounts` 获取所有现有流动性池
- **实时监听**: 通过 WebSocket 订阅 (`programSubscribe` + `logsSubscribe`) 实时发现新池
- **多协议支持**: 支持 Orca、Raydium、Meteora 等主流 AMM
- **智能过滤**: 内置反垃圾和风控机制，过滤可疑池子
- **数据持久化**: SQLite 数据库存储池子信息和监控统计
- **事件驱动**: 可扩展的事件系统，支持自定义处理逻辑

## 📋 支持的 AMM 协议

| 协议 | Program ID | 类型 | 状态 |
|------|------------|------|------|
| Orca Whirlpools | `whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc` | CLMM | ✅ 已实现 |
| Raydium CLMM | `CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK` | CLMM | ✅ 已实现 |
| Raydium CPMM | `CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C` | CPMM | 🔄 待实现 |
| Raydium AMM V4 | `675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8` | AMM | 🔄 待实现 |
| Meteora DLMM | `LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo` | DLMM | 🔄 待实现 |
| Meteora DAMM V2 | `cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG` | DAMM | 🔄 待实现 |

## 🛠️ 安装与配置

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制 `env.example` 为 `.env` 并配置：

```bash
cp env.example .env
```

编辑 `.env` 文件：

```env
# Solana RPC 配置
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
SOLANA_WS_URL=wss://api.mainnet-beta.solana.com

# 推荐使用付费 RPC 服务商以获得更好性能
# SOLANA_RPC_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_API_KEY
# SOLANA_WS_URL=wss://solana-mainnet.g.alchemy.com/v2/YOUR_API_KEY

# 数据库路径
DB_PATH=./data/pools.db

# 监控配置
SCAN_INTERVAL_MS=1800000  # 30分钟重新扫描一次
LOG_LEVEL=info
```

### 3. 编译项目

```bash
npm run build
```

## 🎯 使用方法

### 一次性全量扫描

扫描所有支持的 AMM 程序，获取现有池子：

```bash
npm run scan
```

### 实时监控

启动实时监听，发现新创建的池子：

```bash
npm run monitor
```

### 完整系统

同时运行扫描和监控：

```bash
npm start
# 或
npm run dev  # 开发模式
```

## 📊 输出示例

### 扫描输出
```
🚀 Solana LP 池子扫描器启动
================================
🔗 Solana 连接测试成功:
  RPC 版本: 1.17.0
  当前 Slot: 234567890
  RPC URL: https://api.mainnet-beta.solana.com

🔍 开始全量扫描...
📡 扫描 ORCA_WHIRLPOOLS...
✅ ORCA_WHIRLPOOLS: 找到 1234 个池子，新增 5 个
📡 扫描 RAYDIUM_CLMM...
✅ RAYDIUM_CLMM: 找到 567 个池子，新增 2 个

📈 扫描结果:
  总池子数: 1801
  新增池子: 7
  错误数量: 0
  扫描耗时: 45.23s
```

### 实时监控输出
```
🎯 Solana LP 实时监控器启动
===============================
📡 启动账户变化监听...
✅ 订阅 ORCA_WHIRLPOOLS 账户变化: 12345
📋 启动交易日志监听...
✅ 订阅 ORCA_WHIRLPOOLS 交易日志: 12346

🎉 发现新池子!
  地址: 7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj
  程序: Orca Whirlpools
  类型: CLMM
  Token A: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
  Token B: So11111111111111111111111111111111111111112
  费率: 500 bps
  创建时间: 2024-01-15 14:30:25
```

## 🛡️ 风控机制

系统内置多层风控过滤：

1. **程序白名单**: 只接受官方 AMM 程序的池子
2. **Token 黑名单**: 过滤已知的垃圾/诈骗 token
3. **名称模式检查**: 识别可疑的 token 名称模式
4. **流动性门槛**: 过滤流动性过低的池子
5. **权限检查**: 检查 token 的冻结/增发权限
6. **供应量检查**: 识别供应量异常的 token
7. **验证要求**: 至少一侧 token 需要在验证列表中

## 🏗️ 架构设计

```
src/
├── config/
│   └── programs.ts          # AMM 程序配置
├── types/
│   └── pool.ts             # 数据类型定义
├── database/
│   └── index.ts            # SQLite 数据库操作
├── decoders/
│   ├── orca.ts             # Orca 数据解码器
│   ├── raydium.ts          # Raydium 数据解码器
│   └── meteora.ts          # Meteora 数据解码器 (待实现)
├── scanner/
│   └── pool-scanner.ts     # 全量池子扫描器
├── monitor/
│   └── realtime-monitor.ts # 实时监控器
├── filters/
│   └── pool-filter.ts      # 池子过滤器
├── utils/
│   ├── connection.ts       # Solana 连接工具
│   └── logger.ts           # 日志工具
├── scanner.ts              # 扫描脚本入口
├── monitor.ts              # 监控脚本入口
└── index.ts                # 主程序入口
```

## 🔧 开发指南

### 添加新的 AMM 协议

1. 在 `src/config/programs.ts` 中添加程序 ID
2. 在 `src/decoders/` 中创建对应的解码器
3. 在扫描器和监控器中添加解码逻辑

### 自定义过滤规则

编辑 `src/filters/pool-filter.ts` 中的过滤逻辑：

```typescript
// 添加自定义风控规则
if (customRiskCheck(pool)) {
  reasons.push('自定义风控规则触发');
  riskScore += 30;
}
```

### 添加事件处理

监听池子事件并添加自定义处理：

```typescript
monitor.on('poolEvent', (event: PoolEvent) => {
  if (event.type === 'POOL_CREATED') {
    // 自定义处理逻辑
    // 例如：发送通知、触发交易策略等
  }
});
```

## 📝 API 参考

### PoolScanner

- `scanAllPrograms()`: 扫描所有支持的程序
- `scanProgram(programId)`: 扫描特定程序
- `scanProgramIncremental(programId, sinceSlot)`: 增量扫描

### RealtimeMonitor

- `start()`: 启动实时监控
- `stop()`: 停止监控
- `getStatus()`: 获取监控状态

### PoolDatabase

- `upsertPool(pool)`: 插入或更新池子
- `getPool(address)`: 获取池子信息
- `getPoolsByProgram(programId)`: 按程序查询
- `getRecentPools(limit)`: 获取最新池子

## ⚠️ 注意事项

1. **RPC 限制**: 免费 RPC 有调用频率限制，建议使用付费服务商
2. **内存使用**: 全量扫描会消耗较多内存，可调整批次大小
3. **数据准确性**: 解码器基于公开 IDL，可能需要根据协议更新调整
4. **网络稳定性**: WebSocket 连接可能断开，系统会自动重连

## 🔗 相关链接

- [Orca 开发文档](https://dev.orca.so/)
- [Raydium 开发文档](https://docs.raydium.io/)
- [Meteora 开发文档](https://docs.meteora.ag/)
- [Solana RPC 文档](https://solana.com/docs/rpc)

## 📄 许可证

MIT License
