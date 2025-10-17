"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RaydiumDecoder = void 0;
const web3_js_1 = require("@solana/web3.js");
const bn_js_1 = __importDefault(require("bn.js"));
/**
 * Raydium CLMM 解码器
 */
class RaydiumDecoder {
    /**
     * 检查是否为 Raydium CLMM Pool 账户
     */
    isPoolAccount(data) {
        try {
            // Raydium CLMM Pool 账户的 discriminator
            if (data.length < 8)
                return false;
            // PoolState discriminator (需要根据实际 IDL 确认)
            const discriminator = data.slice(0, 8);
            // 这里使用占位符，实际需要从 Raydium IDL 获取正确的 discriminator
            const poolDiscriminator = Buffer.from([
                0x24, 0x7d, 0x4b, 0x0e, 0x4a, 0x5c, 0x15, 0x1d
            ]); // PoolState discriminator 示例
            return data.length >= 1544; // Raydium CLMM Pool 账户大小
        }
        catch {
            return false;
        }
    }
    /**
     * 解码 Raydium CLMM Pool 数据
     * 注意：这是简化版解码，生产环境建议使用 Raydium SDK
     */
    decodePool(accountInfo) {
        try {
            if (!this.isPoolAccount(accountInfo.data)) {
                return null;
            }
            const data = accountInfo.data;
            let offset = 8; // 跳过 discriminator
            // 读取各个字段 (需要根据 Raydium 实际结构调整)
            const ammConfig = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            const poolCreator = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            const tokenMint0 = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            const tokenMint1 = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            const tokenVault0 = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            const tokenVault1 = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            const observationKey = new web3_js_1.PublicKey(data.slice(offset, offset + 32));
            offset += 32;
            // 读取数值字段
            const mintDecimals0 = data.readUInt8(offset);
            offset += 1;
            const mintDecimals1 = data.readUInt8(offset);
            offset += 1;
            const tickSpacing = data.readUInt16LE(offset);
            offset += 2;
            // 128位数值需要特殊处理
            const liquidity = this.readU128(data, offset);
            offset += 16;
            const sqrtPriceX64 = this.readU128(data, offset);
            offset += 16;
            const tickCurrent = data.readInt32LE(offset);
            offset += 4;
            return {
                ammConfig: ammConfig.toBase58(),
                poolCreator: poolCreator.toBase58(),
                tokenMint0: tokenMint0.toBase58(),
                tokenMint1: tokenMint1.toBase58(),
                tokenVault0: tokenVault0.toBase58(),
                tokenVault1: tokenVault1.toBase58(),
                observationKey: observationKey.toBase58(),
                mintDecimals0,
                mintDecimals1,
                tickSpacing,
                liquidity: liquidity.toString(),
                sqrtPriceX64: sqrtPriceX64.toString(),
                tickCurrent,
                observationIndex: 0, // 简化处理
                observationUpdateDuration: 0,
                feeGrowthGlobal0X64: '0',
                feeGrowthGlobal1X64: '0',
                protocolFeesToken0: '0',
                protocolFeesToken1: '0',
                swapInAmountToken0: '0',
                swapOutAmountToken1: '0',
                swapInAmountToken1: '0',
                swapOutAmountToken0: '0',
                status: 1,
            };
        }
        catch (error) {
            console.error('解码 Raydium CLMM 失败:', error);
            return null;
        }
    }
    /**
     * 转换为通用 PoolInfo 格式
     */
    toPoolInfo(poolAddress, poolData, slot, blockTime) {
        // 从 tick spacing 推算费率 (Raydium 的映射关系)
        const feeRate = this.tickSpacingToFeeRate(poolData.tickSpacing);
        return {
            poolAddress,
            programId: 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK',
            programName: 'Raydium CLMM',
            poolType: 'CLMM',
            tokenA: {
                mint: poolData.tokenMint0,
                vault: poolData.tokenVault0,
                decimals: poolData.mintDecimals0,
            },
            tokenB: {
                mint: poolData.tokenMint1,
                vault: poolData.tokenVault1,
                decimals: poolData.mintDecimals1,
            },
            fee: feeRate,
            tickSpacing: poolData.tickSpacing,
            sqrtPrice: poolData.sqrtPriceX64,
            liquidity: poolData.liquidity,
            createdSlot: slot,
            createdAt: blockTime ? new Date(blockTime * 1000) : new Date(),
            isActive: poolData.status === 1,
            lastUpdated: new Date(),
        };
    }
    /**
     * 读取 128 位无符号整数
     */
    readU128(buffer, offset) {
        const low = new bn_js_1.default(buffer.readBigUInt64LE(offset).toString());
        const high = new bn_js_1.default(buffer.readBigUInt64LE(offset + 8).toString());
        return high.shln(64).add(low);
    }
    /**
     * 根据 tick spacing 推算费率
     */
    tickSpacingToFeeRate(tickSpacing) {
        // Raydium CLMM 的标准映射
        const feeMap = {
            1: 100, // 0.01%
            10: 500, // 0.05%
            60: 2500, // 0.25%
            200: 10000, // 1%
        };
        return feeMap[tickSpacing] || 0;
    }
    /**
     * 获取用于 getProgramAccounts 的过滤器
     */
    getFilters() {
        return [
            {
                dataSize: 1544, // Raydium CLMM Pool 账户大小
            },
            // 注意：实际的 discriminator 需要从 Raydium IDL 获取
        ];
    }
}
exports.RaydiumDecoder = RaydiumDecoder;
//# sourceMappingURL=raydium.js.map