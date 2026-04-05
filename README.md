# 🔊 Ultra Sound Polygon

A real-time dashboard tracking POL (Polygon) token burn rates and supply dynamics, inspired by ultrasound.money for Ethereum.

## Features

- **Real-time POL Burn Tracking** - Monitor how much POL is being burned via EIP-1559 base fees
- **Supply Metrics** - Track burn rates per day, per year, and total burned
- **Gas Price Analytics** - View current, average, min, and max gas prices
- **Interactive Charts** - Visualize burn rates and base fee history over recent blocks
- **Recent Blocks Table** - See detailed information for the last 10 blocks
- **Auto-refresh** - Data updates every 30 seconds automatically

## What is Ultra Sound Polygon?

Similar to Ethereum's EIP-1559 mechanism, Polygon burns the base fee portion of transaction costs, creating deflationary pressure on POL supply. This dashboard helps visualize and track this burn mechanism in real-time.

## Architecture

- **Backend**: Flask + Web3.py for Polygon blockchain data
- **Frontend**: Vanilla JavaScript + Chart.js for interactive visualizations
- **Styling**: Custom CSS with modern dark theme

## Installation

### Prerequisites

- Python 3.8 or higher
- pip package manager

### Setup Steps

1. **Clone or navigate to the project directory**
   ```bash
   cd "c:\Users\messe\AI Project\Polygon Ultra Sound Money"
   ```

2. **Create a virtual environment (recommended)**
   ```bash
   python -m venv venv
   
   # Activate on Windows
   venv\Scripts\activate
   
   # Activate on macOS/Linux
   source venv/bin/activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

## Running the Application

1. **Start the Flask server**
   ```bash
   python app.py
   ```

2. **Access the dashboard**
   Open your browser and navigate to:
   ```
   http://localhost:5000
   ```

The dashboard will automatically connect to Polygon's mainnet via a public RPC endpoint and start displaying real-time data.

## Project Structure

```
Polygon Ultra Sound Money/
├── app.py                 # Flask backend server
├── requirements.txt       # Python dependencies
├── templates/
│   └── index.html        # Main dashboard HTML
├── static/
│   ├── style.css         # Custom styling
│   └── script.js         # Frontend JavaScript logic
├── UltraSoundPolygon.ipynb  # Analysis notebook
└── Pol Burn Rates.ipynb     # Burn rate analysis
```

## API Endpoints

- `GET /` - Main dashboard page
- `GET /api/burn-data` - POL burn statistics and recent blocks
- `GET /api/gas-stats` - Gas price statistics (current, min, max, average)
- `GET /api/supply` - Supply information (max supply, etc.)
- `GET /api/network-status` - Network connection status and latest block

## Configuration

### RPC Endpoint
The application uses a public Polygon RPC endpoint by default:
```python
POLYGON_RPC = "https://polygon-bor-rpc.publicnode.com"
```

You can modify this in `app.py` to use your own RPC provider (Alchemy, Infura, etc.) for better performance and rate limits.

### Data Refresh Rate
Default: 30 seconds (configured in `script.js`)
```javascript
setInterval(fetchAllData, 30000); // 30000ms = 30 seconds
```

## Technical Details

### POL Burn Mechanism
- Polygon implements EIP-1559, which burns the base fee portion of transaction costs
- Base fee is calculated algorithmically based on network congestion
- Only base fees are burned; priority tips go to validators

### Data Collection
- Fetches last 100 blocks for burn rate calculations
- Calculates burn per second, per day, and per year
- Tracks base fee and gas usage per block

## Troubleshooting

### Connection Issues
If you see "Disconnected" status:
- Check your internet connection
- The public RPC endpoint might be rate-limited or down
- Try using a different RPC endpoint

### Port Already in Use
If port 5000 is already in use:
```python
# Modify in app.py
app.run(debug=True, host='0.0.0.0', port=5001)  # Use different port
```

## Contributing

Feel free to fork this project and submit pull requests for improvements!

## Acknowledgments

- Inspired by [ultrasound.money](https://ultrasound.money/)
- Built for the Polygon ecosystem
- Uses public Polygon RPC endpoints

## License

This project is open source and available for educational and research purposes.

---

**Note**: This dashboard provides estimates based on recent block data. Actual burn rates may vary based on network activity and congestion.
