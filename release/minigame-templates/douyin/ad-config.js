/**
 * 抖音小游戏流量主广告位配置文件
 * 在小游戏入口 game.js 加载游戏主脚本之前引入本文件：require('./ad-config.js')
 *
 * 填写说明：
 * 1. 登录抖音开放平台 developer.open-douyin.com -> 小游戏控制台 -> 流量主 -> 广告位管理
 * 2. 创建激励视频广告位与插屏广告位，替换下方占位符
 * 3. 留空或保留 YOUR_ 占位符时，游戏会自动跳过广告请求
 */
globalThis.__FACEROLL_AD_CONFIG__ = {
  douyin: {
    rewardedAdUnitId: 'YOUR_DOUYIN_REWARDED_AD_UNIT_ID',
    interstitialAdUnitId: 'YOUR_DOUYIN_INTERSTITIAL_AD_UNIT_ID',
  },
};
