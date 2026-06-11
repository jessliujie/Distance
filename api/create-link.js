const { v4: uuidv4 } = require('uuid');
const { Redis } = require('@upstash/redis');

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

module.exports = async function handler(req, res) {
  // 1. 鉴权：校验自动发货平台传入的 key
  const { key } = req.query;
  if (key !== process.env.WEBHOOK_SECRET) {
    return res.status(403).json({ error: 'Unauthorized' });
  }

  try {
    // 2. 生成唯一 Token
    const token = uuidv4();
    const redisKey = `vibe_link:${token}`;
    
    // 3. 存入 Redis，设置 7 天 (604800秒) 过期
    await redis.set(redisKey, 'unused', { ex: 604800 });

    // 4. 拼接完整 URL (假设域名为 face-jessii.vercel.app)
    const baseUrl = req.headers.host.includes('localhost') 
      ? 'http://localhost:3000' 
      : `https://${req.headers.host}`;
      
    const finalUrl = `${baseUrl}/?token=${token}`;

    // 5. 返回给自动发货平台
    res.status(200).json({ 
      success: true, 
      url: finalUrl,
      msg: '链接生成成功，有效期7天，使用后立即失效。'
    });
  } catch (error) {
    console.error('生成链接失败:', error);
    res.status(500).json({ error: 'Redis 服务异常' });
  }
};