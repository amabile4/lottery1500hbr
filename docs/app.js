// Chart instances
let pullsChart = null;
let ssChart = null;

// Normal Distribution (Box-Muller transform)
function randomGaussian() {
    let u = 0, v = 0;
    while(u === 0) u = Math.random();
    while(v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// SIMULATION PARAMETERS
const N_SIM = 1000000;
const DAYS = 10;

function runSimulation(userPulls, userSS) {
    return new Promise((resolve) => {
        // UIブロックを防ぐためsetTimeoutで非同期実行
        setTimeout(() => {
            const totalPullsArr = new Int32Array(N_SIM);
            const ssCountsArr = new Int32Array(N_SIM);
            
            let sumPulls = 0;
            let sumSS = 0;

            for (let i = 0; i < N_SIM; i++) {
                let pulls = 0;
                // 10日分のガチャチケット抽選
                for (let d = 0; d < DAYS; d++) {
                    const r = Math.random();
                    if (r < 0.425) pulls += 10;
                    else if (r < 0.850) pulls += 20;
                    else if (r < 0.995) pulls += 50;
                    else pulls += 100;
                }
                
                totalPullsArr[i] = pulls;
                sumPulls += pulls;
                
                // SS出現数 (Binomial distribution approximation using Gaussian for speed)
                // mean = np, variance = npq
                const mean = pulls * 0.03;
                const stdDev = Math.sqrt(pulls * 0.03 * 0.97);
                const ss = Math.max(0, Math.round(mean + randomGaussian() * stdDev));
                
                ssCountsArr[i] = ss;
                sumSS += ss;
            }

            const meanPulls = sumPulls / N_SIM;
            const meanSS = sumSS / N_SIM;

            // 分散計算のためのパス
            let sqDiffPulls = 0;
            let sqDiffSS = 0;
            
            let betterPullsCount = 0;
            let betterSSCount = 0;

            // ヒストグラム用のデータ集計
            const pullsDist = {};
            const ssDist = {};

            for (let i = 0; i < N_SIM; i++) {
                const p = totalPullsArr[i];
                const s = ssCountsArr[i];
                
                sqDiffPulls += (p - meanPulls) ** 2;
                sqDiffSS += (s - meanSS) ** 2;
                
                if (p < userPulls) betterPullsCount++;
                if (s < userSS) betterSSCount++;

                pullsDist[p] = (pullsDist[p] || 0) + 1;
                ssDist[s] = (ssDist[s] || 0) + 1;
            }

            const stdPulls = Math.sqrt(sqDiffPulls / N_SIM);
            const stdSS = Math.sqrt(sqDiffSS / N_SIM);

            // トータル幸福度の計算
            // ガチャ回数zスコア (値が大きいほど不幸なので負にする) + SSのzスコア
            const user_z_pulls = (userPulls - meanPulls) / stdPulls;
            const user_z_ss = (userSS - meanSS) / stdSS;
            const userTotalH = -user_z_pulls + user_z_ss; // 注意: 元のPythonは 回数も「多いほど幸福」なら -z_pulls は不幸度。
            // 元のPythonコード確認:
            // z_pulls = (pulls - mean) / std
            // happiness_pulls = z_pulls (多いほど回数が多い＝幸福)
            // Pythonでは: total_happiness = z_pulls + z_ss
            
            let betterTotalCount = 0;
            for (let i = 0; i < N_SIM; i++) {
                const p = totalPullsArr[i];
                const s = ssCountsArr[i];
                const zP = (p - meanPulls) / stdPulls;
                const zS = (s - meanSS) / stdSS;
                const tot = zP + zS;
                if (tot < (user_z_pulls + user_z_ss)) {
                    betterTotalCount++;
                }
            }

            // パーセンタイル計算
            const betterPullsPct = (betterPullsCount / N_SIM) * 100;
            const betterSSPct = (betterSSCount / N_SIM) * 100;
            const betterTotalPct = (betterTotalCount / N_SIM) * 100;

            const results = {
                meanPulls,
                meanSS,
                betterPullsPct,
                betterSSPct,
                betterTotalPct,
                userTotalH: user_z_pulls + user_z_ss,
                pullsDist,
                ssDist
            };
            
            resolve(results);
        }, 10);
    });
}

function generateVerdictHTML(betterTotalPct) {
    // topPctは「上位何％か」
    const topPct = 100 - betterTotalPct;
    
    // 不幸側（下位）か、幸福側（上位）か
    if (topPct <= 50) {
        // トップ50%以上 ＝ ハッピー
        const topRatio = topPct / 100;
        const oneInX = Math.round(1 / topRatio);
        
        let text = `驚異の強運！<br><span class="accent">+</span> 上位 ${topPct.toFixed(2)}%<br>（約 <span class="accent">${oneInX.toLocaleString()}人に1人</span> の豪運）`;
        let cssClass = 'verdict-lucky';
        
        if (topPct > 20) {
            text = `まぁまぁの運！<br><span class="accent">+</span> 上位 ${topPct.toFixed(2)}%<br>（約 ${oneInX.toLocaleString()}人に1人 の運）`;
            cssClass = 'verdict-average';
        }
        
        return { text, cssClass };
    } else {
        // 下位50%以下 ＝ アンラッキー
        const bottomRatio = betterTotalPct / 100;
        // 例外処理 (0%の場合)
        const oneInX = bottomRatio > 0 ? Math.round(1 / bottomRatio) : N_SIM;
        
        let text = `圧倒的悲劇...<br><span class="accent">-</span> 下位 ${betterTotalPct.toFixed(2)}%<br>（約 <span style="color:var(--unlucky-color)">${oneInX.toLocaleString()}人に1人</span> の不幸な人）`;
        let cssClass = 'verdict-unlucky';
        
        if (betterTotalPct > 20) {
            text = `平均より少し下...<br><span class="accent">-</span> 下位 ${betterTotalPct.toFixed(2)}%<br>（約 ${oneInX.toLocaleString()}人に1人 の不運）`;
            cssClass = 'verdict-average';
        }
        
        return { text, cssClass };
    }
}

// 平均値の赤点線を引くためのカスタムプラグイン
function createVerticalLinePlugin(keysArray, meanValue) {
    return {
        id: 'averageLinePlugin',
        afterDatasetsDraw(chart) {
            const { ctx, chartArea: { top, bottom }, scales: { x } } = chart;
            
            let fractionIndex = 0;
            if (meanValue <= keysArray[0]) fractionIndex = 0;
            else if (meanValue >= keysArray[keysArray.length - 1]) fractionIndex = keysArray.length - 1;
            else {
                for (let i = 0; i < keysArray.length - 1; i++) {
                    if (meanValue >= keysArray[i] && meanValue <= keysArray[i+1]) {
                        fractionIndex = i + (meanValue - keysArray[i]) / (keysArray[i+1] - keysArray[i]);
                        break;
                    }
                }
            }
            
            const idxBase = Math.floor(fractionIndex);
            const rmd = fractionIndex - idxBase;
            
            // カテゴリ軸は「データ配列のインデックス」を渡すことで正しいX座標(Pixel)を取得できる
            // x.getPixelForTick は「表示されている目盛りのインデックス」になってしまうため不具合が起きる
            let pixelX = x.getPixelForValue(idxBase);
            if (rmd > 0 && idxBase + 1 < keysArray.length) {
                const px2 = x.getPixelForValue(idxBase + 1);
                pixelX += rmd * (px2 - pixelX);
            }

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(pixelX, top);
            ctx.lineTo(pixelX, bottom);
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)'; // 赤色
            ctx.setLineDash([4, 4]); // 点線
            ctx.stroke();
            
            ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.font = 'bold 11px sans-serif';
            ctx.fillText('平均', pixelX, top - 2);
            ctx.restore();
        }
    };
}

function updateCharts(res, userPulls, userSS) {
    // ------------- ガチャ回数チャート -------------
    const pullsKeys = Object.keys(res.pullsDist).map(Number).sort((a,b)=>a-b);
    const pullsData = pullsKeys.map(k => res.pullsDist[k] / N_SIM * 100); // 確率(%)
    
    // Y軸最大値を少し余裕持たせる
    const maxPullsP = Math.max(...pullsData);

    let pullsCtx = document.getElementById('pulls-chart').getContext('2d');
    if (pullsChart) pullsChart.destroy();
    
    // 背景色（自分の値未満は赤っぽく、それ以上は青っぽく塗るなどの演出も可能）
    const pullsBgColors = pullsKeys.map(k => k === userPulls ? 'rgba(255, 255, 255, 0.9)' : 'rgba(239, 68, 68, 0.6)');

    pullsChart = new Chart(pullsCtx, {
        type: 'bar',
        data: {
            labels: pullsKeys,
            datasets: [{
                label: '分布 (%)',
                data: pullsData,
                backgroundColor: pullsBgColors,
                borderWidth: 0,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 15 } },
            plugins: {
                legend: { display: false },
                title: { display: true, text: '総ガチャ回数の分布', color: '#94a3b8' }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } }
            }
        },
        plugins: [createVerticalLinePlugin(pullsKeys, res.meanPulls)]
    });

    // ------------- SSチャート -------------
    const ssKeys = Object.keys(res.ssDist).map(Number).sort((a,b)=>a-b);
    const ssData = ssKeys.map(k => res.ssDist[k] / N_SIM * 100);
    
    let ssCtx = document.getElementById('ss-chart').getContext('2d');
    if (ssChart) ssChart.destroy();

    const ssBgColors = ssKeys.map(k => k === userSS ? 'rgba(255, 255, 255, 0.9)' : 'rgba(251, 191, 36, 0.6)');

    ssChart = new Chart(ssCtx, {
        type: 'bar',
        data: {
            labels: ssKeys,
            datasets: [{
                label: '分布 (%)',
                data: ssData,
                backgroundColor: ssBgColors,
                borderWidth: 0,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 15 } },
            plugins: {
                legend: { display: false },
                title: { display: true, text: 'SS出現数の分布', color: '#94a3b8' }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } }
            }
        },
        plugins: [createVerticalLinePlugin(ssKeys, res.meanSS)]
    });
}

// DOM Events
document.getElementById('calculate-btn').addEventListener('click', async () => {
    const btn = document.getElementById('calculate-btn');
    const pullsInput = parseInt(document.getElementById('pulls').value) || 0;
    const ssInput = parseInt(document.getElementById('ss').value) || 0;

    btn.disabled = true;
    btn.textContent = "運勢を計算中...";

    // Run heavily
    const res = await runSimulation(pullsInput, ssInput);
    window.lastSimData = { res, userPulls: pullsInput, userSS: ssInput };

    // Show result section
    const resSection = document.getElementById('result-section');
    resSection.classList.remove('hidden');

    // Update texts
    const mainVerdict = document.querySelector('.main-verdict');
    const verdictText = document.getElementById('verdict-text');
    
    // リセット
    mainVerdict.className = 'main-verdict';
    
    const { text, cssClass } = generateVerdictHTML(res.betterTotalPct);
    verdictText.innerHTML = text;
    mainVerdict.classList.add(cssClass);

function getOddsText(betterPct) {
    const topPct = 100 - betterPct;
    if (topPct <= 50) {
        const oneInX = Math.round(1 / (topPct / 100));
        return `約 ${oneInX.toLocaleString()}人に1人の強運`;
    } else {
        const bottomRatio = betterPct / 100;
        const oneInX = bottomRatio > 0 ? Math.round(1 / bottomRatio) : N_SIM;
        return `約 ${oneInX.toLocaleString()}人に1人の不運`;
    }
}

    document.getElementById('avg-pulls').textContent = res.meanPulls.toFixed(1);
    document.getElementById('avg-ss').textContent = res.meanSS.toFixed(2);
    
    const pullsSub = (res.betterPullsPct <= 50) ? `下位 ${res.betterPullsPct.toFixed(2)}%` : `上位 ${(100 - res.betterPullsPct).toFixed(2)}%`;
    const ssSub = (res.betterSSPct <= 50) ? `下位 ${res.betterSSPct.toFixed(2)}%` : `上位 ${(100 - res.betterSSPct).toFixed(2)}%`;
    
    document.getElementById('pulls-percentile').textContent = pullsSub;
    document.getElementById('ss-percentile').textContent = ssSub;
    
    document.getElementById('pulls-odds').textContent = getOddsText(res.betterPullsPct);
    document.getElementById('ss-odds').textContent = getOddsText(res.betterSSPct);

    // Build charts
    updateCharts(res, pullsInput, ssInput);

    // scroll to result
    resSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    btn.disabled = false;
    btn.textContent = "運勢を再判定する";
});

document.getElementById('save-png-btn').addEventListener('click', async () => {
    const btn = document.getElementById('save-png-btn');
    const originalText = btn.textContent;
    btn.textContent = "画像生成中...";
    btn.disabled = true;

    try {
        // 現在のレイアウトを崩さないよう、裏で複製したDOMをキャプチャする（Safariバグ・リサイズバグ対策）
        const liveTarget = document.getElementById('result-section');
        const clone = liveTarget.cloneNode(true);
        
        clone.id = 'capture-clone';
        clone.classList.add('capture-mode');
        
        // タイトル表示と保存ボタン非表示
        clone.querySelector('.capture-title-wrapper').style.display = 'block';
        const actions = clone.querySelector('.result-actions');
        if (actions) actions.style.display = 'none';

        // 元のCanvas画像を引き伸ばすとぼやけるため、クローン側で新しく高解像度でグラフを描画し直す
        const clonedCanvases = clone.querySelectorAll('canvas');
        if (window.lastSimData) {
            const { res, userPulls, userSS } = window.lastSimData;
            
            // ガチャ回数チャートの再描画
            const pullsCtx = clonedCanvases[0].getContext('2d');
            const pullsKeys = Object.keys(res.pullsDist).map(Number).sort((a,b)=>a-b);
            const pullsData = pullsKeys.map(k => res.pullsDist[k] / N_SIM * 100);
            const pullsBgColors = pullsKeys.map(k => k === userPulls ? 'rgba(255, 255, 255, 0.9)' : '#7f1d1d');
            
            new Chart(pullsCtx, {
                type: 'bar',
                data: { labels: pullsKeys, datasets: [{ data: pullsData, backgroundColor: pullsBgColors, borderWidth: 0, barPercentage: 1.0, categoryPercentage: 1.0 }] },
                options: {
                    responsive: true, maintainAspectRatio: false, animation: false,
                    layout: { padding: { top: 15 } },
                    plugins: { legend: { display: false }, title: { display: true, text: '総ガチャ回数の分布', color: '#8b949e' } },
                    scales: {
                        x: { ticks: { color: '#8b949e' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#8b949e' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                    }
                },
                plugins: [createVerticalLinePlugin(pullsKeys, res.meanPulls)]
            });

            // SS出現数チャートの再描画
            const ssCtx = clonedCanvases[1].getContext('2d');
            const ssKeys = Object.keys(res.ssDist).map(Number).sort((a,b)=>a-b);
            const ssData = ssKeys.map(k => res.ssDist[k] / N_SIM * 100);
            const ssBgColors = ssKeys.map(k => k === userSS ? 'rgba(255, 255, 255, 0.9)' : '#ca8a04');
            
            new Chart(ssCtx, {
                type: 'bar',
                data: { labels: ssKeys, datasets: [{ data: ssData, backgroundColor: ssBgColors, borderWidth: 0, barPercentage: 1.0, categoryPercentage: 1.0 }] },
                options: {
                    responsive: true, maintainAspectRatio: false, animation: false,
                    layout: { padding: { top: 15 } },
                    plugins: { legend: { display: false }, title: { display: true, text: 'SS出現数の分布', color: '#8b949e' } },
                    scales: {
                        x: { ticks: { color: '#8b949e' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#8b949e' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                    }
                },
                plugins: [createVerticalLinePlugin(ssKeys, res.meanSS)]
            });
        }

        // 一時的にbodyに追加してレンダリングを確定させる
        document.body.appendChild(clone);

        // CSS反映を待機
        await new Promise(resolve => setTimeout(resolve, 150));

        const canvas = await html2canvas(clone, {
            backgroundColor: '#0d1117', // ダークテーマ背景
            scale: 2, 
            logging: false,
            useCORS: true
        });

        // 複製した要素を削除
        document.body.removeChild(clone);

        // ダウンロード処理
        const link = document.createElement('a');
        link.download = `hebuban1500_checker_${Date.now()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    } catch (e) {
        console.error("画像保存エラー", e);
        alert("画像の生成に失敗しました。");
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
});
