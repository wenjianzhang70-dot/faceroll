/**
 * 微信小游戏流量主广告位配置文件（开通 UV ≥ 500 流量主后填入）
 * 在小游戏入口 game.js 加载游戏主脚本之前引入本文件：require('./ad-config.js')
 *
 * 填写说明：
 * 1. 登录微信公众平台 mp.weixin.qq.com -> 推广 -> 流量主 -> 广告位管理
 * 2. 新建 1 个「激励式视频广告」位，把 adunit-xxxx 填入 rewardedAdUnitId
 * 3. 新建 1 个「插屏广告」位，把 adunit-xxxx 填入 interstitialAdUnitId
 * 4. 留空或保留 YOUR_ 占位符时，游戏会自动静音跳过广告调用，不会触发 1004 报错
 */
globalThis.__FACEROLL_AD_CONFIG__ = {
  wechat: {
    rewardedAdUnitId: 'YOUR_WECHAT_REWARDED_AD_UNIT_ID',
    interstitialAdUnitId: 'YOUR_WECHAT_INTERSTITIAL_AD_UNIT_ID',
  },
};
