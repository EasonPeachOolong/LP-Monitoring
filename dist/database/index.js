"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PoolDatabase = void 0;
const sqlite3_1 = __importDefault(require("sqlite3"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
class PoolDatabase {
    constructor(dbPath = './data/pools.db') {
        // 确保数据目录存在
        const dir = path_1.default.dirname(dbPath);
        if (!fs_1.default.existsSync(dir)) {
            fs_1.default.mkdirSync(dir, { recursive: true });
        }
        this.db = new sqlite3_1.default.Database(dbPath);
        this.initTables();
    }
    initTables() {
        // 池子主表
        this.db.run(`
      CREATE TABLE IF NOT EXISTS pools (
        pool_address TEXT PRIMARY KEY,
        program_id TEXT NOT NULL,
        program_name TEXT NOT NULL,
        pool_type TEXT NOT NULL,
        token_a_mint TEXT NOT NULL,
        token_a_vault TEXT,
        token_a_decimals INTEGER,
        token_a_symbol TEXT,
        token_b_mint TEXT NOT NULL,
        token_b_vault TEXT,
        token_b_decimals INTEGER,
        token_b_symbol TEXT,
        fee INTEGER,
        tick_spacing INTEGER,
        sqrt_price TEXT,
        liquidity TEXT,
        tvl REAL,
        created_slot INTEGER NOT NULL,
        created_at DATETIME NOT NULL,
        created_tx TEXT,
        is_active BOOLEAN DEFAULT 1,
        last_updated DATETIME NOT NULL,
        raw_data TEXT -- JSON格式存储原始解码数据
      )
    `);
        // 扫描统计表
        this.db.run(`
      CREATE TABLE IF NOT EXISTS scan_stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scan_time DATETIME NOT NULL,
        total_pools INTEGER NOT NULL,
        new_pools INTEGER NOT NULL,
        updated_pools INTEGER NOT NULL,
        error_count INTEGER NOT NULL,
        scan_duration INTEGER NOT NULL,
        last_scan_slot INTEGER NOT NULL,
        program_stats TEXT -- JSON格式
      )
    `);
        // 监听事件表
        this.db.run(`
      CREATE TABLE IF NOT EXISTS pool_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        pool_address TEXT NOT NULL,
        slot INTEGER NOT NULL,
        signature TEXT,
        timestamp DATETIME NOT NULL,
        event_data TEXT -- JSON格式
      )
    `);
        // 创建索引
        this.db.run('CREATE INDEX IF NOT EXISTS idx_pools_program ON pools(program_id)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_pools_tokens ON pools(token_a_mint, token_b_mint)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_pools_created ON pools(created_at)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_events_pool ON pool_events(pool_address)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_events_time ON pool_events(timestamp)');
    }
    /**
     * 插入或更新池子信息
     */
    async upsertPool(pool) {
        return new Promise((resolve, reject) => {
            const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO pools (
          pool_address, program_id, program_name, pool_type,
          token_a_mint, token_a_vault, token_a_decimals, token_a_symbol,
          token_b_mint, token_b_vault, token_b_decimals, token_b_symbol,
          fee, tick_spacing, sqrt_price, liquidity, tvl,
          created_slot, created_at, created_tx, is_active, last_updated, raw_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
            stmt.run([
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
                pool.createdAt.toISOString(),
                pool.createdTx,
                pool.isActive ? 1 : 0,
                pool.lastUpdated.toISOString(),
                JSON.stringify(pool)
            ], function (err) {
                if (err)
                    reject(err);
                else
                    resolve();
            });
            stmt.finalize();
        });
    }
    /**
     * 批量插入池子
     */
    async upsertPools(pools) {
        return new Promise((resolve, reject) => {
            this.db.serialize(() => {
                this.db.run('BEGIN TRANSACTION');
                const stmt = this.db.prepare(`
          INSERT OR REPLACE INTO pools (
            pool_address, program_id, program_name, pool_type,
            token_a_mint, token_a_vault, token_a_decimals, token_a_symbol,
            token_b_mint, token_b_vault, token_b_decimals, token_b_symbol,
            fee, tick_spacing, sqrt_price, liquidity, tvl,
            created_slot, created_at, created_tx, is_active, last_updated, raw_data
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
                let errorOccurred = false;
                let completed = 0;
                pools.forEach((pool) => {
                    stmt.run([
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
                        pool.createdAt.toISOString(),
                        pool.createdTx,
                        pool.isActive ? 1 : 0,
                        pool.lastUpdated.toISOString(),
                        JSON.stringify(pool)
                    ], (err) => {
                        if (err) {
                            errorOccurred = true;
                            console.error('Error inserting pool:', err);
                        }
                        completed++;
                        if (completed === pools.length) {
                            stmt.finalize();
                            if (errorOccurred) {
                                this.db.run('ROLLBACK');
                                reject(new Error('批量插入过程中发生错误'));
                            }
                            else {
                                this.db.run('COMMIT', (err) => {
                                    if (err)
                                        reject(err);
                                    else
                                        resolve();
                                });
                            }
                        }
                    });
                });
            });
        });
    }
    /**
     * 获取池子信息
     */
    async getPool(poolAddress) {
        return new Promise((resolve, reject) => {
            this.db.get('SELECT * FROM pools WHERE pool_address = ?', [poolAddress], (err, row) => {
                if (err)
                    reject(err);
                else if (!row)
                    resolve(null);
                else
                    resolve(this.rowToPoolInfo(row));
            });
        });
    }
    /**
     * 按程序查询池子
     */
    async getPoolsByProgram(programId, limit = 100) {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM pools WHERE program_id = ? ORDER BY created_at DESC LIMIT ?', [programId, limit], (err, rows) => {
                if (err)
                    reject(err);
                else
                    resolve(rows.map(row => this.rowToPoolInfo(row)));
            });
        });
    }
    /**
     * 获取最新创建的池子
     */
    async getRecentPools(limit = 50) {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM pools WHERE is_active = 1 ORDER BY created_at DESC LIMIT ?', [limit], (err, rows) => {
                if (err)
                    reject(err);
                else
                    resolve(rows.map(row => this.rowToPoolInfo(row)));
            });
        });
    }
    /**
     * 按Token对查询池子
     */
    async getPoolsByTokenPair(tokenA, tokenB) {
        return new Promise((resolve, reject) => {
            this.db.all(`
        SELECT * FROM pools 
        WHERE (token_a_mint = ? AND token_b_mint = ?) 
           OR (token_a_mint = ? AND token_b_mint = ?)
        ORDER BY created_at DESC
      `, [tokenA, tokenB, tokenB, tokenA], (err, rows) => {
                if (err)
                    reject(err);
                else
                    resolve(rows.map(row => this.rowToPoolInfo(row)));
            });
        });
    }
    /**
     * 保存扫描统计
     */
    async saveScanStats(stats) {
        return new Promise((resolve, reject) => {
            this.db.run(`
        INSERT INTO scan_stats (
          scan_time, total_pools, new_pools, updated_pools, 
          error_count, scan_duration, last_scan_slot, program_stats
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
                new Date().toISOString(),
                stats.totalPools,
                stats.newPools,
                stats.updatedPools,
                stats.errorCount,
                stats.scanDuration,
                stats.lastScanSlot,
                JSON.stringify(stats.programStats)
            ], (err) => {
                if (err)
                    reject(err);
                else
                    resolve();
            });
        });
    }
    /**
     * 获取统计信息
     */
    async getStats() {
        return new Promise((resolve, reject) => {
            // 总池子数
            this.db.get('SELECT COUNT(*) as total FROM pools WHERE is_active = 1', (err, totalRow) => {
                if (err) {
                    reject(err);
                    return;
                }
                // 按程序分组统计
                this.db.all(`
          SELECT program_name, COUNT(*) as count 
          FROM pools 
          WHERE is_active = 1 
          GROUP BY program_name
        `, (err, programRows) => {
                    if (err) {
                        reject(err);
                        return;
                    }
                    // 24小时内新增
                    this.db.get(`
            SELECT COUNT(*) as recent 
            FROM pools 
            WHERE is_active = 1 AND created_at > datetime('now', '-1 day')
          `, (err, recentRow) => {
                        if (err) {
                            reject(err);
                            return;
                        }
                        const programBreakdown = {};
                        programRows.forEach(row => {
                            programBreakdown[row.program_name] = row.count;
                        });
                        resolve({
                            totalPools: totalRow.total,
                            programBreakdown,
                            recentActivity: recentRow.recent
                        });
                    });
                });
            });
        });
    }
    /**
     * 将数据库行转换为 PoolInfo
     */
    rowToPoolInfo(row) {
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
    close() {
        this.db.close();
    }
}
exports.PoolDatabase = PoolDatabase;
//# sourceMappingURL=index.js.map