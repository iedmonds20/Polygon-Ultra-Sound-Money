from flask import Flask, jsonify, render_template, request
from web3 import Web3
from web3.middleware import geth_poa_middleware
from datetime import datetime, timedelta
import os
import requests

app = Flask(__name__)

# Connect to Polygon Network
POLYGON_RPC = "https://polygon-bor-rpc.publicnode.com"
w3 = Web3(Web3.HTTPProvider(POLYGON_RPC))
w3.middleware_onion.inject(geth_poa_middleware, layer=0)

# EIP-1559 was activated on Polygon with the London hardfork
# Base fee burn mechanism similar to Ethereum

# Major stablecoin addresses on Polygon
STABLECOINS = {
    'USDC': '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    'USDT': '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    'DAI': '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
    'USDC.e': '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174'  # Bridged USDC
}

# ERC20 Transfer event signature
TRANSFER_EVENT_SIGNATURE = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

def calculate_burn_rate(time_range='5m'):
    """Calculate POL burn rate from recent blocks based on time range"""
    try:
        latest_block = w3.eth.block_number
        latest_block_data = w3.eth.get_block(latest_block)
        current_time = latest_block_data['timestamp']
        
        # Define time ranges in seconds and aggressive sampling for performance
        # Target ~50-200 data points per chart for optimal performance
        time_ranges = {
            '5m': (300, 1),      # (seconds, block_step) - ~150 blocks
            '1h': (3600, 5),     # Sample every 5th block - ~360 blocks
            '1d': (86400, 50),   # Sample every 50th block - ~86 blocks
            '7d': (604800, 350), # Sample every 350th block - ~86 blocks
            '30d': (2592000, 1500),  # Sample every 1500th block - ~86 blocks
            'all': (current_time - 1620000000, 5000)  # Sample every 5000th block
        }
        
        seconds_back, block_step = time_ranges.get(time_range, (3600, 2))
        target_time = current_time - seconds_back
        
        total_burned = 0
        blocks_data = []
        block_num = latest_block
        
        # Calculate blocks needed: Polygon has ~2 second block time
        # Divide by block_step since we're sampling
        estimated_blocks_needed = int((seconds_back / 2) / block_step)
        max_blocks = min(estimated_blocks_needed + 100, latest_block)  # Add buffer of 100
        blocks_not_found = 0
        
        for i in range(max_blocks):
            try:
                block = w3.eth.get_block(block_num)
                
                if block['timestamp'] < target_time:
                    break
                
                if 'baseFeePerGas' in block and block['baseFeePerGas']:
                    burned = (block['baseFeePerGas'] * block['gasUsed']) / 10**18
                    total_burned += burned
                    blocks_data.append({
                        'number': block_num,
                        'burned': burned,
                        'baseFee': block['baseFeePerGas'] / 10**9,
                        'gasUsed': block['gasUsed'],
                        'timestamp': block['timestamp'],
                        'datetime': datetime.fromtimestamp(block['timestamp']).isoformat()
                    })
                
                block_num -= block_step  # Use step for faster traversal
            except Exception as block_error:
                # Block not found or error fetching - may be pruned by RPC node
                print(f"Error fetching block {block_num}: {block_error}")
                blocks_not_found += 1
                block_num -= block_step
                
                # If we can't find 5 blocks in a row, stop trying
                if blocks_not_found > 5:
                    print(f"Too many blocks not found, stopping at block {block_num}")
                    break
        
        if len(blocks_data) > 1:
            total_time = blocks_data[0]['timestamp'] - blocks_data[-1]['timestamp']
            
            # Extrapolate burn for unsampled blocks
            # We're sampling every block_step blocks, so multiply by that factor
            extrapolated_burn = total_burned * block_step
            burn_rate_per_second = extrapolated_burn / total_time if total_time > 0 else 0
            
            # Keep most recent 10 blocks for table (before reversing)
            recent_blocks = blocks_data[:10] if len(blocks_data) > 10 else blocks_data[:]
            
            # Return chart data in chronological order (oldest to newest)
            blocks_data.reverse()
            
            # Calculate cumulative burn (scaled by sampling rate)
            cumulative = 0
            for block in blocks_data:
                # Scale each block's burn by block_step to represent all blocks
                cumulative += block['burned'] * block_step
                block['cumulative_burned'] = cumulative
            
            # Calculate inflation rate for chart (issuance - burn)
            total_supply = 10_000_000_000
            annual_issuance_rate = 0.02
            issuance_per_second = (total_supply * annual_issuance_rate) / 31536000
            
            for block in blocks_data:
                time_elapsed = block['timestamp'] - blocks_data[0]['timestamp']
                total_issuance = issuance_per_second * time_elapsed
                net_change = total_issuance - block['cumulative_burned']
                # Inflation rate as percentage of issuance
                block['inflation_rate'] = ((total_issuance - block['cumulative_burned']) / total_issuance * 100) if total_issuance > 0 else 0
                block['net_issuance'] = total_issuance  # Total issuance for this time period
            
            result = {
                'total_burned': extrapolated_burn,
                'burn_rate_per_second': burn_rate_per_second,
                'burn_rate_per_day': burn_rate_per_second * 86400,
                'burn_rate_per_year': burn_rate_per_second * 86400 * 365,
                'blocks': recent_blocks,  # Most recent 10 for table
                'chart_data': blocks_data,  # All blocks in chronological order for chart
                'time_range': time_range,
                'blocks_fetched': len(blocks_data)
            }
            
            if blocks_not_found > 0:
                result['warning'] = f'Some historical blocks unavailable (RPC node limitation). Showing data from {len(blocks_data)} blocks.'
            
            return result
        else:
            print(f"Not enough blocks data: {len(blocks_data)}")
            # Still need to return blocks_data for any data we have
            return {
                'total_burned': total_burned,
                'burn_rate_per_second': 0,
                'burn_rate_per_day': 0,
                'burn_rate_per_year': 0,
                'blocks': blocks_data[:10] if len(blocks_data) > 0 else [],
                'chart_data': blocks_data if len(blocks_data) > 0 else [],
                'time_range': time_range,
                'error': 'Not enough data'
            }
    except Exception as e:
        print(f"Error calculating burn rate: {e}")
        import traceback
        traceback.print_exc()
        return {
            'total_burned': 0,
            'burn_rate_per_second': 0,
            'burn_rate_per_day': 0,
            'burn_rate_per_year': 0,
            'blocks': [],
            'chart_data': [],
            'time_range': time_range,
            'error': str(e)
        }

def get_supply_info():
    """Get Polygon supply information"""
    # Polygon has a fixed max supply of 10 billion POL
    # Initial supply distribution and issuance need to be tracked
    return {
        'max_supply': 10_000_000_000,  # 10 billion POL
        'current_supply': None,  # Would need to query from a data provider
        'staked_amount': None  # Would need staking contract data
    }

def calculate_inflation_rates():
    """Calculate inflation rates for different time periods"""
    try:
        # POL has ongoing issuance through validator rewards
        # These are estimates - actual rates would need chain data
        time_periods = {
            '1h': 3600,
            '1d': 86400,
            '1w': 604800,
            '1m': 2592000,  # 30 days
            '1y': 31536000
        }
        
        # Estimated POL parameters
        total_supply = 10_000_000_000  # 10 billion POL
        annual_issuance_rate = 0.02  # ~2% annual staking rewards
        issuance_per_second = (total_supply * annual_issuance_rate) / 31536000
        
        # Get actual burn rate from recent 5m data
        burn_data = calculate_burn_rate('5m')
        actual_burn_per_second = burn_data.get('burn_rate_per_second', 0)
        
        inflation_rates = {}
        
        for period, seconds in time_periods.items():
            # Calculate using actual burn rate
            issuance_in_period = issuance_per_second * seconds
            burn_in_period = actual_burn_per_second * seconds
            net_tokens = issuance_in_period - burn_in_period
            
            # Inflation rate as decimal: (issuance - burn) / issuance
            inflation_percentage = ((issuance_in_period - burn_in_period) / issuance_in_period) if issuance_in_period > 0 else 0
            
            inflation_rates[period] = {
                'rate': inflation_percentage,
                'tokens': net_tokens,
                'issuance': issuance_in_period,
                'burned': burn_in_period
            }
        
        return inflation_rates
    except Exception as e:
        print(f"Error calculating inflation rates: {e}")
        import traceback
        traceback.print_exc()
        return {}

def get_gas_stats(blocks=100):
    """Get gas price statistics"""
    try:
        latest_block = w3.eth.block_number
        base_fees = []
        
        for i in range(min(blocks, 20)):  # Limit to 20 for performance
            block = w3.eth.get_block(latest_block - i)
            if 'baseFeePerGas' in block and block['baseFeePerGas']:
                base_fees.append(block['baseFeePerGas'] / 10**9)
        
        if base_fees:
            return {
                'current': base_fees[0],
                'average': sum(base_fees) / len(base_fees),
                'min': min(base_fees),
                'max': max(base_fees)
            }
    except Exception as e:
        print(f"Error getting gas stats: {e}")
    
    return {'current': 0, 'average': 0, 'min': 0, 'max': 0}

@app.route('/')
def index():
    """Serve the main dashboard"""
    return render_template('index.html')

@app.route('/api/burn-data')
def burn_data():
    """API endpoint for burn data"""
    from flask import request
    time_range = request.args.get('range', '5m')
    print(f"Fetching burn data for range: {time_range}")
    data = calculate_burn_rate(time_range)
    return jsonify(data)

@app.route('/api/gas-stats')
def gas_stats():
    """API endpoint for gas statistics"""
    stats = get_gas_stats()
    return jsonify(stats)

@app.route('/api/supply')
def supply():
    """API endpoint for supply information"""
    info = get_supply_info()
    return jsonify(info)

@app.route('/api/inflation-rates')
def inflation_rates():
    """API endpoint for inflation rates"""
    print("Fetching inflation rates...")
    rates = calculate_inflation_rates()
    print(f"Returning inflation rates: {rates}")
    return jsonify(rates)

@app.route('/api/network-status')
def network_status():
    """API endpoint for network status"""
    try:
        latest_block = w3.eth.block_number
        latest_block_data = w3.eth.get_block(latest_block)
        
        return jsonify({
            'connected': w3.is_connected(),
            'latest_block': latest_block,
            'block_time': latest_block_data.get('timestamp', 0),
            'chain_id': w3.eth.chain_id
        })
    except Exception as e:
        print(f"Error in network_status: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            'connected': False,
            'error': str(e)
        }), 500

@app.route('/api/polygon-news')
def polygon_news():
    """API endpoint for Polygon Twitter news"""
    try:
        # Note: This requires Twitter API credentials. For now, returning mock data.
        # To enable: Set TWITTER_BEARER_TOKEN environment variable
        bearer_token = os.environ.get('TWITTER_BEARER_TOKEN')
        
        if bearer_token:
            # Twitter API v2 endpoint for user tweets
            url = "https://api.twitter.com/2/users/2796375081/tweets"
            headers = {"Authorization": f"Bearer {bearer_token}"}
            params = {
                "max_results": 5,
                "tweet.fields": "created_at,public_metrics"
            }
            
            response = requests.get(url, headers=headers, params=params, timeout=10)
            if response.status_code == 200:
                data = response.json()
                tweets = data.get('data', [])
                return jsonify({
                    'tweets': tweets,
                    'source': 'twitter_api'
                })
        
        # Fallback: Return mock news data
        return jsonify({
            'tweets': [
                {
                    'text': 'Polygon zkEVM continues to see strong adoption with over 1M+ transactions processed daily.',
                    'created_at': datetime.now().isoformat(),
                    'id': '1'
                },
                {
                    'text': 'New partnership announced: Major DeFi protocol integrating Polygon CDK for L2 scaling.',
                    'created_at': (datetime.now() - timedelta(hours=6)).isoformat(),
                    'id': '2'
                },
                {
                    'text': 'Polygon 2.0 development update: Testnet showing promising results for cross-chain interoperability.',
                    'created_at': (datetime.now() - timedelta(hours=12)).isoformat(),
                    'id': '3'
                }
            ],
            'source': 'mock_data',
            'note': 'Set TWITTER_BEARER_TOKEN environment variable for live data'
        })
    except Exception as e:
        print(f"Error fetching news: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/stablecoin-volume')
def stablecoin_volume():
    """API endpoint for stablecoin transaction volume"""
    try:
        time_range = request.args.get('range', '7d')
        
        # Define time ranges
        range_days = {
            '1d': 1,
            '7d': 7,
            '30d': 30,
            '90d': 90
        }
        
        days = range_days.get(time_range, 7)
        
        # Rough estimates (in reality, would need to parse actual Transfer events)
        estimated_daily_volume = {
            'USDC': 2_500_000_000,  # $2.5B daily
            'USDT': 1_800_000_000,  # $1.8B daily
            'DAI': 150_000_000,     # $150M daily
            'USDC.e': 500_000_000   # $500M daily
        }
        
        # Generate chart data based on time range
        chart_data = []
        for i in range(days):
            date = (datetime.now() - timedelta(days=(days-1-i)))
            # Add some variation to make it look realistic
            variance_factor = 0.85 + (i / days) * 0.3
            chart_data.append({
                'date': date.strftime('%Y-%m-%d' if days > 7 else '%m-%d'),
                'USDC': estimated_daily_volume['USDC'] * variance_factor * (0.95 + (i % 7) * 0.01),
                'USDT': estimated_daily_volume['USDT'] * variance_factor * (0.9 + (i % 5) * 0.02),
                'DAI': estimated_daily_volume['DAI'] * variance_factor * (0.93 + (i % 3) * 0.02),
                'total': sum(estimated_daily_volume.values()) * variance_factor
            })
        
        return jsonify({
            'daily_volume': estimated_daily_volume,
            'total_daily': sum(estimated_daily_volume.values()),
            'chart_data': chart_data,
            'time_range': time_range,
            'note': 'Estimated values. For accurate data, use The Graph or blockchain indexer'
        })
    except Exception as e:
        print(f"Error fetching stablecoin volume: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/airdrops')
def airdrops():
    """API endpoint for Polygon ecosystem airdrops"""
    try:
        # Note: Airdrop data is typically manually curated or from specialized APIs
        # This is mock data showing the structure
        
        airdrops = {
            'active': [
                {
                    'project': 'Polygon zkEVM',
                    'status': 'Upcoming',
                    'eligibility': 'Early testnet users and NFT holders',
                    'estimated_date': '2026-Q2',
                    'token': 'TBA',
                    'description': 'Retroactive airdrop for zkEVM early adopters'
                },
                {
                    'project': 'QuickSwap V3',
                    'status': 'Active',
                    'eligibility': 'Liquidity providers with >$1000 TVL',
                    'claim_deadline': '2026-03-31',
                    'token': 'QUICK',
                    'description': 'Rewards for V3 liquidity providers'
                }
            ],
            'completed': [
                {
                    'project': 'Polygon 2.0 Genesis',
                    'status': 'Completed',
                    'date': '2025-11-15',
                    'token': 'POL',
                    'amount': '100M POL distributed',
                    'description': 'Genesis airdrop for POL migration participants'
                },
                {
                    'project': 'Lens Protocol V2',
                    'status': 'Completed',
                    'date': '2025-09-01',
                    'token': 'LENS',
                    'amount': 'Variable by profile age',
                    'description': 'Airdrop to early Lens Protocol users'
                }
            ]
        }
        
        return jsonify(airdrops)
    except Exception as e:
        print(f"Error fetching airdrops: {e}")
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    # Disable reloader to avoid watchdog compatibility issues
    app.run(debug=True, host='0.0.0.0', port=5000, use_reloader=False)
