// Global variables for charts
let burnChart = null;
let baseFeeChart = null;
let stablecoinChart = null;
let currentTimeRange = '5m';
let currentStablecoinRange = '7d';

// Initialize the dashboard
document.addEventListener('DOMContentLoaded', () => {
    console.log('Ultra Sound Polygon Dashboard Loaded');
    
    // Initial data fetch
    fetchAllData();
    
    // Refresh data every 30 seconds
    setInterval(fetchAllData, 30000);
    
    // Setup time range selector listeners
    setupTimeRangeSelectors();
});

// Setup time range selector buttons
function setupTimeRangeSelectors() {
    document.querySelectorAll('.range-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentTimeRange = this.dataset.range;
            fetchBurnData();
        });
    });
    
    document.querySelectorAll('.range-btn-base').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.range-btn-base').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentTimeRange = this.dataset.range;
            fetchBurnData();
        });
    });
    
    document.querySelectorAll('.range-btn-stablecoin').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.range-btn-stablecoin').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentStablecoinRange = this.dataset.range;
            fetchStablecoinVolume();
        });
    });
}

// Fetch all data from API endpoints
async function fetchAllData() {
    await Promise.all([
        fetchNetworkStatus(),
        fetchBurnData(),
        fetchGasStats(),
        fetchInflationRates(),
        fetchPolygonNews(),
        fetchStablecoinVolume(),
        fetchAirdrops()
    ]);
}

// Fetch network status
async function fetchNetworkStatus() {
    try {
        const response = await fetch('/api/network-status');
        const data = await response.json();
        
        if (data.connected) {
            document.getElementById('network-status').textContent = '✓ Connected';
            document.getElementById('network-status').style.color = '#10b981';
            document.getElementById('latest-block').textContent = data.latest_block.toLocaleString();
        } else {
            document.getElementById('network-status').textContent = '✗ Disconnected';
            document.getElementById('network-status').style.color = '#ef4444';
        }
    } catch (error) {
        console.error('Error fetching network status:', error);
        document.getElementById('network-status').textContent = '✗ Error';
        document.getElementById('network-status').style.color = '#ef4444';
    }
}

// Fetch burn data
async function fetchBurnData() {
    try {
        // Show loading spinner
        const loadingEl = document.getElementById('burn-chart-loading');
        if (loadingEl) loadingEl.style.display = 'block';
        
        console.log('Fetching burn data for range:', currentTimeRange);
        const response = await fetch(`/api/burn-data?range=${currentTimeRange}`);
        const data = await response.json();
        
        console.log('Received burn data:', data);
        
        if (data.error) {
            console.error('Burn data error:', data.error);
        }
        
        if (data.warning) {
            console.warn('Data warning:', data.warning);
        }
        
        // Update main stats
        document.getElementById('total-burned').textContent = 
            formatNumberWithCommas(data.total_burned.toFixed(4)) + ' POL';
        
        document.getElementById('burn-rate-day').textContent = 
            formatNumberWithCommas(data.burn_rate_per_day.toFixed(2)) + ' POL';
        
        document.getElementById('burn-rate-year').textContent = 
            formatNumberWithCommas(data.burn_rate_per_year.toFixed(0)) + ' POL';
        
        // Update blocks table with most recent blocks
        if (data.blocks && data.blocks.length > 0) {
            updateBlocksTable(data.blocks);
        }
        
        // Update charts with all data
        if (data.chart_data && Array.isArray(data.chart_data) && data.chart_data.length > 0) {
            console.log(`Updating charts with ${data.chart_data.length} blocks for range: ${currentTimeRange}`);
            updateCharts(data.chart_data);
        } else {
            console.warn('No chart data available. Data received:', data);
        }
    } catch (error) {
        console.error('Error fetching burn data:', error);
    } finally {
        // Hide loading spinner
        const loadingEl = document.getElementById('burn-chart-loading');
        if (loadingEl) loadingEl.style.display = 'none';
    }
}

// Fetch gas statistics
async function fetchGasStats() {
    try {
        const response = await fetch('/api/gas-stats');
        const data = await response.json();
        
        document.getElementById('gas-price').textContent = 
            formatNumberWithCommas(data.current.toFixed(2)) + ' Gwei';
        
        document.getElementById('base-fee-current').textContent = 
            formatNumberWithCommas(data.current.toFixed(2)) + ' Gwei';
        
        document.getElementById('gas-min').textContent = formatNumberWithCommas(data.min.toFixed(2));
        document.getElementById('gas-avg').textContent = formatNumberWithCommas(data.average.toFixed(2));
        document.getElementById('gas-max').textContent = formatNumberWithCommas(data.max.toFixed(2));
    } catch (error) {
        console.error('Error fetching gas stats:', error);
    }
}

// Fetch inflation rates
async function fetchInflationRates() {
    try {
        console.log('Fetching inflation rates...');
        const response = await fetch('/api/inflation-rates');
        const data = await response.json();
        
        console.log('Received inflation data:', data);
        
        // Update inflation rate displays
        ['1h', '1d', '1w', '1m', '1y'].forEach(period => {
            const element = document.getElementById(`inflation-${period}`);
            if (element && data[period]) {
                const rate = data[period].rate;
                element.textContent = (rate >= 0 ? '+' : '') + rate.toFixed(4) + '%';
                element.className = 'inflation-value ' + (rate >= 0 ? 'positive' : 'negative');
                console.log(`Updated inflation-${period}:`, element.textContent);
            } else {
                console.warn(`No data for period ${period}`);
            }
        });
    } catch (error) {
        console.error('Error fetching inflation rates:', error);
    }
}

// Update blocks table
function updateBlocksTable(blocks) {
    const tbody = document.getElementById('blocks-tbody');
    tbody.innerHTML = '';
    
    blocks.forEach(block => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>#${formatNumberWithCommas(block.number.toString())}</td>
            <td>${formatNumberWithCommas(block.burned.toFixed(6))} POL</td>
            <td>${formatNumberWithCommas(block.baseFee.toFixed(2))} Gwei</td>
            <td>${formatNumberWithCommas((block.gasUsed / 1e6).toFixed(2))}M</td>
        `;
        tbody.appendChild(row);
    });
}

// Update charts
function updateCharts(blocks) {
    if (!blocks || blocks.length === 0) {
        console.error('No blocks data to display');
        return;
    }
    
    console.log('Updating charts with blocks:', blocks.length);
    
    // Data is already in chronological order from backend
    const labels = blocks.map(b => formatDateTime(b.datetime));
    const cumulativeBurnData = blocks.map(b => b.cumulative_burned || 0);
    const inflationRateData = blocks.map(b => b.inflation_rate || 0);
    const netIssuanceData = blocks.map(b => b.net_issuance || 0);
    const baseFeeData = blocks.map(b => b.baseFee);
    
    console.log('Chart data prepared - labels:', labels.length);
    
    // Update or create burn chart with dual axis
    const burnCanvas = document.getElementById('burnChart');
    if (!burnCanvas) {
        console.error('Burn chart canvas not found');
        return;
    }
    
    const burnCtx = burnCanvas.getContext('2d');
    
    if (burnChart) {
        burnChart.data.labels = labels;
        burnChart.data.datasets[0].data = cumulativeBurnData;
        burnChart.data.datasets[1].data = netIssuanceData;
        burnChart.data.datasets[2].data = inflationRateData;
        burnChart.update('none');
        console.log('Burn chart updated');
    } else {
        try {
            burnChart = new Chart(burnCtx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'Cumulative POL Burned',
                            data: cumulativeBurnData,
                            borderColor: '#f59e0b',
                            backgroundColor: 'rgba(245, 158, 11, 0.1)',
                            tension: 0.4,
                            fill: true,
                            yAxisID: 'y'
                        },
                        {
                            label: 'Net Issuance',
                            data: netIssuanceData,
                            borderColor: '#8b5cf6',
                            backgroundColor: 'rgba(139, 92, 246, 0.1)',
                            tension: 0.4,
                            fill: false,
                            yAxisID: 'y'
                        },
                        {
                            label: 'Net Inflation Rate (%)',
                            data: inflationRateData,
                            borderColor: '#10b981',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            tension: 0.4,
                            fill: false,
                            yAxisID: 'y1'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: {
                        duration: 0
                    },
                    interaction: {
                        mode: 'index',
                        intersect: false,
                    },
                    plugins: {
                        legend: {
                            labels: {
                                color: '#f1f5f9'
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    let label = context.dataset.label || '';
                                    if (label) {
                                        label += ': ';
                                    }
                                    if (context.parsed.y !== null) {
                                        if (context.datasetIndex === 0 || context.datasetIndex === 1) {
                                            // Cumulative Burned or Net Issuance
                                            label += formatNumberWithCommas(context.parsed.y.toFixed(4)) + ' POL';
                                        } else {
                                            // Inflation Rate (as decimal)
                                            label += (context.parsed.y * 100).toFixed(2) + '%';
                                        }
                                    }
                                    return label;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            type: 'linear',
                            display: true,
                            position: 'left',
                            beginAtZero: true,
                            ticks: {
                                color: '#94a3b8',
                                callback: function(value) {
                                    return formatNumberWithCommas(value.toFixed(2)) + ' POL';
                                }
                            },
                            grid: {
                                color: 'rgba(51, 65, 85, 0.5)'
                            },
                            title: {
                                display: true,
                                text: 'Cumulative Burned (POL)',
                                color: '#f59e0b'
                            }
                        },
                        y1: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            ticks: {
                                color: '#94a3b8',
                                callback: function(value) {
                                    return (value * 100).toFixed(2) + '%';
                                }
                            },
                            grid: {
                                drawOnChartArea: false,
                            },
                            title: {
                                display: true,
                                text: 'Inflation Rate (%)',
                                color: '#10b981'
                            }
                        },
                        x: {
                            ticks: {
                                color: '#94a3b8',
                                maxRotation: 45,
                                minRotation: 45
                            },
                            grid: {
                                color: 'rgba(51, 65, 85, 0.5)'
                            }
                        }
                    }
                }
            });
            console.log('Burn chart created successfully');
        } catch (error) {
            console.error('Error creating burn chart:', error);
        }
    }
    
    // Update or create base fee chart
    const baseFeeCanvas = document.getElementById('baseFeeChart');
    if (!baseFeeCanvas) {
        console.error('Base fee chart canvas not found');
        return;
    }
    
    const baseFeeCtx = baseFeeCanvas.getContext('2d');
    
    if (baseFeeChart) {
        baseFeeChart.data.labels = labels;
        baseFeeChart.data.datasets[0].data = baseFeeData;
        baseFeeChart.update('none'); // Update without animation
        console.log('Base fee chart updated');
    } else {
        try {
            baseFeeChart = new Chart(baseFeeCtx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Base Fee (Gwei)',
                    data: baseFeeData,
                    borderColor: '#8247e5',
                    backgroundColor: 'rgba(130, 71, 229, 0.1)',
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 750
                },
                plugins: {
                    legend: {
                        labels: {
                            color: '#f1f5f9'
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            color: '#94a3b8',
                            callback: function(value) {
                                return value.toFixed(2) + ' Gwei';
                            }
                        },
                        grid: {
                            color: 'rgba(51, 65, 85, 0.5)'
                        }
                    },
                    x: {
                        ticks: {
                            color: '#94a3b8',
                            maxRotation: 45,
                            minRotation: 45
                        },
                        grid: {
                            color: 'rgba(51, 65, 85, 0.5)'
                        }
                    }
                }
            }
        });
        console.log('Base fee chart created successfully');
        } catch (error) {
            console.error('Error creating base fee chart:', error);
        }
    }
}

// Utility function to format datetime
function formatDateTime(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    // If less than 1 hour ago, show time
    if (diffMins < 60) {
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    // If less than 24 hours ago, show time
    else if (diffHours < 24) {
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    // If less than 7 days ago, show date and time
    else if (diffDays < 7) {
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
    // Otherwise show full date
    else {
        return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    }
}

// Utility function to format numbers with commas
function formatNumberWithCommas(num) {
    const parts = num.toString().split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
}

// Utility function to format large numbers
function formatNumber(num) {
    if (num >= 1e9) {
        return (num / 1e9).toFixed(2) + 'B';
    } else if (num >= 1e6) {
        return (num / 1e6).toFixed(2) + 'M';
    } else if (num >= 1e3) {
        return (num / 1e3).toFixed(2) + 'K';
    }
    return num.toFixed(2);
}

// Fetch Polygon news from Twitter
async function fetchPolygonNews() {
    try {
        const response = await fetch('/api/polygon-news');
        const data = await response.json();
        
        const container = document.getElementById('news-container');
        
        if (data.tweets && data.tweets.length > 0) {
            container.innerHTML = data.tweets.map(tweet => `
                <div class="news-item">
                    <div class="news-text">${tweet.text}</div>
                    <div class="news-meta">
                        <span>${new Date(tweet.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        <span class="news-source">${data.source === 'twitter_api' ? 'Live from Twitter' : 'Sample News'}</span>
                    </div>
                </div>
            `).join('');
            
            if (data.note) {
                container.innerHTML += `<div class="news-item" style="background: rgba(139, 92, 246, 0.1);"><div class="news-text" style="color: var(--primary-color); font-size: 0.9em;">ℹ️ ${data.note}</div></div>`;
            }
        } else {
            container.innerHTML = '<div class="loading">No news available</div>';
        }
    } catch (error) {
        console.error('Error fetching news:', error);
        document.getElementById('news-container').innerHTML = '<div class="loading">Error loading news</div>';
    }
}

// Fetch stablecoin volume data
async function fetchStablecoinVolume() {
    try {
        const loadingEl = document.getElementById('stablecoin-chart-loading');
        if (loadingEl) loadingEl.style.display = 'block';
        
        const response = await fetch(`/api/stablecoin-volume?range=${currentStablecoinRange}`);
        const data = await response.json();
        
        // Update stats
        document.getElementById('usdc-volume').textContent = '$' + formatNumber(data.daily_volume.USDC);
        document.getElementById('usdt-volume').textContent = '$' + formatNumber(data.daily_volume.USDT);
        document.getElementById('total-stablecoin-volume').textContent = '$' + formatNumber(data.total_daily);
        
        // Update chart
        const ctx = document.getElementById('stablecoinChart').getContext('2d');
        
        if (stablecoinChart) {
            stablecoinChart.data.labels = data.chart_data.map(d => d.date);
            stablecoinChart.data.datasets[0].data = data.chart_data.map(d => d.USDC);
            stablecoinChart.data.datasets[1].data = data.chart_data.map(d => d.USDT);
            stablecoinChart.data.datasets[2].data = data.chart_data.map(d => d.DAI);
            stablecoinChart.update('none');
        } else {
            stablecoinChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: data.chart_data.map(d => d.date),
                    datasets: [
                        {
                            label: 'USDC',
                            data: data.chart_data.map(d => d.USDC),
                            borderColor: '#2775CA',
                            backgroundColor: 'rgba(39, 117, 202, 0.1)',
                            tension: 0.4,
                            fill: true
                        },
                        {
                            label: 'USDT',
                            data: data.chart_data.map(d => d.USDT),
                            borderColor: '#26A17B',
                            backgroundColor: 'rgba(38, 161, 123, 0.1)',
                            tension: 0.4,
                            fill: true
                        },
                        {
                            label: 'DAI',
                            data: data.chart_data.map(d => d.DAI),
                            borderColor: '#F4B731',
                            backgroundColor: 'rgba(244, 183, 49, 0.1)',
                            tension: 0.4,
                            fill: true
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 0 },
                    plugins: {
                        legend: {
                            labels: { color: '#f1f5f9' }
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    return context.dataset.label + ': $' + formatNumber(context.parsed.y);
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                color: '#94a3b8',
                                callback: function(value) {
                                    return '$' + formatNumber(value);
                                }
                            },
                            grid: { color: 'rgba(51, 65, 85, 0.5)' }
                        },
                        x: {
                            ticks: { color: '#94a3b8' },
                            grid: { color: 'rgba(51, 65, 85, 0.5)' }
                        }
                    }
                }
            });
        }
    } catch (error) {
        console.error('Error fetching stablecoin volume:', error);
    } finally {
        const loadingEl = document.getElementById('stablecoin-chart-loading');
        if (loadingEl) loadingEl.style.display = 'none';
    }
}

// Fetch airdrops data
async function fetchAirdrops() {
    try {
        const response = await fetch('/api/airdrops');
        const data = await response.json();
        
        // Update active airdrops
        const activeContainer = document.getElementById('active-airdrops');
        if (data.active && data.active.length > 0) {
            activeContainer.innerHTML = data.active.map(airdrop => `
                <div class="airdrop-card">
                    <div class="airdrop-header">
                        <div class="airdrop-project">${airdrop.project}</div>
                        <div class="airdrop-status status-${airdrop.status.toLowerCase()}">${airdrop.status}</div>
                    </div>
                    <div class="airdrop-description">${airdrop.description}</div>
                    <div class="airdrop-details">
                        ${airdrop.eligibility ? `<div class="airdrop-detail"><strong>Eligibility:</strong> ${airdrop.eligibility}</div>` : ''}
                        ${airdrop.estimated_date ? `<div class="airdrop-detail"><strong>Estimated:</strong> ${airdrop.estimated_date}</div>` : ''}
                        ${airdrop.claim_deadline ? `<div class="airdrop-detail"><strong>Claim By:</strong> ${airdrop.claim_deadline}</div>` : ''}
                        ${airdrop.token ? `<div class="airdrop-detail"><strong>Token:</strong> ${airdrop.token}</div>` : ''}
                    </div>
                </div>
            `).join('');
        } else {
            activeContainer.innerHTML = '<div class="loading">No active airdrops</div>';
        }
        
        // Update completed airdrops
        const completedContainer = document.getElementById('completed-airdrops');
        if (data.completed && data.completed.length > 0) {
            completedContainer.innerHTML = data.completed.map(airdrop => `
                <div class="airdrop-card">
                    <div class="airdrop-header">
                        <div class="airdrop-project">${airdrop.project}</div>
                        <div class="airdrop-status status-completed">${airdrop.status}</div>
                    </div>
                    <div class="airdrop-description">${airdrop.description}</div>
                    <div class="airdrop-details">
                        ${airdrop.date ? `<div class="airdrop-detail"><strong>Date:</strong> ${airdrop.date}</div>` : ''}
                        ${airdrop.token ? `<div class="airdrop-detail"><strong>Token:</strong> ${airdrop.token}</div>` : ''}
                        ${airdrop.amount ? `<div class="airdrop-detail"><strong>Amount:</strong> ${airdrop.amount}</div>` : ''}
                    </div>
                </div>
            `).join('');
        } else {
            completedContainer.innerHTML = '<div class="loading">No completed airdrops</div>';
        }
    } catch (error) {
        console.error('Error fetching airdrops:', error);
    }
}
