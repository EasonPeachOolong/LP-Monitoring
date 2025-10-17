"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrcaDecoder = void 0;
const anchor_1 = require("@coral-xyz/anchor");
// Orca Whirlpool IDL - 简化版本，包含 Whirlpool 账户结构
const WHIRLPOOL_IDL = {
    "version": "0.1.0",
    "name": "whirlpool",
    "accounts": [
        {
            "name": "whirlpool",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "whirlpoolsConfig", "type": "publicKey" },
                    { "name": "whirlpoolBump", "type": { "array": ["u8", 1] } },
                    { "name": "tickSpacing", "type": "u16" },
                    { "name": "tickSpacingSeed", "type": { "array": ["u8", 2] } },
                    { "name": "feeRate", "type": "u16" },
                    { "name": "protocolFeeRate", "type": "u16" },
                    { "name": "liquidity", "type": "u128" },
                    { "name": "sqrtPrice", "type": "u128" },
                    { "name": "tickCurrentIndex", "type": "i32" },
                    { "name": "protocolFeeOwedA", "type": "u64" },
                    { "name": "protocolFeeOwedB", "type": "u64" },
                    { "name": "tokenMintA", "type": "publicKey" },
                    { "name": "tokenVaultA", "type": "publicKey" },
                    { "name": "feeGrowthGlobalA", "type": "u128" },
                    { "name": "tokenMintB", "type": "publicKey" },
                    { "name": "tokenVaultB", "type": "publicKey" },
                    { "name": "feeGrowthGlobalB", "type": "u128" },
                    { "name": "rewardLastUpdatedTimestamp", "type": "u64" },
                    { "name": "rewardInfos", "type": { "array": [
                                { "defined": "WhirlpoolRewardInfo" }, 3
                            ] } }
                ]
            }
        }
    ],
    "types": [
        {
            "name": "WhirlpoolRewardInfo",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "mint", "type": "publicKey" },
                    { "name": "vault", "type": "publicKey" },
                    { "name": "authority", "type": "publicKey" },
                    { "name": "emissionsPerSecondX64", "type": "u128" },
                    { "name": "growthGlobalX64", "type": "u128" }
                ]
            }
        }
    ]
};
/**
 * Orca Whirlpool 解码器
 */
class OrcaDecoder {
    constructor() {
        this.coder = new anchor_1.BorshAccountsCoder(WHIRLPOOL_IDL);
    }
    /**
     * 检查是否为 Whirlpool 账户
     */
    isWhirlpoolAccount(data) {
        try {
            // 检查账户大小和 discriminator
            if (data.length < 8)
                return false;
            // Whirlpool 账户的 discriminator (前8字节)
            const discriminator = data.slice(0, 8);
            const whirlpoolDiscriminator = Buffer.from([
                0x63, 0x5a, 0x4b, 0x70, 0x42, 0x33, 0x61, 0x44
            ]); // "Whirlpool" 的 discriminator
            return discriminator.equals(whirlpoolDiscriminator);
        }
        catch {
            return false;
        }
    }
    /**
     * 解码 Whirlpool 账户数据
     */
    decodeWhirlpool(accountInfo) {
        try {
            if (!this.isWhirlpoolAccount(accountInfo.data)) {
                return null;
            }
            // 使用 Anchor coder 解码
            const decoded = this.coder.decode('whirlpool', accountInfo.data);
            return {
                whirlpoolsConfig: decoded.whirlpoolsConfig.toBase58(),
                whirlpoolBump: decoded.whirlpoolBump[0],
                tickSpacing: decoded.tickSpacing,
                tickSpacingSeed: Array.from(decoded.tickSpacingSeed),
                feeRate: decoded.feeRate,
                protocolFeeRate: decoded.protocolFeeRate,
                liquidity: decoded.liquidity.toString(),
                sqrtPrice: decoded.sqrtPrice.toString(),
                tickCurrentIndex: decoded.tickCurrentIndex,
                protocolFeeOwedA: decoded.protocolFeeOwedA.toString(),
                protocolFeeOwedB: decoded.protocolFeeOwedB.toString(),
                tokenMintA: decoded.tokenMintA.toBase58(),
                tokenVaultA: decoded.tokenVaultA.toBase58(),
                feeGrowthGlobalA: decoded.feeGrowthGlobalA.toString(),
                tokenMintB: decoded.tokenMintB.toBase58(),
                tokenVaultB: decoded.tokenVaultB.toBase58(),
                feeGrowthGlobalB: decoded.feeGrowthGlobalB.toString(),
                rewardLastUpdatedTimestamp: decoded.rewardLastUpdatedTimestamp.toString(),
                rewardInfos: decoded.rewardInfos.map((info) => ({
                    mint: info.mint.toBase58(),
                    vault: info.vault.toBase58(),
                    authority: info.authority.toBase58(),
                    emissionsPerSecondX64: info.emissionsPerSecondX64.toString(),
                    growthGlobalX64: info.growthGlobalX64.toString(),
                })),
            };
        }
        catch (error) {
            console.error('解码 Orca Whirlpool 失败:', error);
            return null;
        }
    }
    /**
     * 转换为通用 PoolInfo 格式
     */
    toPoolInfo(poolAddress, whirlpoolData, slot, blockTime) {
        return {
            poolAddress,
            programId: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',
            programName: 'Orca Whirlpools',
            poolType: 'CLMM',
            tokenA: {
                mint: whirlpoolData.tokenMintA,
                vault: whirlpoolData.tokenVaultA,
            },
            tokenB: {
                mint: whirlpoolData.tokenMintB,
                vault: whirlpoolData.tokenVaultB,
            },
            fee: whirlpoolData.feeRate,
            tickSpacing: whirlpoolData.tickSpacing,
            sqrtPrice: whirlpoolData.sqrtPrice,
            liquidity: whirlpoolData.liquidity,
            createdSlot: slot,
            createdAt: blockTime ? new Date(blockTime * 1000) : new Date(),
            isActive: true,
            lastUpdated: new Date(),
        };
    }
    /**
     * 获取用于 getProgramAccounts 的过滤器
     */
    getFilters() {
        return [
            {
                dataSize: 653, // Whirlpool 账户大小
            },
            {
                memcmp: {
                    offset: 0,
                    bytes: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', // discriminator base58
                },
            },
        ];
    }
}
exports.OrcaDecoder = OrcaDecoder;
//# sourceMappingURL=orca.js.map