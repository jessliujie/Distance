const axios = require('axios');
const { OpenAI } = require('openai');

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: 'https://api.deepseek.com/v1' });

// ================= 1. 百度 API 鉴权与调用 =================
let cachedToken = null, tokenExpireTime = 0;
async function getBaiduToken() {
    if (cachedToken && Date.now() < tokenExpireTime) return cachedToken;
    const res = await axios.post(`https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${process.env.BAIDU_API_KEY}&client_secret=${process.env.BAIDU_SECRET_KEY}`);
    cachedToken = res.data.access_token;
    tokenExpireTime = Date.now() + 2592000000;
    return cachedToken;
}

async function callBaiduVisionAPI(imageBase64) {
    const token = await getBaiduToken();
    const params = new URLSearchParams();
    params.append('image', imageBase64);
    params.append('image_type', 'BASE64');
    params.append('face_field', 'age,gender,face_shape,quality,spoofing,expression,face_type');
    
    const res = await axios.post(`https://aip.baidubce.com/rest/2.0/face/v3/detect?access_token=${token}`, params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000
    });
    if (res.data.error_code !== 0) throw new Error(`BAIDU_ERR:${res.data.error_code}:${res.data.error_msg}`);
    if (res.data.result.face_num === 0) throw new Error('NO_FACE');
    return res.data.result.face_list[0];
}

// ================= 2. 社交距离感推算算法 =================
function analyzeSocialDistance(face) {
    let score = 50, traits = [];
    if (face.expression?.type === 'smile' && face.expression.probability > 0.6) { score -= 25; traits.push('笑意盈盈'); } 
    else { score += 15; traits.push('清冷克制'); }

    if (['square', 'diamond', 'triangle'].includes(face.face_shape?.type)) { score += 20; traits.push('骨骼感强'); } 
    else { score -= 15; traits.push('轮廓柔和'); }

    score = Math.max(0, Math.min(100, score));
    let archetype = score >= 75 ? '高智清冷型 (The Intellectual)' : 
                    score >= 55 ? '独立御姐型 (The Independent)' : 
                    score >= 35 ? '温婉知性型 (The Empath)' : '幼态甜心型 (The Sweetheart)';
    return { score, archetype, traits };
}

// ================= 3. 防营销清洗 =================
const SENSITIVE_REGEX = /绝绝子|天花板|闭眼入|王炸|YYDS|家人们|第一|最有效|100%|彻底根除/gi;
function sanitizeOutput(text) {
    return text ? text.replace(SENSITIVE_REGEX, '').replace(/\s+/g, ' ').trim() : '';
}

// ================= 4. 防超时的大模型调用 =================
async function callDeepSeekWithTimeout(messages, timeoutMs = 15000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await openai.chat.completions.create({
            model: 'deepseek-chat',
            messages: [
                { role: 'system', content: '你是资深心理与面相美学专家。语气客观、专业。⚠️合规禁令：禁止营销词、极限词。若检测到公众人物特征，禁止提及真名，必须转化为“美学风格原型”进行去身份化拆解。' },
                ...messages
            ],
            temperature: 0.7, max_tokens: 500
        }, { signal: controller.signal });
        clearTimeout(timeoutId);
        return res.choices[0].message.content;
    } catch (err) {
        clearTimeout(timeoutId);
        if (err.name === 'AbortError') return '【系统繁忙】该模块数据正在深度运算中，请稍后重试。';
        throw err;
    }
}

module.exports = { callBaiduVisionAPI, analyzeSocialDistance, sanitizeOutput, callDeepSeekWithTimeout };