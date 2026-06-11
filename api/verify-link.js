const { Redis } = require('@upstash/redis');
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

module.exports = async function handler(req, res) {
  const { token } = req.query;
  if (!token) return res.status(200).json({ valid: false, msg: '缺少凭证' });

  try {
    const status = await redis.get(`vibe_link:${token}`);
    if (status === 'unused') {
      res.status(200).json({ valid: true });
    } else {
      res.status(200).json({ valid: false, msg: status === 'used' ? '该链接已使用，请重新购买' : '链接已过期或无效' });
    }
  } catch (error) {
    res.status(500).json({ valid: false, msg: '系统繁忙' });
  }
};