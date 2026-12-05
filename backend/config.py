UDP_HOST = "0.0.0.0"
UDP_PORT = 5300

HTTP_HOST = "0.0.0.0"
HTTP_PORT = 8000

# Rolling buffer: 30 s at 60 Hz
BUFFER_SIZE = 1800

# WebSocket broadcast rate (Hz) — throttle for mobile clients
WS_RATE_HZ = 30

# DB batch flush interval (seconds)
DB_FLUSH_INTERVAL = 2.0

DB_PATH = "data/fh6.db"

# Inactivity timeout: close an open session if no packet arrives for this many seconds.
RECORDER_TIMEOUT_S = 5
