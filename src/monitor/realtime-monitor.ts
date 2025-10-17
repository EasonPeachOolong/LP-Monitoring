import { Connection, PublicKey, Context, AccountInfo, Logs } from '@solana/web3.js';
import { PoolDatabase } from '../database';
import { PoolInfo, PoolEvent } from '../types/pool';
import { PROGRAM_IDS, getProgramInfo } from '../config/programs';
import { OrcaDecoder } from '../decoders/orca';
import { RaydiumDecoder } from '../decoders/raydium';
import { EnhancedConnection } from '../utils/enhanced-connection';
import { EventEmitter } from 'events';

/**
 * 实时池子监控器 - 使用 WebSocket 监听新池创建和更新
 */
export class RealtimeMonitor extends EventEmitter {
  private connection: EnhancedConnection;
  private database: PoolDatabase;
  private orcaDecoder: OrcaDecoder;
  private raydiumDecoder: RaydiumDecoder;
  private subscriptions: Map<string, number> = new Map();
  private isRunning: boolean = false;

  constructor(connection: EnhancedConnection, database: PoolDatabase) {
    super();
    this.connection = connection;
    this.database = database;
    this.orcaDecoder = new OrcaDecoder();
    this.raydiumDecoder = new RaydiumDecoder();
  }

  /**
   * 启动实时监控
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('⚠️ 监控器已在运行中');
      return;
    }

    console.log('🚀 启动实时池子监控...');
    this.isRunning = true;

    // 启动账户变化监听
    await this.startAccountMonitoring();
    
    // 启动日志监听
    await this.startLogMonitoring();

    console.log('✅ 实时监控已启动');
    this.emit('started');
  }

  /**
   * 停止监控
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;

    console.log('🛑 停止实时监控...');
    this.isRunning = false;

    // 取消所有订阅
    for (const [programId, subscriptionId] of this.subscriptions) {
      try {
        await this.connection.removeAccountChangeListener(subscriptionId);
        console.log(`取消订阅: ${programId}`);
      } catch (error) {
        console.error(`取消订阅失败 ${programId}:`, error);
      }
    }

    this.subscriptions.clear();
    console.log('✅ 监控已停止');
    this.emit('stopped');
  }

  /**
   * 启动账户变化监听 (programSubscribe)
   */
  private async startAccountMonitoring(): Promise<void> {
    console.log('📡 启动账户变化监听...');

    for (const [name, programId] of Object.entries(PROGRAM_IDS)) {
      try {
        const filters = this.buildFilters(programId);
        
        const subscriptionId = this.connection.onProgramAccountChange(
          programId,
          async (accountInfo, context) => {
            await this.handleAccountChange(programId, accountInfo, context);
          },
          'confirmed',
          filters.length > 0 ? filters : undefined
        );

        this.subscriptions.set(`${name}_account`, subscriptionId);
        console.log(`✅ 订阅 ${name} 账户变化: ${subscriptionId}`);
      } catch (error) {
        console.error(`❌ 订阅 ${name} 账户变化失败:`, error);
      }
    }
  }

  /**
   * 启动日志监听 (logsSubscribe)
   */
  private async startLogMonitoring(): Promise<void> {
    console.log('📋 启动交易日志监听...');

    for (const [name, programId] of Object.entries(PROGRAM_IDS)) {
      try {
        const subscriptionId = this.connection.onLogs(
          programId,
          async (logs, context) => {
            await this.handleLogs(programId, logs, context);
          },
          'confirmed'
        );

        this.subscriptions.set(`${name}_logs`, subscriptionId);
        console.log(`✅ 订阅 ${name} 交易日志: ${subscriptionId}`);
      } catch (error) {
        console.error(`❌ 订阅 ${name} 日志失败:`, error);
      }
    }
  }

  /**
   * 处理账户变化事件
   */
  private async handleAccountChange(
    programId: PublicKey,
    accountInfo: { accountId: PublicKey; accountInfo: AccountInfo<Buffer> },
    context: Context
  ): Promise<void> {
    try {
      const poolAddress = accountInfo.accountId.toBase58();
      const programInfo = getProgramInfo(programId);
      
      if (!programInfo) return;

      console.log(`📝 检测到账户变化: ${poolAddress} (${programInfo.name})`);

      // 解码池子数据
      const poolInfo = await this.decodePoolAccount(
        poolAddress,
        accountInfo.accountInfo,
        programId,
        context.slot
      );

      if (poolInfo) {
        // 检查是否为新池子
        const existingPool = await this.database.getPool(poolAddress);
        const isNewPool = !existingPool;

        // 保存到数据库
        await this.database.upsertPool(poolInfo);

        // 发出事件
        const event: PoolEvent = {
          type: isNewPool ? 'POOL_CREATED' : 'POOL_UPDATED',
          poolInfo,
          timestamp: new Date(),
          slot: context.slot,
        };

        this.emit('poolEvent', event);

        if (isNewPool) {
          console.log(`🎉 发现新池子: ${poolAddress}`);
          console.log(`  程序: ${programInfo.name}`);
          console.log(`  Token A: ${poolInfo.tokenA.mint}`);
          console.log(`  Token B: ${poolInfo.tokenB.mint}`);
          console.log(`  费率: ${poolInfo.fee} bps`);
        }
      }
    } catch (error) {
      console.error('处理账户变化失败:', error);
    }
  }

  /**
   * 处理交易日志事件
   */
  private async handleLogs(
    programId: PublicKey,
    logs: Logs,
    context: Context
  ): Promise<void> {
    try {
      const programInfo = getProgramInfo(programId);
      if (!programInfo) return;

      // 检查是否包含池子初始化相关的日志
      const isPoolCreation = logs.logs.some(log => 
        /Initialize.*Pool/i.test(log) || 
        /CreatePool/i.test(log) ||
        /InitPool/i.test(log)
      );

      if (isPoolCreation) {
        console.log(`🔔 检测到池子创建日志: ${logs.signature} (${programInfo.name})`);
        
        // 获取交易详情来解析新创建的池子地址
        try {
          const transaction = await this.connection.getTransaction(logs.signature, {
            commitment: 'confirmed',
            maxSupportedTransactionVersion: 0,
          });

          if (transaction) {
            await this.parsePoolCreationTransaction(
              transaction,
              programId,
              context.slot,
              logs.signature
            );
          }
        } catch (error) {
          console.error(`获取交易详情失败 ${logs.signature}:`, error);
        }
      }
    } catch (error) {
      console.error('处理日志失败:', error);
    }
  }

  /**
   * 解析池子创建交易
   */
  private async parsePoolCreationTransaction(
    transaction: any,
    programId: PublicKey,
    slot: number,
    signature: string
  ): Promise<void> {
    try {
      // 从交易中提取新创建的账户地址
      const newAccounts = transaction.meta?.postBalances?.map((_: any, index: number) => {
        return transaction.transaction.message.accountKeys[index];
      }) || [];

      // 检查这些账户是否为池子账户
      for (const accountKey of newAccounts) {
        if (!accountKey) continue;
        
        try {
          const accountInfo = await this.connection.getAccountInfo(new PublicKey(accountKey));
          if (accountInfo && accountInfo.owner.equals(programId)) {
            const poolInfo = await this.decodePoolAccount(
              accountKey,
              accountInfo,
              programId,
              slot
            );

            if (poolInfo) {
              poolInfo.createdTx = signature;
              await this.database.upsertPool(poolInfo);

              const event: PoolEvent = {
                type: 'POOL_CREATED',
                poolInfo,
                timestamp: new Date(),
                slot,
                signature,
              };

              this.emit('poolEvent', event);
              console.log(`🎊 通过日志发现新池子: ${accountKey}`);
            }
          }
        } catch (error) {
          // 忽略获取账户信息失败的情况
        }
      }
    } catch (error) {
      console.error('解析池子创建交易失败:', error);
    }
  }

  /**
   * 解码池子账户数据（复用扫描器逻辑）
   */
  private async decodePoolAccount(
    poolAddress: string,
    accountInfo: AccountInfo<Buffer>,
    programId: PublicKey,
    slot: number
  ): Promise<PoolInfo | null> {
    const programIdStr = programId.toBase58();

    try {
      switch (programIdStr) {
        case PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58(): {
          const whirlpoolData = this.orcaDecoder.decodeWhirlpool(accountInfo);
          if (whirlpoolData) {
            return this.orcaDecoder.toPoolInfo(poolAddress, whirlpoolData, slot);
          }
          break;
        }

        case PROGRAM_IDS.RAYDIUM_CLMM.toBase58(): {
          const poolData = this.raydiumDecoder.decodePool(accountInfo);
          if (poolData) {
            return this.raydiumDecoder.toPoolInfo(poolAddress, poolData, slot);
          }
          break;
        }

        default:
          console.warn(`暂不支持实时解码: ${getProgramInfo(programId)?.name}`);
      }
    } catch (error) {
      console.error(`实时解码池子失败:`, error);
    }

    return null;
  }

  /**
   * 构建监听过滤器
   */
  private buildFilters(programId: PublicKey): any[] {
    const programIdStr = programId.toBase58();
    
    switch (programIdStr) {
      case PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58():
        return this.orcaDecoder.getFilters();
      
      case PROGRAM_IDS.RAYDIUM_CLMM.toBase58():
        return this.raydiumDecoder.getFilters();
      
      default:
        return [];
    }
  }

  /**
   * 获取监控状态
   */
  getStatus(): {
    isRunning: boolean;
    subscriptionCount: number;
    uptime: number;
  } {
    return {
      isRunning: this.isRunning,
      subscriptionCount: this.subscriptions.size,
      uptime: this.isRunning ? Date.now() : 0,
    };
  }
}
