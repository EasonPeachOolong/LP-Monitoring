import { EnhancedConnection } from './enhanced-connection';
import { logger } from './logger';

/**
 * 频率限制监控器
 * 实时监控 RPC 使用情况，提供优化建议
 */
export class RateMonitor {
  private connection: EnhancedConnection;
  private monitorInterval: NodeJS.Timeout | null = null;
  private alertThresholds = {
    requests: 0.8,      // 80% 请求数阈值
    connections: 0.9,   // 90% 连接数阈值
    data: 0.8,          // 80% 数据量阈值
    queue: 5,           // 队列长度阈值
  };

  constructor(connection: EnhancedConnection) {
    this.connection = connection;
  }

  /**
   * 开始监控
   */
  start(intervalMs: number = 5000): void {
    if (this.monitorInterval) {
      this.stop();
    }

    console.log('📊 启动频率限制监控...');
    
    this.monitorInterval = setInterval(() => {
      this.checkStatus();
    }, intervalMs);
  }

  /**
   * 停止监控
   */
  stop(): void {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
      console.log('📊 频率限制监控已停止');
    }
  }

  /**
   * 检查当前状态
   */
  private checkStatus(): void {
    const status = this.connection.getStatus();
    const rateLimiter = status.rateLimiter;
    
    // 计算使用率
    const usage = {
      requests: rateLimiter.totalRequests / rateLimiter.limits.maxRequestsPer10s,
      connections: rateLimiter.activeConnections / rateLimiter.limits.maxConcurrentConnections,
      data: rateLimiter.dataUsageMB / rateLimiter.limits.maxDataPer30s,
      queue: rateLimiter.queueLength,
    };

    // 检查是否需要告警
    const alerts: string[] = [];
    
    if (usage.requests > this.alertThresholds.requests) {
      alerts.push(`请求数使用率过高: ${(usage.requests * 100).toFixed(1)}%`);
    }
    
    if (usage.connections > this.alertThresholds.connections) {
      alerts.push(`连接数使用率过高: ${(usage.connections * 100).toFixed(1)}%`);
    }
    
    if (usage.data > this.alertThresholds.data) {
      alerts.push(`数据量使用率过高: ${(usage.data * 100).toFixed(1)}%`);
    }
    
    if (usage.queue > this.alertThresholds.queue) {
      alerts.push(`请求队列过长: ${usage.queue} 个等待`);
    }

    // 记录状态
    if (alerts.length > 0) {
      logger.warn('⚠️ 频率限制告警', {
        alerts,
        usage,
        current: {
          requests: rateLimiter.totalRequests,
          connections: rateLimiter.activeConnections,
          dataUsageMB: rateLimiter.dataUsageMB,
          queueLength: rateLimiter.queueLength,
        },
        limits: rateLimiter.limits,
      });
      
      // 提供优化建议
      this.provideSuggestions(usage);
    } else {
      logger.debug('📊 频率限制状态正常', {
        requests: `${rateLimiter.totalRequests}/${rateLimiter.limits.maxRequestsPer10s}`,
        connections: `${rateLimiter.activeConnections}/${rateLimiter.limits.maxConcurrentConnections}`,
        dataUsage: `${rateLimiter.dataUsageMB}MB/${rateLimiter.limits.maxDataPer30s}MB`,
        queue: rateLimiter.queueLength,
      });
    }
  }

  /**
   * 提供优化建议
   */
  private provideSuggestions(usage: any): void {
    const suggestions: string[] = [];
    
    if (usage.requests > 0.8) {
      suggestions.push('建议增大 BATCH_DELAY_MS 或减小 BATCH_SIZE');
      suggestions.push('考虑升级到付费 RPC 服务');
    }
    
    if (usage.connections > 0.8) {
      suggestions.push('减少并发 WebSocket 订阅数量');
      suggestions.push('增加连接复用');
    }
    
    if (usage.data > 0.8) {
      suggestions.push('添加更精确的 getProgramAccounts 过滤器');
      suggestions.push('减少单次请求的数据量');
    }
    
    if (usage.queue > 5) {
      suggestions.push('当前请求过于频繁，建议暂停非关键操作');
    }

    if (suggestions.length > 0) {
      logger.info('💡 优化建议:', suggestions);
    }
  }

  /**
   * 生成状态报告
   */
  generateReport(): {
    summary: string;
    details: any;
    recommendations: string[];
  } {
    const status = this.connection.getStatus();
    const rateLimiter = status.rateLimiter;
    
    const usage = {
      requests: rateLimiter.totalRequests / rateLimiter.limits.maxRequestsPer10s,
      connections: rateLimiter.activeConnections / rateLimiter.limits.maxConcurrentConnections,
      data: rateLimiter.dataUsageMB / rateLimiter.limits.maxDataPer30s,
    };
    
    const maxUsage = Math.max(usage.requests, usage.connections, usage.data);
    
    let summary: string;
    if (maxUsage < 0.5) {
      summary = '🟢 系统运行良好，频率限制充足';
    } else if (maxUsage < 0.8) {
      summary = '🟡 系统运行正常，接近频率限制';
    } else {
      summary = '🔴 系统接近频率限制，需要优化';
    }
    
    const recommendations: string[] = [];
    if (maxUsage > 0.7) {
      recommendations.push('考虑升级到付费 RPC 服务');
      recommendations.push('调整批量处理参数');
      recommendations.push('增加请求间延迟');
    }
    
    return {
      summary,
      details: {
        usage,
        current: rateLimiter,
        limits: rateLimiter.limits,
      },
      recommendations,
    };
  }
}
