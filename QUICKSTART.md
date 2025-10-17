# 🚀 快速上手指南

## 1. 安装依赖

```bash
npm install
```

## 2. 配置环境

```bash
cp env.example .env
```

编辑 `.env` 文件，至少配置 RPC URL：

```env
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
SOLANA_WS_URL=wss://api.mainnet-beta.solana.com
DB_PATH=./data/pools.db
```

**推荐使用付费 RPC 服务商**以获得更好的性能和稳定性：
- [Alchemy](https://www.alchemy.com/solana)
- [QuickNode](https://www.quicknode.com/chains/sol)
- [Helius](https://www.helius.dev/)

## 3. 运行演示

```bash
npm run demo
```

这会：
- 测试 Solana 连接
- 扫描 Orca Whirlpools 池子
- 演示过滤机制
- 运行30秒实时监控
- 显示统计信息

## 4. 生产使用

### 全量扫描现有池子
```bash
npm run scan
```

### 实时监控新池子
```bash
npm run monitor
```

### 完整系统（扫描+监控）
```bash
npm start
```

## 📊 预期输出

### 扫描阶段
```
🔍 开始全量扫描...
📡 扫描 ORCA_WHIRLPOOLS...
✅ ORCA_WHIRLPOOLS: 找到 1234 个池子，新增 5 个

📈 扫描结果:
  总池子数: 1801
  新增池子: 7
  扫描耗时: 45.23s
```

### 监控阶段
```
🎉 发现新池子!
  地址: 7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj
  程序: Orca Whirlpools
  Token A: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v (USDC)
  Token B: So11111111111111111111111111111111111111112 (SOL)
  费率: 500 bps (0.05%)
```

## 🛡️ 风控机制

系统会自动过滤：
- ❌ 非白名单程序的池子
- ❌ 黑名单 token
- ❌ 可疑名称的 token (test, fake, scam等)
- ❌ 流动性过低的池子
- ❌ 有冻结/增发权限的 token
- ❌ 供应量异常的 token

## 🔧 自定义配置

### 调整扫描间隔
```env
SCAN_INTERVAL_MS=1800000  # 30分钟
```

### 调整日志级别
```env
LOG_LEVEL=debug  # debug, info, warn, error
```

### 使用自定义数据库路径
```env
DB_PATH=/path/to/your/pools.db
```

## 📈 性能优化建议

1. **使用付费 RPC**: 免费 RPC 有严格的频率限制
2. **调整批次大小**: 大型扫描时可能需要分批处理
3. **设置合适的过滤器**: 减少不必要的数据传输
4. **监控内存使用**: 长时间运行时注意内存泄漏

## 🚨 注意事项

1. **首次扫描较慢**: 全量扫描可能需要几分钟到十几分钟
2. **RPC 限制**: 注意不要超过 RPC 服务商的频率限制
3. **数据准确性**: 解码器基于公开 IDL，协议更新时可能需要调整
4. **网络稳定性**: WebSocket 可能断开，系统会自动重连

## 🔗 下一步

- 查看 `README.md` 了解完整功能
- 查看 `src/` 目录了解代码结构
- 根据需要添加自定义的事件处理逻辑
- 集成到你的交易/套利策略中
