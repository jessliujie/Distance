const urlParams = new URLSearchParams(window.location.search);
const token = urlParams.get('token');
const sections = ['error', 'upload', 'loading', 'result'].reduce((acc, id) => {
    acc[id] = document.getElementById(`${id}-section`);
    return acc;
}, {});

function showSection(id, msg) {
    Object.values(sections).forEach(el => el.classList.add('hidden'));
    sections[id].classList.remove('hidden');
    if (id === 'error' && msg) {
        document.getElementById('error-title').innerText = msg.includes('失效') ? '🔗 链接已失效' : '⚠️ 上传未通过';
        document.getElementById('error-msg').innerText = msg;
    }
}

// 1. 初始化校验
async function init() {
    if (!token) return showSection('error', '缺少访问凭证。');
    try {
        const res = await fetch(`/api/verify-link?token=${token}`);
        const data = await res.json();
        if (!data.valid) return showSection('error', data.msg);
        showSection('upload');
    } catch (e) { showSection('error', '网络异常，请刷新重试。'); }
}

// 2. 图片压缩与 EXIF 修正 (完美剥离 Base64 前缀)
function compressAndToBase64(file) {
    return new Promise((resolve, reject) => {
        new Compressor(file, {
            quality: 0.85, maxWidth: 1280, maxHeight: 1280, mimeType: 'image/jpeg',
            success(result) {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result.split(',')[1]);
                reader.readAsDataURL(result);
            },
            error: reject
        });
    });
}

// 3. 提交分析
document.getElementById('imageInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    showSection('loading');
    try {
        const base64 = await compressAndToBase64(file);
        const res = await fetch('/api/analyze-vibe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, imageBase64: base64 })
        });
        const result = await res.json();
        if (!result.success) return showSection('error', result.error);
        renderResult(result.data);
    } catch (err) {
        showSection('error', '网络异常，请重试。');
    }
});

// 4. 渲染结果与伪流式
let currentRadarData = null;
function renderResult(data) {
    showSection('result');
    currentRadarData = data;
    document.getElementById('res-archetype').innerText = data.archetype;

    // Chart.js 雷达图
    new Chart(document.getElementById('radarChart').getContext('2d'), {
        type: 'radar',
        data: {
            labels: ['亲和力', '智性恋', '气场', '幼态', '神秘感'],
            datasets: [{
                data: [data.radar.affinity, data.radar.intellect, data.radar.aura, data.radar.innocence, data.radar.mystery],
                backgroundColor: 'rgba(129, 140, 248, 0.2)',
                borderColor: '#818cf8', pointBackgroundColor: '#818cf8',
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { r: { beginAtZero: true, max: 100, ticks: { display: false }, grid: { color: 'rgba(255,255,255,0.1)' }, pointLabels: { color: '#cbd5e1' } } },
            plugins: { legend: { display: false } }
        }
    });

    // 伪流式打字机
    typeWriter(document.getElementById('res-analysis'), data.analysisText, 25);
    setTimeout(() => typeWriter(document.getElementById('res-advice'), data.adviceText, 25), 500);
}

function typeWriter(el, text, speed) {
    let i = 0; el.innerText = '';
    function step() {
        if (i < text.length) { el.innerText += text.charAt(i); i++; setTimeout(step, speed); }
    }
    step();
}

// 5. 生成高清海报 (纯 CSS 渲染，杜绝 Canvas 截图黑块)
document.getElementById('save-btn').addEventListener('click', async () => {
    const btn = document.getElementById('save-btn');
    btn.innerText = '正在生成高清海报...'; btn.disabled = true;

    // 填充海报数据
    document.getElementById('poster-date').innerText = `生成日期：${new Date().toLocaleDateString()}`;
    document.getElementById('poster-archetype').innerText = currentRadarData.archetype;
    document.getElementById('poster-text').innerText = currentRadarData.analysisText.substring(0, 100) + '...';

    // 绘制纯 CSS 进度条 (替代 Chart.js，确保截图完美)
    const barsContainer = document.getElementById('poster-bars');
    barsContainer.innerHTML = '';
    const labels = { affinity: '亲和力', intellect: '智性恋', aura: '气场', innocence: '幼态', mystery: '神秘感' };
    for (const [key, label] of Object.entries(labels)) {
        const val = currentRadarData.radar[key];
        barsContainer.innerHTML += `
            <div style="display:flex; align-items:center; gap:10px;">
                <span style="width:50px; font-size:12px; color:#94a3b8;">${label}</span>
                <div style="flex:1; height:6px; background:rgba(255,255,255,0.1); border-radius:3px;">
                    <div style="width:${val}%; height:100%; background:#818cf8; border-radius:3px;"></div>
                </div>
                <span style="width:30px; font-size:12px; color:#e2e8f0; text-align:right;">${val}</span>
            </div>`;
    }

    try {
        const canvas = await html2canvas(document.getElementById('poster-card'), {
            scale: 3, useCORS: true, backgroundColor: '#0f172a', logging: false
        });
        document.getElementById('poster-image').src = canvas.toDataURL('image/jpeg', 0.92);
        document.getElementById('poster-modal').classList.remove('hidden');
    } catch (e) {
        alert('海报生成失败，请使用手机系统截图。');
    } finally {
        btn.innerText = '📥 生成我的社交磁场名片'; btn.disabled = false;
    }
});

init();