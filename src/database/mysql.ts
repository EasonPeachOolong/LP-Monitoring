import mysql from 'mysql2/promise';
import { PoolInfo, ScanStats } from '../types/pool';
import { logger } from '../utils/logger';

export class PoolDatabase {
  private connection: mysql.PoolConnection | null = null;
  private pool: mysql.Pool;

  constructor(config?: {
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    database?: string;
  }) {
    // 默认配置
    const dbConfig = {
      host: config?.host || process.env.MYSQL_HOST || 'localhost',
      port: config?.port || parseInt(process.env.MYSQL_PORT || '3306'),
      user: config?.user || process.env.MYSQL_USER || 'root',
      password: config?.password || process.env.MYSQL_PASSWORD || '',
      database: config?.database || process.env.MYSQL_DATABASE || 'solana_lp_monitoring',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      acquireTimeout: 60000,
      timeout: 60000,
    };

    this.pool = mysql.createPool(dbConfig);
    logger.info('MySQL 连接池已创建', { host: dbConfig.host, database: dbConfig.database });
  }

  /**
   * 初始化数据库和表
   */
  async initialize(): Promise<void> {
    try {
      this.connection = await this.pool.getConnection();
      
      // 创建数据库（如果不存在）
      const dbName = process.env.MYSQL_DATABASE || 'solana_lp_monitoring';
      await this.connection.execute(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
      await this.connection.query(`USE \`${dbName}\``);
      
      await this.createTables();
      logger.info('数据库初始化完成');
      
    } catch (error) {
      logger.error('数据库初始化失败:', error);
      throw error;
    } finally {
      if (this.connection) {
        this.connection.release();
        this.connection = null;
      }
    }
  }

  /**
   * 创建所有必要的表
   */
  private async createTables(): Promise<void> {
    if (!this.connection) throw new Error('数据库连接未建立');

    // 池子主表
    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS pools (
        pool_address VARCHAR(44) PRIMARY KEY,
        program_id VARCHAR(44) NOT NULL,
        program_name VARCHAR(100) NOT NULL,
        pool_type VARCHAR(20) NOT NULL,
        token_a_mint VARCHAR(44) NOT NULL,
        token_a_vault VARCHAR(44),
        token_a_decimals INT,
        token_a_symbol VARCHAR(20),
        token_b_mint VARCHAR(44) NOT NULL,
        token_b_vault VARCHAR(44),
        token_b_decimals INT,
        token_b_symbol VARCHAR(20),
        fee INT,
        tick_spacing INT,
        sqrt_price TEXT,
        liquidity TEXT,
        tvl DECIMAL(20,8),
        created_slot BIGINT NOT NULL,
        created_at DATETIME NOT NULL,
        created_tx VARCHAR(88),
        is_active BOOLEAN DEFAULT TRUE,
        last_updated DATETIME NOT NULL,
        raw_data JSON,
        INDEX idx_program_id (program_id),
        INDEX idx_tokens (token_a_mint, token_b_mint),
        INDEX idx_created_at (created_at),
        INDEX idx_is_active (is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 扫描统计表
    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS scan_stats (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scan_time DATETIME NOT NULL,
        total_pools INT NOT NULL,
        new_pools INT NOT NULL,
        updated_pools INT NOT NULL,
        error_count INT NOT NULL,
        scan_duration INT NOT NULL,
        last_scan_slot BIGINT NOT NULL,
        program_stats JSON,
        INDEX idx_scan_time (scan_time)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 监听事件表
    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS pool_events (
        id INT AUTO_INCREMENT PRIMARY KEY,
        event_type VARCHAR(20) NOT NULL,
        pool_address VARCHAR(44) NOT NULL,
        slot BIGINT NOT NULL,
        signature VARCHAR(88),
        timestamp DATETIME NOT NULL,
        event_data JSON,
        INDEX idx_pool_address (pool_address),
        INDEX idx_timestamp (timestamp),
        INDEX idx_event_type (event_type)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 流动性区间表
    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS liquidity_positions (
        position_address VARCHAR(44) PRIMARY KEY,
        pool_address VARCHAR(44) NOT NULL,
        owner VARCHAR(44) NOT NULL,
        tick_lower_index INT NOT NULL,
        tick_upper_index INT NOT NULL,
        liquidity TEXT NOT NULL,
        price_range_lower DECIMAL(30,10),
        price_range_upper DECIMAL(30,10),
        fee_growth_checkpoint_a TEXT,
        fee_growth_checkpoint_b TEXT,
        tokens_owed_a TEXT,
        tokens_owed_b TEXT,
        created_at DATETIME NOT NULL,
        last_updated DATETIME NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        raw_data JSON,
        INDEX idx_pool_address (pool_address),
        INDEX idx_owner (owner),
        INDEX idx_tick_range (tick_lower_index, tick_upper_index),
        INDEX idx_price_range (price_range_lower, price_range_upper),
        INDEX idx_is_active (is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 流动性分布快照表 (用于快速查询)
    await this.connection.execute(`
      CREATE TABLE IF NOT EXISTS liquidity_distribution_snapshots (
        id INT AUTO_INCREMENT PRIMARY KEY,
        pool_address VARCHAR(44) NOT NULL,
        snapshot_time DATETIME NOT NULL,
        total_positions INT NOT NULL,
        total_liquidity TEXT NOT NULL,
        price_ranges JSON NOT NULL,
        INDEX idx_pool_address (pool_address),
        INDEX idx_snapshot_time (snapshot_time),
        UNIQUE KEY unique_pool_snapshot (pool_address, snapshot_time)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    logger.info('数据库表创建完成');
  }

  /**
   * 插入或更新池子信息
   */
  async upsertPool(pool: PoolInfo): Promise<void> {
    const connection = await this.pool.getConnection();
    
    try {
      await connection.execute(`
        INSERT INTO pools (
          pool_address, program_id, program_name, pool_type,
          token_a_mint, token_a_vault, token_a_decimals, token_a_symbol,
          token_b_mint, token_b_vault, token_b_decimals, token_b_symbol,
          fee, tick_spacing, sqrt_price, liquidity, tvl,
          created_slot, created_at, created_tx, is_active, last_updated, raw_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          liquidity = VALUES(liquidity),
          sqrt_price = VALUES(sqrt_price),
          tvl = VALUES(tvl),
          is_active = VALUES(is_active),
          last_updated = VALUES(last_updated),
          raw_data = VALUES(raw_data)
      `, [
        pool.poolAddress,
        pool.programId,
        pool.programName,
        pool.poolType,
        pool.tokenA.mint,
        pool.tokenA.vault,
        pool.tokenA.decimals,
        pool.tokenA.symbol,
        pool.tokenB.mint,
        pool.tokenB.vault,
        pool.tokenB.decimals,
        pool.tokenB.symbol,
        pool.fee,
        pool.tickSpacing,
        pool.sqrtPrice,
        pool.liquidity,
        pool.tvl,
        pool.createdSlot,
        pool.createdAt,
        pool.createdTx,
        pool.isActive ? 1 : 0,
        pool.lastUpdated,
        JSON.stringify(pool)
      ]);
    } finally {
      connection.release();
    }
  }

  /**
   * 批量插入池子
   */
  async upsertPools(pools: PoolInfo[]): Promise<void> {
    if (pools.length === 0) return;

    const connection = await this.pool.getConnection();
    
    try {
      await connection.beginTransaction();

      const batchSize = 100; // MySQL 批量插入建议大小
      
      for (let i = 0; i < pools.length; i += batchSize) {
        const batch = pools.slice(i, i + batchSize);
        const values = batch.map(pool => [
          pool.poolAddress,
          pool.programId,
          pool.programName,
          pool.poolType,
          pool.tokenA.mint,
          pool.tokenA.vault,
          pool.tokenA.decimals,
          pool.tokenA.symbol,
          pool.tokenB.mint,
          pool.tokenB.vault,
          pool.tokenB.decimals,
          pool.tokenB.symbol,
          pool.fee,
          pool.tickSpacing,
          pool.sqrtPrice,
          pool.liquidity,
          pool.tvl,
          pool.createdSlot,
          pool.createdAt,
          pool.createdTx,
          pool.isActive ? 1 : 0,
          pool.lastUpdated,
          JSON.stringify(pool)
        ]);

        const placeholders = values.map(() => '(?' + ',?'.repeat(22) + ')').join(',');
        const flatValues = values.flat();

        await connection.execute(`
          INSERT INTO pools (
            pool_address, program_id, program_name, pool_type,
            token_a_mint, token_a_vault, token_a_decimals, token_a_symbol,
            token_b_mint, token_b_vault, token_b_decimals, token_b_symbol,
            fee, tick_spacing, sqrt_price, liquidity, tvl,
            created_slot, created_at, created_tx, is_active, last_updated, raw_data
          ) VALUES ${placeholders}
          ON DUPLICATE KEY UPDATE
            liquidity = VALUES(liquidity),
            sqrt_price = VALUES(sqrt_price),
            tvl = VALUES(tvl),
            is_active = VALUES(is_active),
            last_updated = VALUES(last_updated),
            raw_data = VALUES(raw_data)
        `, flatValues);
      }

      await connection.commit();
      logger.info(`批量插入完成: ${pools.length} 个池子`);
      
    } catch (error) {
      await connection.rollback();
      logger.error('批量插入失败:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * 获取池子信息
   */
  async getPool(poolAddress: string): Promise<PoolInfo | null> {
    const connection = await this.pool.getConnection();
    
    try {
      const [rows] = await connection.execute(
        'SELECT * FROM pools WHERE pool_address = ?',
        [poolAddress]
      );
      
      const poolRows = rows as any[];
      if (poolRows.length === 0) return null;
      
      return this.rowToPoolInfo(poolRows[0]);
    } finally {
      connection.release();
    }
  }

  /**
   * 按程序查询池子
   */
  async getPoolsByProgram(programId: string, limit: number = 100): Promise<PoolInfo[]> {
    const connection = await this.pool.getConnection();
    
    try {
      const [rows] = await connection.execute(
        `SELECT * FROM pools WHERE program_id = ? ORDER BY created_at DESC LIMIT ${limit}`,
        [programId]
      );
      
      const poolRows = rows as any[];
      return poolRows.map(row => this.rowToPoolInfo(row));
    } finally {
      connection.release();
    }
  }

  /**
   * 获取最新创建的池子
   */
  async getRecentPools(limit: number = 50): Promise<PoolInfo[]> {
    const connection = await this.pool.getConnection();
    
    try {
      const [rows] = await connection.execute(
        `SELECT * FROM pools WHERE is_active = TRUE ORDER BY created_at DESC LIMIT ${limit}`,
        []
      );
      
      const poolRows = rows as any[];
      return poolRows.map(row => this.rowToPoolInfo(row));
    } finally {
      connection.release();
    }
  }

  /**
   * 按Token对查询池子
   */
  async getPoolsByTokenPair(tokenA: string, tokenB: string): Promise<PoolInfo[]> {
    const connection = await this.pool.getConnection();
    
    try {
      const [rows] = await connection.execute(`
        SELECT * FROM pools 
        WHERE (token_a_mint = ? AND token_b_mint = ?) 
           OR (token_a_mint = ? AND token_b_mint = ?)
        ORDER BY created_at DESC
      `, [tokenA, tokenB, tokenB, tokenA]);
      
      const poolRows = rows as any[];
      return poolRows.map(row => this.rowToPoolInfo(row));
    } finally {
      connection.release();
    }
  }

  /**
   * 保存扫描统计
   */
  async saveScanStats(stats: ScanStats): Promise<void> {
    const connection = await this.pool.getConnection();
    
    try {
      await connection.execute(`
        INSERT INTO scan_stats (
          scan_time, total_pools, new_pools, updated_pools, 
          error_count, scan_duration, last_scan_slot, program_stats
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        new Date(),
        stats.totalPools,
        stats.newPools,
        stats.updatedPools,
        stats.errorCount,
        stats.scanDuration,
        stats.lastScanSlot,
        JSON.stringify(stats.programStats)
      ]);
    } finally {
      connection.release();
    }
  }

  /**
   * 获取统计信息
   */
  async getStats(): Promise<{
    totalPools: number;
    programBreakdown: Record<string, number>;
    recentActivity: number;
  }> {
    const connection = await this.pool.getConnection();
    
    try {
      // 总池子数
      const [totalRows] = await connection.execute(
        'SELECT COUNT(*) as total FROM pools WHERE is_active = TRUE'
      );
      const total = (totalRows as any[])[0].total;

      // 按程序分组统计
      const [programRows] = await connection.execute(`
        SELECT program_name, COUNT(*) as count 
        FROM pools 
        WHERE is_active = TRUE 
        GROUP BY program_name
      `);

      // 24小时内新增
      const [recentRows] = await connection.execute(`
        SELECT COUNT(*) as recent 
        FROM pools 
        WHERE is_active = TRUE AND created_at > DATE_SUB(NOW(), INTERVAL 1 DAY)
      `);

      const programBreakdown: Record<string, number> = {};
      (programRows as any[]).forEach(row => {
        programBreakdown[row.program_name] = row.count;
      });

      return {
        totalPools: total,
        programBreakdown,
        recentActivity: (recentRows as any[])[0].recent
      };
    } finally {
      connection.release();
    }
  }

  /**
   * 将数据库行转换为 PoolInfo
   */
  private rowToPoolInfo(row: any): PoolInfo {
    return {
      poolAddress: row.pool_address,
      programId: row.program_id,
      programName: row.program_name,
      poolType: row.pool_type,
      tokenA: {
        mint: row.token_a_mint,
        vault: row.token_a_vault,
        decimals: row.token_a_decimals,
        symbol: row.token_a_symbol,
      },
      tokenB: {
        mint: row.token_b_mint,
        vault: row.token_b_vault,
        decimals: row.token_b_decimals,
        symbol: row.token_b_symbol,
      },
      fee: row.fee,
      tickSpacing: row.tick_spacing,
      sqrtPrice: row.sqrt_price,
      liquidity: row.liquidity,
      tvl: row.tvl,
      createdSlot: row.created_slot,
      createdAt: new Date(row.created_at),
      createdTx: row.created_tx,
      isActive: Boolean(row.is_active),
      lastUpdated: new Date(row.last_updated),
    };
  }

  /**
   * 关闭数据库连接
   */
  async close(): Promise<void> {
    await this.pool.end();
    logger.info('MySQL 连接池已关闭');
  }
}
