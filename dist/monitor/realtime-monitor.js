"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RealtimeMonitor = void 0;
const web3_js_1 = require("@solana/web3.js");
const programs_1 = require("../config/programs");
const orca_1 = require("../decoders/orca");
const raydium_1 = require("../decoders/raydium");
const events_1 = require("events");
/**
 * 实时池子监控器 - 使用 WebSocket 监听新池创建和更新
 */
class RealtimeMonitor extends events_1.EventEmitter {
    constructor(connection, database) {
        super();
        this.subscriptions = new Map();
        this.isRunning = false;
        this.connection = connection;
        this.database = database;
        this.orcaDecoder = new orca_1.OrcaDecoder();
        this.raydiumDecoder = new raydium_1.RaydiumDecoder();
    }
    /**
     * 启动实时监控
     */
    async start() {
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
    async stop() {
        if (!this.isRunning)
            return;
        console.log('🛑 停止实时监控...');
        this.isRunning = false;
        // 取消所有订阅
        for (const [programId, subscriptionId] of this.subscriptions) {
            try {
                await this.connection.removeAccountChangeListener(subscriptionId);
                console.log(`取消订阅: ${programId}`);
            }
            catch (error) {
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
    async startAccountMonitoring() {
        console.log('📡 启动账户变化监听...');
        for (const [name, programId] of Object.entries(programs_1.PROGRAM_IDS)) {
            try {
                const filters = this.buildFilters(programId);
                const subscriptionId = this.connection.onProgramAccountChange(programId, async (accountInfo, context) => {
                    await this.handleAccountChange(programId, accountInfo, context);
                }, 'confirmed', filters.length > 0 ? filters : undefined);
                this.subscriptions.set(`${name}_account`, subscriptionId);
                console.log(`✅ 订阅 ${name} 账户变化: ${subscriptionId}`);
            }
            catch (error) {
                console.error(`❌ 订阅 ${name} 账户变化失败:`, error);
            }
        }
    }
    /**
     * 启动日志监听 (logsSubscribe)
     */
    async startLogMonitoring() {
        console.log('📋 启动交易日志监听...');
        for (const [name, programId] of Object.entries(programs_1.PROGRAM_IDS)) {
            try {
                const subscriptionId = this.connection.onLogs(programId, async (logs, context) => {
                    await this.handleLogs(programId, logs, context);
                }, 'confirmed');
                this.subscriptions.set(`${name}_logs`, subscriptionId);
                console.log(`✅ 订阅 ${name} 交易日志: ${subscriptionId}`);
            }
            catch (error) {
                console.error(`❌ 订阅 ${name} 日志失败:`, error);
            }
        }
    }
    /**
     * 处理账户变化事件
     */
    async handleAccountChange(programId, accountInfo, context) {
        try {
            const poolAddress = accountInfo.accountId.toBase58();
            const programInfo = (0, programs_1.getProgramInfo)(programId);
            if (!programInfo)
                return;
            console.log(`📝 检测到账户变化: ${poolAddress} (${programInfo.name})`);
            // 解码池子数据
            const poolInfo = await this.decodePoolAccount(poolAddress, accountInfo.accountInfo, programId, context.slot);
            if (poolInfo) {
                // 检查是否为新池子
                const existingPool = await this.database.getPool(poolAddress);
                const isNewPool = !existingPool;
                // 保存到数据库
                await this.database.upsertPool(poolInfo);
                // 发出事件
                const event = {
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
        }
        catch (error) {
            console.error('处理账户变化失败:', error);
        }
    }
    /**
     * 处理交易日志事件
     */
    async handleLogs(programId, logs, context) {
        try {
            const programInfo = (0, programs_1.getProgramInfo)(programId);
            if (!programInfo)
                return;
            // 检查是否包含池子初始化相关的日志
            const isPoolCreation = logs.logs.some(log => /Initialize.*Pool/i.test(log) ||
                /CreatePool/i.test(log) ||
                /InitPool/i.test(log));
            if (isPoolCreation) {
                console.log(`🔔 检测到池子创建日志: ${logs.signature} (${programInfo.name})`);
                // 获取交易详情来解析新创建的池子地址
                try {
                    const transaction = await this.connection.getTransaction(logs.signature, {
                        commitment: 'confirmed',
                        maxSupportedTransactionVersion: 0,
                    });
                    if (transaction) {
                        await this.parsePoolCreationTransaction(transaction, programId, context.slot, logs.signature);
                    }
                }
                catch (error) {
                    console.error(`获取交易详情失败 ${logs.signature}:`, error);
                }
            }
        }
        catch (error) {
            console.error('处理日志失败:', error);
        }
    }
    /**
     * 解析池子创建交易
     */
    async parsePoolCreationTransaction(transaction, programId, slot, signature) {
        try {
            // 从交易中提取新创建的账户地址
            const newAccounts = transaction.meta?.postBalances?.map((_, index) => {
                return transaction.transaction.message.accountKeys[index];
            }) || [];
            // 检查这些账户是否为池子账户
            for (const accountKey of newAccounts) {
                if (!accountKey)
                    continue;
                try {
                    const accountInfo = await this.connection.getAccountInfo(new web3_js_1.PublicKey(accountKey));
                    if (accountInfo && accountInfo.owner.equals(programId)) {
                        const poolInfo = await this.decodePoolAccount(accountKey, accountInfo, programId, slot);
                        if (poolInfo) {
                            poolInfo.createdTx = signature;
                            await this.database.upsertPool(poolInfo);
                            const event = {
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
                }
                catch (error) {
                    // 忽略获取账户信息失败的情况
                }
            }
        }
        catch (error) {
            console.error('解析池子创建交易失败:', error);
        }
    }
    /**
     * 解码池子账户数据（复用扫描器逻辑）
     */
    async decodePoolAccount(poolAddress, accountInfo, programId, slot) {
        const programIdStr = programId.toBase58();
        try {
            switch (programIdStr) {
                case programs_1.PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58(): {
                    const whirlpoolData = this.orcaDecoder.decodeWhirlpool(accountInfo);
                    if (whirlpoolData) {
                        return this.orcaDecoder.toPoolInfo(poolAddress, whirlpoolData, slot);
                    }
                    break;
                }
                case programs_1.PROGRAM_IDS.RAYDIUM_CLMM.toBase58(): {
                    const poolData = this.raydiumDecoder.decodePool(accountInfo);
                    if (poolData) {
                        return this.raydiumDecoder.toPoolInfo(poolAddress, poolData, slot);
                    }
                    break;
                }
                default:
                    console.warn(`暂不支持实时解码: ${(0, programs_1.getProgramInfo)(programId)?.name}`);
            }
        }
        catch (error) {
            console.error(`实时解码池子失败:`, error);
        }
        return null;
    }
    /**
     * 构建监听过滤器
     */
    buildFilters(programId) {
        const programIdStr = programId.toBase58();
        switch (programIdStr) {
            case programs_1.PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58():
                return this.orcaDecoder.getFilters();
            case programs_1.PROGRAM_IDS.RAYDIUM_CLMM.toBase58():
                return this.raydiumDecoder.getFilters();
            default:
                return [];
        }
    }
    /**
     * 获取监控状态
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            subscriptionCount: this.subscriptions.size,
            uptime: this.isRunning ? Date.now() : 0,
        };
    }
}
exports.RealtimeMonitor = RealtimeMonitor;
//# sourceMappingURL=realtime-monitor.js.map