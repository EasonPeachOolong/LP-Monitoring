"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROGRAM_INFO = exports.PROGRAM_IDS = void 0;
exports.getAllProgramIds = getAllProgramIds;
exports.isWhitelistedProgram = isWhitelistedProgram;
exports.getProgramInfo = getProgramInfo;
const web3_js_1 = require("@solana/web3.js");
/**
 * 主流 AMM/LP 程序的官方 Program ID
 * 仅接受这些白名单程序的池子，防止垃圾池
 */
exports.PROGRAM_IDS = {
    // Orca Whirlpools (CLMM)
    ORCA_WHIRLPOOLS: new web3_js_1.PublicKey('whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc'),
    // Raydium
    RAYDIUM_CLMM: new web3_js_1.PublicKey('CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK'),
    RAYDIUM_CPMM: new web3_js_1.PublicKey('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'),
    RAYDIUM_AMM_V4: new web3_js_1.PublicKey('675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8'),
    RAYDIUM_STABLE: new web3_js_1.PublicKey('5quBtoiQqxF9Jv6KYKctB59NT3gtJD2Y65kdnB1Uev3h'),
    // Meteora
    METEORA_DLMM: new web3_js_1.PublicKey('LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo'),
    METEORA_DAMM_V2: new web3_js_1.PublicKey('cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG'),
    METEORA_DAMM_V1: new web3_js_1.PublicKey('Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB'),
};
exports.PROGRAM_INFO = {
    [exports.PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58()]: {
        name: 'Orca Whirlpools',
        type: 'CLMM',
        discriminator: '63ZKpTB3aDhR', // Whirlpool账户的discriminator
        poolAccountSize: 653,
    },
    [exports.PROGRAM_IDS.RAYDIUM_CLMM.toBase58()]: {
        name: 'Raydium CLMM',
        type: 'CLMM',
        discriminator: 'PoolState', // 需要转换为base58
        poolAccountSize: 1544,
    },
    [exports.PROGRAM_IDS.RAYDIUM_CPMM.toBase58()]: {
        name: 'Raydium CPMM',
        type: 'CPMM',
        discriminator: 'CpmmPool',
    },
    [exports.PROGRAM_IDS.RAYDIUM_AMM_V4.toBase58()]: {
        name: 'Raydium AMM V4',
        type: 'AMM',
        discriminator: 'AmmInfo',
    },
    [exports.PROGRAM_IDS.METEORA_DLMM.toBase58()]: {
        name: 'Meteora DLMM',
        type: 'DLMM',
        discriminator: 'LbPair',
    },
    [exports.PROGRAM_IDS.METEORA_DAMM_V2.toBase58()]: {
        name: 'Meteora DAMM V2',
        type: 'DAMM',
        discriminator: 'Pool',
    },
    [exports.PROGRAM_IDS.METEORA_DAMM_V1.toBase58()]: {
        name: 'Meteora DAMM V1',
        type: 'DAMM',
        discriminator: 'Pool',
    },
};
/**
 * 获取所有支持的程序ID列表
 */
function getAllProgramIds() {
    return Object.values(exports.PROGRAM_IDS);
}
/**
 * 检查是否为白名单程序
 */
function isWhitelistedProgram(programId) {
    const programIdStr = typeof programId === 'string' ? programId : programId.toBase58();
    return programIdStr in exports.PROGRAM_INFO;
}
/**
 * 获取程序信息
 */
function getProgramInfo(programId) {
    const programIdStr = typeof programId === 'string' ? programId : programId.toBase58();
    return exports.PROGRAM_INFO[programIdStr] || null;
}
//# sourceMappingURL=programs.js.map