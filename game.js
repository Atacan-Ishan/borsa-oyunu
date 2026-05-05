// --- State Management ---
const STORAGE_KEY = 'zenTraderData_v5';

let state = {
    balance: 1000.00,
    portfolio: {}, 
    history: [],
    newsArchive: [],
    gameDateMs: new Date('2026-01-01T09:00:00').getTime(),
    lastSavedRealTime: Date.now()
};

// --- Companies Data ---
const companies = [
    { id: 'zen', name: 'ZEN Kripto', basePrice: 50.00, currentPrice: 50.00, targetPrice: 50.00, history: [], dailyHistory: [], volatility: 0.15, trend: 0, activeNews: [] },
    { id: 'pear', name: 'Pear Inc.', basePrice: 150.00, currentPrice: 150.00, targetPrice: 150.00, history: [], dailyHistory: [], volatility: 0.08, trend: 0, activeNews: [] },
    { id: 'macrosoft', name: 'Macrosoft', basePrice: 300.00, currentPrice: 300.00, targetPrice: 300.00, history: [], dailyHistory: [], volatility: 0.05, trend: 0, activeNews: [] },
    { id: 'telsla', name: 'Telsla', basePrice: 200.00, currentPrice: 200.00, targetPrice: 200.00, history: [], dailyHistory: [], volatility: 0.25, trend: 0, activeNews: [] },
    { id: 'amazin', name: 'Amazin', basePrice: 130.00, currentPrice: 130.00, targetPrice: 130.00, history: [], dailyHistory: [], volatility: 0.07, trend: 0, activeNews: [] }
];

const HISTORY_LENGTH = 400; 
companies.forEach(c => c.history = Array(HISTORY_LENGTH).fill(c.basePrice));

let selectedCompanyId = 'zen';
let inputMode = 'usd'; 
let displayedPrice = 50.00; 
let chartTimeframe = 'live'; // 'live', '1W', '1M', 'ALL'

// --- DOM Elements ---
const elCompanyList = document.getElementById('company-list');
const elSelName = document.getElementById('selected-stock-name');
const elSelPrice = document.getElementById('selected-stock-price');
const elSelChange = document.getElementById('selected-price-change');
const elBalance = document.getElementById('balance');
const elGameDate = document.getElementById('game-date');
const elChartLine = document.getElementById('chart-line');
const elChartArea = document.getElementById('chart-area');

// Input Controls
const tabUsd = document.getElementById('tab-usd');
const tabShare = document.getElementById('tab-share');
const inputTrade = document.getElementById('trade-input');
const elEstimateText = document.getElementById('estimate-text');
const elEstimateVal = document.getElementById('estimate-val');
const elBtnBuy = document.getElementById('btn-buy');
const elBtnSell = document.getElementById('btn-sell');

const elPortfolioList = document.getElementById('portfolio-list');
const elPortfolioTotal = document.getElementById('portfolio-total');
const elHistoryList = document.getElementById('history-list');
const elLatestNews = document.getElementById('latest-news');
const elNewsArchiveModal = document.getElementById('news-archive-modal');
const elNewsArchiveList = document.getElementById('news-archive-list');
const elNotifications = document.getElementById('notifications');

// --- Initialization & LocalStorage ---
function loadData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        const parsed = JSON.parse(data);
        state = { ...state, ...parsed };
        
        // Restore company histories if available
        if(parsed.companiesData) {
            parsed.companiesData.forEach(savedC => {
                const c = companies.find(comp => comp.id === savedC.id);
                if(c) {
                    c.currentPrice = savedC.currentPrice;
                    c.targetPrice = savedC.targetPrice;
                    c.history = savedC.history;
                    c.dailyHistory = savedC.dailyHistory || [];
                    c.activeNews = savedC.activeNews || [];
                }
            });
        }
    }
}

function saveData() {
    state.lastSavedRealTime = Date.now();
    const saveObj = {
        ...state,
        companiesData: companies.map(c => ({
            id: c.id, currentPrice: c.currentPrice, targetPrice: c.targetPrice,
            history: c.history, dailyHistory: c.dailyHistory, activeNews: c.activeNews
        }))
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saveObj));
}

// --- Time and Logic ---
// 1 real minute = 1 game day. 1 tick (100ms) = 144,000 game ms (2.4 game minutes)
const MS_PER_TICK = 144000; 

function simulateTick() {
    const previousDate = new Date(state.gameDateMs);
    state.gameDateMs += MS_PER_TICK;
    const currentDate = new Date(state.gameDateMs);
    
    // Check if a day has passed
    const dayChanged = previousDate.getDate() !== currentDate.getDate();

    companies.forEach(c => {
        // Process Active News (delayed effects)
        let totalNewsTrend = 0;
        for (let i = c.activeNews.length - 1; i >= 0; i--) {
            const n = c.activeNews[i];
            if (state.gameDateMs >= n.startTime && state.gameDateMs <= n.endTime) {
                totalNewsTrend += n.impactPerTick;
            } else if (state.gameDateMs > n.endTime) {
                c.activeNews.splice(i, 1);
            }
        }

        // Random walk
        const randomShift = (Math.random() - 0.5) * c.volatility;
        const meanReversion = (c.basePrice - c.targetPrice) * 0.001; 
        
        c.targetPrice += randomShift + meanReversion + totalNewsTrend;
        if (c.targetPrice < 1.0) c.targetPrice = 1.0;
        
        c.currentPrice += (c.targetPrice - c.currentPrice) * 0.1;
        
        // Update fast history
        c.history.shift(); 
        c.history.push(c.currentPrice);

        // Update daily history
        if (dayChanged) {
            c.dailyHistory.push({ time: state.gameDateMs, price: c.currentPrice });
        }
    });
}

function catchUpOfflineTime() {
    const now = Date.now();
    let timeDiff = now - state.lastSavedRealTime;
    
    if (timeDiff > 0) {
        // Limit offline simulation to max 3 days real time (prevents freezing)
        if (timeDiff > 3 * 24 * 60 * 60 * 1000) timeDiff = 3 * 24 * 60 * 60 * 1000;
        
        const ticksToSimulate = Math.floor(timeDiff / 100);
        for(let i=0; i<ticksToSimulate; i++) {
            simulateTick();
        }
        console.log(`Simulated ${ticksToSimulate} ticks offline.`);
    }
}

// --- UI Rendering ---
function renderCompanyList() {
    elCompanyList.innerHTML = '';
    companies.forEach(c => {
        const item = document.createElement('div');
        item.className = `company-item ${c.id === selectedCompanyId ? 'active' : ''}`;
        
        const change = c.currentPrice - c.history[0];
        const changePct = (change / c.history[0]) * 100;
        const changeClass = change >= 0 ? 'positive' : 'negative';
        
        item.innerHTML = `
            <div class="comp-name">${c.name}</div>
            <div class="comp-details">
                <div class="comp-price">$${c.currentPrice.toFixed(2)}</div>
                <div class="comp-change change ${changeClass}">${change >= 0 ? '+' : ''}${changePct.toFixed(2)}%</div>
            </div>
        `;
        item.addEventListener('click', () => {
            selectedCompanyId = c.id;
            displayedPrice = getSelectedCompany().currentPrice;
            renderCompanyList();
            updateTradeInfo();
        });
        elCompanyList.appendChild(item);
    });
}

function renderPortfolio() {
    elPortfolioList.innerHTML = '';
    let totalAssetValue = state.balance;
    let hasItems = false;

    for (const [id, data] of Object.entries(state.portfolio)) {
        if (data.amount <= 0.0001) continue; 
        hasItems = true;
        const comp = companies.find(c => c.id === id);
        const currentValue = comp.currentPrice * data.amount;
        totalAssetValue += currentValue;
        
        const profit = currentValue - (data.avgPrice * data.amount);
        const profitClass = profit >= 0 ? 'positive' : 'negative';

        const item = document.createElement('div');
        item.className = 'portfolio-item';
        item.innerHTML = `
            <div>
                <strong>${comp.name}</strong> <br>
                <span class="label">${data.amount.toFixed(4)} adet</span><br>
                <span class="label" style="text-transform:none; color:var(--text-secondary)">Maliyet: $${data.avgPrice.toFixed(2)}</span>
            </div>
            <div style="text-align:right">
                <div>$${currentValue.toFixed(2)}</div>
                <div class="change ${profitClass}" style="font-size:12px">${profit>=0?'+':''}$${profit.toFixed(2)}</div>
            </div>
        `;
        elPortfolioList.appendChild(item);
    }
    
    if (!hasItems) elPortfolioList.innerHTML = '<div class="empty-msg">Portföyünüz boş.</div>';
    elPortfolioTotal.innerText = `$${totalAssetValue.toFixed(2)}`;
}

function renderHistory() {
    elHistoryList.innerHTML = '';
    if (state.history.length === 0) {
        elHistoryList.innerHTML = '<div class="empty-msg">İşlem geçmişi yok.</div>';
        return;
    }
    const recent = [...state.history].reverse().slice(0, 10);
    recent.forEach(h => {
        const item = document.createElement('div');
        item.className = 'history-item';
        const typeClass = h.type === 'AL' ? 'hist-buy' : 'hist-sell';
        item.innerHTML = `
            <div><div class="${typeClass}">${h.type}</div><div class="label">${h.date}</div></div>
            <div style="text-align:right"><strong>${h.company}</strong><br><span>${h.amount.toFixed(4)} adet ($${h.total.toFixed(2)})</span></div>
        `;
        elHistoryList.appendChild(item);
    });
}

function renderNews() {
    elLatestNews.innerHTML = '';
    if (state.newsArchive.length === 0) {
        elLatestNews.innerHTML = '<div class="empty-msg">Henüz bir haber yok...</div>';
        return;
    }
    const recent = [...state.newsArchive].reverse().slice(0, 3);
    recent.forEach(n => {
        const item = document.createElement('div');
        item.className = `news-item ${n.impact > 0 ? 'positive' : 'negative'}`;
        item.innerHTML = `<span class="news-date">${n.dateStr}</span>${n.text}`;
        elLatestNews.appendChild(item);
    });
}

function renderNewsArchive() {
    elNewsArchiveList.innerHTML = '';
    if (state.newsArchive.length === 0) {
        elNewsArchiveList.innerHTML = '<div class="empty-msg">Arşiv boş.</div>';
        return;
    }
    [...state.newsArchive].reverse().forEach(n => {
        const item = document.createElement('div');
        item.className = `news-item ${n.impact > 0 ? 'positive' : 'negative'}`;
        item.innerHTML = `<span class="news-date">${n.dateStr}</span>${n.text}`;
        elNewsArchiveList.appendChild(item);
    });
}

function getSelectedCompany() { return companies.find(c => c.id === selectedCompanyId); }

// --- Trading Controls ---
tabUsd.addEventListener('click', () => {
    inputMode = 'usd';
    tabUsd.classList.add('active'); tabShare.classList.remove('active');
    elEstimateText.innerText = 'Tahmini Alınacak:';
    inputTrade.value = '0.00'; updateTradeInfo();
});
tabShare.addEventListener('click', () => {
    inputMode = 'share';
    tabShare.classList.add('active'); tabUsd.classList.remove('active');
    elEstimateText.innerText = 'Gereken Tutar:';
    inputTrade.value = '0.00'; updateTradeInfo();
});

// Manual Input Event
inputTrade.addEventListener('input', () => {
    if(inputTrade.value < 0) inputTrade.value = 0;
    updateTradeInfo();
});

// Buttons (+/-)
document.querySelectorAll('.amt-btn[data-dir]').forEach(btn => {
    btn.addEventListener('click', (e) => {
        let val = parseFloat(inputTrade.value) || 0;
        const dir = parseInt(e.target.dataset.dir);
        // Step size based on mode
        const step = inputMode === 'usd' ? 10 : 1;
        val += dir * step;
        if(val < 0) val = 0;
        inputTrade.value = inputMode === 'usd' ? val.toFixed(2) : val.toFixed(4);
        updateTradeInfo();
    });
});

// Quick Add
document.querySelectorAll('.quick-btn:not(#btn-max)').forEach(btn => {
    btn.addEventListener('click', (e) => {
        let val = parseFloat(inputTrade.value) || 0;
        val += parseFloat(e.target.dataset.val);
        inputTrade.value = inputMode === 'usd' ? val.toFixed(2) : val.toFixed(4);
        updateTradeInfo();
    });
});

document.getElementById('btn-max').addEventListener('click', () => {
    const comp = getSelectedCompany();
    if(inputMode === 'usd') {
        inputTrade.value = state.balance.toFixed(2);
    } else {
        const maxShares = state.balance / comp.currentPrice;
        inputTrade.value = maxShares.toFixed(4);
    }
    updateTradeInfo();
});

function getInputValue() { return parseFloat(inputTrade.value) || 0; }

function updateTradeInfo() {
    const comp = getSelectedCompany();
    let val = getInputValue();
    
    if (inputMode === 'usd') {
        elEstimateVal.innerText = val > 0 ? `${(val / comp.currentPrice).toFixed(4)} Adet` : '0.0000 Adet';
    } else {
        elEstimateVal.innerText = val > 0 ? `$${(val * comp.currentPrice).toFixed(2)}` : '$0.00';
    }

    const requiredUsd = inputMode === 'usd' ? val : val * comp.currentPrice;
    const ownedShares = state.portfolio[selectedCompanyId] ? state.portfolio[selectedCompanyId].amount : 0;

    elBtnBuy.disabled = val <= 0 || requiredUsd > state.balance;
    elBtnSell.disabled = ownedShares < 0.0001; 
}

function addHistory(type, companyName, amount, price, total) {
    const d = new Date(state.gameDateMs);
    const dateStr = d.toLocaleDateString('tr-TR') + ' ' + d.toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'});
    state.history.push({ date: dateStr, type, company: companyName, amount, price, total });
    saveData(); renderHistory();
}

function showNotification(text, type, x, y) {
    const el = document.createElement('div');
    el.className = `notification ${type}`;
    el.innerText = text;
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    elNotifications.appendChild(el);
    setTimeout(() => el.remove(), 1500);
}

elBtnBuy.addEventListener('click', () => {
    const comp = getSelectedCompany();
    const val = getInputValue();
    const usdCost = inputMode === 'usd' ? val : val * comp.currentPrice;
    const sharesToBuy = inputMode === 'usd' ? val / comp.currentPrice : val;

    if (usdCost > 0 && usdCost <= state.balance) {
        state.balance -= usdCost;
        if (!state.portfolio[comp.id]) state.portfolio[comp.id] = { amount: 0, avgPrice: 0 };
        
        const p = state.portfolio[comp.id];
        const totalCostBefore = p.amount * p.avgPrice;
        p.amount += sharesToBuy;
        p.avgPrice = (totalCostBefore + usdCost) / p.amount;

        addHistory('AL', comp.name, sharesToBuy, comp.currentPrice, usdCost);
        const rect = elBtnBuy.getBoundingClientRect();
        showNotification(`-$${usdCost.toFixed(2)}`, 'loss', rect.left, rect.top - 20);
        
        inputTrade.value = '0.00'; 
        updateTradeInfo(); renderPortfolio();
        elBalance.innerText = `$${state.balance.toFixed(2)}`;
    }
});

elBtnSell.addEventListener('click', () => {
    const comp = getSelectedCompany();
    const p = state.portfolio[comp.id];
    let val = getInputValue();
    
    if (p && p.amount >= 0.0001) {
        let sharesToSell = 0;
        
        if (val <= 0) {
            sharesToSell = p.amount; // Sell All
        } else {
            sharesToSell = inputMode === 'usd' ? val / comp.currentPrice : val;
            // Clamp to max owned!
            if (sharesToSell > p.amount) {
                sharesToSell = p.amount;
                // Correct the input field visually so user knows it was clamped
                if(inputMode === 'share') inputTrade.value = sharesToSell.toFixed(4);
                if(inputMode === 'usd') inputTrade.value = (sharesToSell * comp.currentPrice).toFixed(2);
            }
        }
        
        const valueToSell = sharesToSell * comp.currentPrice;
        const costBasis = sharesToSell * p.avgPrice;
        const profit = valueToSell - costBasis;

        state.balance += valueToSell; 
        p.amount -= sharesToSell;
        if (p.amount < 0.0001) p.amount = 0; 

        addHistory('SAT', comp.name, sharesToSell, comp.currentPrice, valueToSell);
        const rect = elBtnSell.getBoundingClientRect();
        const text = profit >= 0 ? `+$${profit.toFixed(2)}` : `-$${Math.abs(profit).toFixed(2)}`;
        showNotification(text, profit >= 0 ? 'profit' : 'loss', rect.left, rect.top - 20);

        inputTrade.value = '0.00';
        updateTradeInfo(); renderPortfolio();
        elBalance.innerText = `$${state.balance.toFixed(2)}`;
    }
});

// --- News Engine ---
const newsTemplates = [
    { text: " {company} yeni nesil devrimsel ürününü tanıttı! Gelecek 2 haftada büyüme bekleniyor.", totalImpact: 15, durationDays: 14 },
    { text: " {company} CEO'su yolsuzluk iddiaları nedeniyle istifa etti.", totalImpact: -20, durationDays: 7 },
    { text: " Küresel analistler {company} için güçlü büyüme öngörüyor.", totalImpact: 10, durationDays: 30 },
    { text: " {company} hakkında vergi kaçakçılığı soruşturması başlatıldı.", totalImpact: -25, durationDays: 14 },
    { text: " {company} son çeyrekte tüm beklentileri aşarak rekor kâr açıkladı.", totalImpact: 12, durationDays: 5 },
    { text: " {company} fabrikasında büyük bir yangın çıktı, üretim durdu.", totalImpact: -15, durationDays: 10 }
];

function generateNews() {
    const comp = companies[Math.floor(Math.random() * companies.length)];
    const template = newsTemplates[Math.floor(Math.random() * newsTemplates.length)];
    const impactVal = template.totalImpact * (0.8 + Math.random() * 0.4); // Randomize slighty
    
    const durationMs = template.durationDays * 24 * 60 * 60 * 1000; // Game ms
    const ticksInDuration = durationMs / MS_PER_TICK;
    const impactPerTick = impactVal / ticksInDuration;

    comp.activeNews.push({
        startTime: state.gameDateMs,
        endTime: state.gameDateMs + durationMs,
        impactPerTick: impactPerTick
    });

    const d = new Date(state.gameDateMs);
    state.newsArchive.push({
        dateStr: d.toLocaleDateString('tr-TR') + ' ' + d.toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'}),
        text: template.text.replace('{company}', comp.name),
        impact: impactVal,
        companyId: comp.id
    });
    saveData(); 
    renderNews();
    showNotification("YENİ HABER!", impactVal > 0 ? 'profit' : 'loss', window.innerWidth/2 - 50, 50);
}

// 60 seconds real time = 1 Game Month = 1 News 
setInterval(generateNews, 60000);
setTimeout(generateNews, 5000); // 1 initial news

document.getElementById('btn-news-archive').addEventListener('click', () => { renderNewsArchive(); elNewsArchiveModal.classList.remove('hidden'); });
document.getElementById('btn-close-modal').addEventListener('click', () => elNewsArchiveModal.classList.add('hidden'));

// --- Chart & Render Loop ---
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        chartTimeframe = e.target.dataset.time;
        updateChartSmoothly();
    });
});

function setupSVG() {
    const svg = document.getElementById('chart');
    if (!document.getElementById('gradient-up')) {
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const mkGrad = (id, color) => {
            const g = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
            g.setAttribute('id', id); g.setAttribute('x1', '0%'); g.setAttribute('y1', '0%'); g.setAttribute('x2', '0%'); g.setAttribute('y2', '100%');
            const s1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop'); s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', color); s1.setAttribute('stop-opacity', '1');
            const s2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop'); s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', color); s2.setAttribute('stop-opacity', '0');
            g.appendChild(s1); g.appendChild(s2); return g;
        }
        defs.appendChild(mkGrad('gradient-up', '#3fb950'));
        defs.appendChild(mkGrad('gradient-down', '#f85149'));
        svg.insertBefore(defs, svg.firstChild);
    }
}

function updateChartSmoothly() {
    const comp = getSelectedCompany();
    const width = 800, height = 300, padding = 20;
    
    // Determine data source based on timeframe
    let dataPoints = [];
    if (chartTimeframe === 'live') {
        dataPoints = comp.history;
    } else {
        const msPerDay = 24 * 60 * 60 * 1000;
        let daysLimit = 0;
        if (chartTimeframe === '1W') daysLimit = 7;
        if (chartTimeframe === '1M') daysLimit = 30;
        // if ALL, daysLimit = 0 (take all)
        
        let filtered = comp.dailyHistory;
        if (daysLimit > 0) {
            const cutoff = state.gameDateMs - (daysLimit * msPerDay);
            filtered = comp.dailyHistory.filter(d => d.time >= cutoff);
        }
        dataPoints = filtered.map(d => d.price);
        
        // If not enough data, pad with current price
        if (dataPoints.length < 2) dataPoints = [comp.currentPrice, comp.currentPrice];
    }

    let min = Math.min(...dataPoints), max = Math.max(...dataPoints);
    
    // Minimum scaling margin (e.g. 5% of base price)
    const minMargin = comp.basePrice * 0.05; 
    const range = max - min;
    
    if (range < minMargin) {
        // Expand the Y-axis so small fluctuations don't look huge
        const center = (max + min) / 2;
        min = center - (minMargin / 2);
        max = center + (minMargin / 2);
    } else {
        // Normal 20% padding
        min -= range * 0.2; max += range * 0.2; 
    }

    const stepX = width / (dataPoints.length - 1);
    let dLineArr = [], dAreaArr = [];
    
    dataPoints.forEach((price, index) => {
        const x = index * stepX;
        const normalized = (price - min) / (max - min);
        const y = height - padding - (normalized * (height - 2*padding));
        
        if (index === 0) { 
            dLineArr.push(`M${x},${y}`); 
            dAreaArr.push(`M${x},${y}`); 
        } else {
            const prevX = (index - 1) * stepX, prevNormalized = (dataPoints[index-1] - min) / (max - min);
            const prevY = height - padding - (prevNormalized * (height - 2*padding));
            const cpX = prevX + (x - prevX) / 2;
            const str = `C${cpX},${prevY} ${cpX},${y} ${x},${y}`;
            dLineArr.push(str);
            dAreaArr.push(str);
        }
    });

    dAreaArr.push(`L${width},${height} L0,${height} Z`);
    elChartLine.setAttribute('d', dLineArr.join(' '));
    elChartArea.setAttribute('d', dAreaArr.join(' '));

    const isUp = dataPoints[dataPoints.length - 1] >= dataPoints[0];
    elChartLine.style.stroke = isUp ? '#3fb950' : '#f85149';
    elChartArea.style.fill = isUp ? 'url(#gradient-up)' : 'url(#gradient-down)';
}

// Logic Tick 10 FPS
setInterval(() => {
    simulateTick();
    if(Date.now() - state.lastSavedRealTime > 5000) saveData(); // Autosave every 5s
}, 100);

// Render Loop 60 FPS
function render() {
    const comp = getSelectedCompany();
    displayedPrice += (comp.currentPrice - displayedPrice) * 0.1;
    
    elSelName.innerText = comp.name;
    elSelPrice.innerText = `$${displayedPrice.toFixed(2)}`;
    
    const change = comp.currentPrice - comp.history[0];
    const changePct = (change / comp.history[0]) * 100;
    elSelChange.innerText = `${change >= 0 ? '+' : ''}${changePct.toFixed(2)}%`;
    elSelChange.className = `change ${change >= 0 ? 'positive' : 'negative'}`;

    // Update Game Date Header
    const d = new Date(state.gameDateMs);
    elGameDate.innerText = d.toLocaleDateString('tr-TR', { day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' });

    const items = elCompanyList.querySelectorAll('.company-item');
    companies.forEach((c, i) => {
        if(items[i]){
            items[i].querySelector('.comp-price').innerText = `$${c.currentPrice.toFixed(2)}`;
            const cChange = c.currentPrice - c.history[0], cPct = (cChange / c.history[0]) * 100;
            const changeEl = items[i].querySelector('.comp-change');
            changeEl.innerText = `${cChange >= 0 ? '+' : ''}${cPct.toFixed(2)}%`;
            changeEl.className = `comp-change change ${cChange >= 0 ? 'positive' : 'negative'}`;
        }
    });

    updateChartSmoothly();
    requestAnimationFrame(render);
}

// Bootstrap
loadData(); 
catchUpOfflineTime(); // Simulates time passed while game was closed
setupSVG(); 
renderCompanyList(); 
renderPortfolio(); 
renderHistory(); 
renderNews();
elBalance.innerText = `$${state.balance.toFixed(2)}`;
updateTradeInfo();
requestAnimationFrame(render);
