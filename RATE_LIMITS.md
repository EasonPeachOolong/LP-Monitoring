# 🚦 RPC 频率限制管理

## 📋 限制类型和配置

系统实现了多维度的频率控制，完全符合主流 RPC 服务商的限制要求：

### 🔢 **全局变量配置**

| 环境变量 | 说明 | 免费RPC | 付费RPC示例 |
|---------|------|---------|-------------|
| `MAX_REQUESTS_PER_10S` | 每个IP 10秒内最多请求数 | 80 | 300-800 |
| `MAX_RPC_METHOD_PER_10S` | 同一RPC方法10秒内最多请求数 | 30 | 150-300 |
| `MAX_CONCURRENT_CONNECTIONS` | 最大并发连接数 | 30 | 80-100 |
| `MAX_CONNECTIONS_PER_10S` | 10秒内最多创建连接数 | 30 | 80-100 |
| `MAX_DATA_PER_30S_MB` | 30秒内最大数据量(MB) | 80 | 300-500 |

### ⚙️ **批量处理配置**

| 环境变量 | 说明 | 免费RPC | 付费RPC示例 |
|---------|------|---------|-------------|
| `BATCH_SIZE` | 批次大小 | 10 | 30-50 |
| `BATCH_DELAY_MS` | 批次间延迟(毫秒) | 1000 | 200-300 |
| `RETRY_ATTEMPTS` | 重试次数 | 3 | 5 |
| `RETRY_DELAY_MS` | 重试延迟(毫秒) | 2000 | 800-1200 |
| `BACKOFF_MULTIPLIER` | 退避倍数 | 2.0 | 1.3-1.5 |

---

## 🎯 **各服务商配置模板**

### 免费 RPC (Solana 官方)
```env
MAX_REQUESTS_PER_10S=80
MAX_RPC_METHOD_PER_10S=30
MAX_CONCURRENT_CONNECTIONS=30
MAX_CONNECTIONS_PER_10S=30
MAX_DATA_PER_30S_MB=80
BATCH_SIZE=10
BATCH_DELAY_MS=1000
```

### Alchemy (平衡型)
```env
MAX_REQUESTS_PER_10S=300
MAX_RPC_METHOD_PER_10S=150
MAX_CONCURRENT_CONNECTIONS=80
MAX_CONNECTIONS_PER_10S=80
MAX_DATA_PER_30S_MB=300
BATCH_SIZE=30
BATCH_DELAY_MS=300
```

### QuickNode (高性能)
```env
MAX_REQUESTS_PER_10S=800
MAX_RPC_METHOD_PER_10S=300
MAX_CONCURRENT_CONNECTIONS=100
MAX_CONNECTIONS_PER_10S=100
MAX_DATA_PER_30S_MB=500
BATCH_SIZE=50
BATCH_DELAY_MS=200
```

### Helius (中等性能)
```env
MAX_REQUESTS_PER_10S=400
MAX_RPC_METHOD_PER_10S=180
MAX_CONCURRENT_CONNECTIONS=90
MAX_CONNECTIONS_PER_10S=90
MAX_DATA_PER_30S_MB=400
BATCH_SIZE=40
BATCH_DELAY_MS=250
```

---

## 🔧 **快速切换配置**

### 方法 1: 使用切换脚本
```bash
# 切换到 Alchemy 配置
npm run switch-premium alchemy

# 切换到 QuickNode 配置
npm run switch-premium quicknode

# 切换到 Helius 配置
npm run switch-premium helius
```

### 方法 2: 手动编辑 .env
直接编辑 `.env` 文件，修改对应的环境变量。

### 方法 3: 运行时动态调整
```typescript
import { config } from './src/config';

// 购买付费服务后，运行时切换
config.enablePremiumMode();

// 或者自定义配置
config.updateRateLimits({
  maxRequestsPer10s: 500,
  maxConcurrentConnections: 100,
  batchSize: 50,
});
```

---

## 📊 **监控和告警**

系统会自动监控频率使用情况：

### 🟢 **正常状态**
- 请求数 < 80% 限制
- 连接数 < 90% 限制  
- 数据量 < 80% 限制
- 队列长度 < 5

### 🟡 **警告状态**
- 使用率 80%-90%
- 会自动调整批次间延迟
- 记录优化建议

### 🔴 **危险状态**
- 使用率 > 90%
- 自动暂停非关键请求
- 增加重试延迟
- 提示升级服务

---

## 🛡️ **防护机制**

### 1. **请求队列**
- 超出限制的请求进入队列等待
- 队列过长时自动拒绝新请求
- 30秒超时机制

### 2. **智能重试**
- 检测 429 错误自动重试
- 指数退避延迟
- 区分频率限制和其他错误

### 3. **批量控制**
- 自动分批处理大量请求
- 批次间智能延迟
- 根据服务商调整批次大小

### 4. **连接管理**
- 连接池复用
- 自动释放空闲连接
- WebSocket 连接计数

---

## 🚀 **性能优化建议**

### 免费 RPC 优化
1. **减少请求频率**: 增大 `BATCH_DELAY_MS`
2. **精确过滤**: 使用更严格的 `getProgramAccounts` 过滤器
3. **错峰使用**: 避开高峰时段 (美国交易时间)
4. **缓存结果**: 避免重复请求相同数据

### 付费 RPC 优化
1. **并行处理**: 增大 `BATCH_SIZE` 和并发数
2. **减少延迟**: 降低 `BATCH_DELAY_MS`
3. **更多重试**: 增加 `RETRY_ATTEMPTS`
4. **实时监控**: 启用频率监控器

---

## 📈 **升级路径**

### 阶段 1: 免费 RPC
- 适合测试和小规模使用
- 扫描速度较慢 (5-10分钟)
- 有较严格的频率限制

### 阶段 2: 付费 RPC
- 3-10倍性能提升
- 更稳定的连接
- 更大的数据传输限制

### 阶段 3: 专用节点
- 最高性能
- 无频率限制
- 适合高频交易场景

---

## ⚠️ **注意事项**

1. **配置生效**: 修改环境变量后需要重启应用
2. **监控告警**: 密切关注频率使用情况
3. **错误处理**: 遇到 429 错误会自动重试
4. **成本控制**: 付费 RPC 按请求数计费，注意成本
5. **备用方案**: 建议配置多个 RPC 端点作为备用

---

## 🔍 **故障排查**

### 常见错误

**429 Too Many Requests**
```
解决方案:
1. 检查当前配置是否匹配服务商限制
2. 增大 BATCH_DELAY_MS
3. 减小 BATCH_SIZE
4. 升级到付费服务
```

**连接超时**
```
解决方案:
1. 检查网络连接
2. 减少并发连接数
3. 增加重试次数
4. 更换 RPC 服务商
```

**数据量超限**
```
解决方案:
1. 添加更精确的过滤器
2. 减少单次请求的数据量
3. 分时段处理大量数据
4. 升级数据传输限制
```
