import { RateLimitConfig } from '../config/rate-limits';
import { logger } from './logger';

/**
 * 请求统计接口
 */
interface RequestStats {
  count: number;
  dataSize: number; // bytes
  lastReset: number; // timestamp
}

/**
 * RPC 频率限制器
 * 实现多维度的频率控制，防止触发 429 错误
 */
export class RateLimiter {
  private config: RateLimitConfig;
  
  // 请求计数器
  private totalRequests: RequestStats = { count: 0, dataSize: 0, lastReset: Date.now() };
  private methodRequests: Map<string, RequestStats> = new Map();
  
  // 连接管理
  private activeConnections: number = 0;
  private connectionCreations: RequestStats = { count: 0, dataSize: 0, lastReset: Date.now() };
  
  // 数据传输统计
  private dataTransfer: RequestStats = { count: 0, dataSize: 0, lastReset: Date.now() };
  
  // 请求队列
  private requestQueue: Array<{
    method: string;
    resolve: () => void;
    reject: (error: Error) => void;
    timestamp: number;
  }> = [];
  
  private isProcessingQueue: boolean = false;

  constructor(config: RateLimitConfig) {
    this.config = config;
    
    // 定期重置计数器
    setInterval(() => this.resetCounters(), 1000); // 每秒检查一次
    
    logger.info('频率限制器已初始化', {
      maxRequestsPer10s: config.maxRequestsPer10s,
      maxConcurrentConnections: config.maxConcurrentConnections,
    });
  }

  /**
   * 等待请求许可
   */
  async waitForPermission(method: string, estimatedDataSize: number = 0): Promise<void> {
    return new Promise((resolve, reject) => {
      // 检查是否可以立即执行
      if (this.canExecuteNow(method, estimatedDataSize)) {
        this.recordRequest(method, estimatedDataSize);
        resolve();
        return;
      }

      // 加入队列等待
      this.requestQueue.push({
        method,
        resolve: () => {
          this.recordRequest(method, estimatedDataSize);
          resolve();
        },
        reject,
        timestamp: Date.now(),
      });

      // 启动队列处理
      this.processQueue();
      
      // 设置超时
      setTimeout(() => {
        const index = this.requestQueue.findIndex(req => req.resolve === resolve);
        if (index !== -1) {
          this.requestQueue.splice(index, 1);
          reject(new Error(`请求等待超时: ${method}`));
        }
      }, 30000); // 30秒超时
    });
  }

  /**
   * 检查是否可以立即执行请求
   */
  private canExecuteNow(method: string, estimatedDataSize: number): boolean {
    const now = Date.now();
    
    // 检查总请求数限制
    if (this.totalRequests.count >= this.config.maxRequestsPer10s) {
      return false;
    }
    
    // 检查方法级别限制
    const methodStats = this.methodRequests.get(method);
    if (methodStats && methodStats.count >= this.config.maxRpcMethodPer10s) {
      return false;
    }
    
    // 检查并发连接数
    if (this.activeConnections >= this.config.maxConcurrentConnections) {
      return false;
    }
    
    // 检查连接创建频率
    if (this.connectionCreations.count >= this.config.maxConnectionsPer10s) {
      return false;
    }
    
    // 检查数据传输量 (30秒窗口)
    const dataLimitBytes = this.config.maxDataPer30s * 1024 * 1024; // MB to bytes
    if (this.dataTransfer.dataSize + estimatedDataSize > dataLimitBytes) {
      return false;
    }
    
    return true;
  }

  /**
   * 记录请求
   */
  private recordRequest(method: string, dataSize: number): void {
    const now = Date.now();
    
    // 记录总请求
    this.totalRequests.count++;
    this.totalRequests.dataSize += dataSize;
    
    // 记录方法级请求
    if (!this.methodRequests.has(method)) {
      this.methodRequests.set(method, { count: 0, dataSize: 0, lastReset: now });
    }
    const methodStats = this.methodRequests.get(method)!;
    methodStats.count++;
    methodStats.dataSize += dataSize;
    
    // 记录数据传输
    this.dataTransfer.dataSize += dataSize;
  }

  /**
   * 记录连接创建
   */
  recordConnectionCreated(): void {
    this.activeConnections++;
    this.connectionCreations.count++;
    
    logger.debug('连接已创建', {
      active: this.activeConnections,
      createdIn10s: this.connectionCreations.count,
    });
  }

  /**
   * 记录连接关闭
   */
  recordConnectionClosed(): void {
    this.activeConnections = Math.max(0, this.activeConnections - 1);
    
    logger.debug('连接已关闭', {
      active: this.activeConnections,
    });
  }

  /**
   * 处理请求队列
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.requestQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.requestQueue.length > 0) {
      const request = this.requestQueue[0];
      
      // 检查请求是否过期 (超过30秒)
      if (Date.now() - request.timestamp > 30000) {
        this.requestQueue.shift();
        request.reject(new Error('请求已过期'));
        continue;
      }

      // 检查是否可以执行
      if (this.canExecuteNow(request.method, 0)) {
        this.requestQueue.shift();
        request.resolve();
      } else {
        // 等待一段时间后再检查
        await this.sleep(this.config.batchDelayMs);
        continue;
      }
    }

    this.isProcessingQueue = false;
  }

  /**
   * 重置计数器
   */
  private resetCounters(): void {
    const now = Date.now();
    
    // 重置10秒窗口的计数器
    if (now - this.totalRequests.lastReset >= 10000) {
      this.totalRequests = { count: 0, dataSize: 0, lastReset: now };
      
      // 重置方法级计数器
      for (const [method, stats] of this.methodRequests.entries()) {
        if (now - stats.lastReset >= 10000) {
          this.methodRequests.set(method, { count: 0, dataSize: 0, lastReset: now });
        }
      }
      
      // 重置连接创建计数器
      if (now - this.connectionCreations.lastReset >= 10000) {
        this.connectionCreations = { count: 0, dataSize: 0, lastReset: now };
      }
    }
    
    // 重置30秒窗口的数据传输计数器
    if (now - this.dataTransfer.lastReset >= 30000) {
      this.dataTransfer = { count: 0, dataSize: 0, lastReset: now };
    }
  }

  /**
   * 批量执行请求 (带频率控制)
   */
  async executeBatch<T>(
    items: T[],
    executor: (item: T) => Promise<any>,
    method: string = 'batch'
  ): Promise<any[]> {
    const results: any[] = [];
    const errors: any[] = [];
    
    logger.info(`开始批量执行 ${items.length} 个 ${method} 请求`);
    
    for (let i = 0; i < items.length; i += this.config.batchSize) {
      const batch = items.slice(i, i + this.config.batchSize);
      
      logger.debug(`执行批次 ${Math.floor(i / this.config.batchSize) + 1}/${Math.ceil(items.length / this.config.batchSize)}`);
      
      // 等待许可
      await this.waitForPermission(method);
      
      try {
        // 执行当前批次
        const batchPromises = batch.map(async (item, index) => {
          try {
            // 为每个请求添加小延迟，避免瞬间并发
            if (index > 0) {
              await this.sleep(50); // 50ms 间隔
            }
            return await executor(item);
          } catch (error) {
            errors.push({ item, error });
            return null;
          }
        });
        
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults.filter(r => r !== null));
        
      } catch (error) {
        logger.error(`批次执行失败:`, error);
        errors.push({ batch, error });
      }
      
      // 批次间延迟
      if (i + this.config.batchSize < items.length) {
        await this.sleep(this.config.batchDelayMs);
      }
    }
    
    if (errors.length > 0) {
      logger.warn(`批量执行完成，${errors.length} 个错误`, {
        totalItems: items.length,
        successCount: results.length,
        errorCount: errors.length,
      });
    } else {
      logger.info(`批量执行完成: ${results.length}/${items.length}`);
    }
    
    return results;
  }

  /**
   * 带重试的请求执行
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    method: string,
    estimatedDataSize: number = 0
  ): Promise<T> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        // 等待许可
        await this.waitForPermission(method, estimatedDataSize);
        
        // 执行操作
        const result = await operation();
        
        if (attempt > 1) {
          logger.info(`重试成功: ${method} (第${attempt}次尝试)`);
        }
        
        return result;
        
      } catch (error: any) {
        lastError = error;
        
        // 检查是否为频率限制错误
        const isRateLimit = error.message?.includes('429') || 
                           error.message?.includes('Too Many Requests') ||
                           error.message?.includes('rate limit');
        
        if (isRateLimit) {
          const delay = this.config.retryDelayMs * Math.pow(this.config.backoffMultiplier, attempt - 1);
          logger.warn(`遇到频率限制，等待 ${delay}ms 后重试 (${attempt}/${this.config.retryAttempts})`, {
            method,
            error: error.message,
          });
          await this.sleep(delay);
        } else if (attempt < this.config.retryAttempts) {
          // 非频率限制错误，短暂延迟后重试
          logger.warn(`请求失败，重试中 (${attempt}/${this.config.retryAttempts}):`, error.message);
          await this.sleep(this.config.retryDelayMs);
        }
      }
    }
    
    throw lastError || new Error(`${method} 重试失败`);
  }

  /**
   * 获取当前状态
   */
  getStatus(): {
    totalRequests: number;
    activeConnections: number;
    queueLength: number;
    dataUsageMB: number;
    limits: RateLimitConfig;
  } {
    return {
      totalRequests: this.totalRequests.count,
      activeConnections: this.activeConnections,
      queueLength: this.requestQueue.length,
      dataUsageMB: Math.round(this.dataTransfer.dataSize / (1024 * 1024) * 100) / 100,
      limits: this.config,
    };
  }

  /**
   * 估算请求数据大小
   */
  estimateRequestSize(method: string, params?: any): number {
    // 基础请求大小估算 (bytes)
    const baseSizes: Record<string, number> = {
      'getProgramAccounts': 50 * 1024,    // 50KB per account average
      'getAccountInfo': 2 * 1024,         // 2KB
      'getTransaction': 5 * 1024,         // 5KB
      'getSlot': 100,                     // 100 bytes
      'getBlockHeight': 100,              // 100 bytes
      'getVersion': 200,                  // 200 bytes
    };
    
    let size = baseSizes[method] || 1024; // 默认 1KB
    
    // 根据参数调整大小
    if (method === 'getProgramAccounts' && params?.filters) {
      // 过滤器越多，返回数据越少
      size = Math.max(size * 0.1, 1024);
    }
    
    return size;
  }

  /**
   * 检查是否接近限制
   */
  isNearLimit(): boolean {
    const now = Date.now();
    const usage = {
      requests: this.totalRequests.count / this.config.maxRequestsPer10s,
      connections: this.activeConnections / this.config.maxConcurrentConnections,
      data: this.dataTransfer.dataSize / (this.config.maxDataPer30s * 1024 * 1024),
    };
    
    return Math.max(usage.requests, usage.connections, usage.data) > 0.8; // 80% 阈值
  }

  /**
   * 获取建议的延迟时间
   */
  getSuggestedDelay(): number {
    if (this.isNearLimit()) {
      return this.config.batchDelayMs * 2; // 接近限制时加倍延迟
    }
    return this.config.batchDelayMs;
  }

  /**
   * 睡眠函数
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 更新配置 (运行时调整)
   */
  updateConfig(newConfig: Partial<RateLimitConfig>): void {
    this.config = { ...this.config, ...newConfig };
    logger.info('频率限制配置已更新', newConfig);
  }

  /**
   * 清空队列 (紧急情况)
   */
  clearQueue(): void {
    const queueLength = this.requestQueue.length;
    this.requestQueue.forEach(req => {
      req.reject(new Error('队列已清空'));
    });
    this.requestQueue = [];
    logger.warn(`已清空请求队列: ${queueLength} 个请求`);
  }
}
