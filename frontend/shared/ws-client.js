// Reusable WebSocket client with auto-reconnect.
//
// Usage:
//   const ws = new TelemetryClient(`ws://${location.host}/ws`);
//   ws.onPacket(data => { /* ... */ });
//   ws.onStatus(({ connected }) => { /* ... */ });

export class TelemetryClient {
  constructor(url) {
    this.url = url;
    this._packetHandlers = new Set();
    this._statusHandlers = new Set();
    this._ws = null;
    this._reconnectMs = 2000;
    this._lastPacketAt = 0;
    this._pktCount = 0;
    this._lastPpsTime = Date.now();
    this._pps = 0;
    this.connect();

    // Track packets/sec for status reporting
    setInterval(() => {
      const elapsed = (Date.now() - this._lastPpsTime) / 1000;
      this._pps = this._pktCount / elapsed;
      this._pktCount = 0;
      this._lastPpsTime = Date.now();
      this._emitStatus();
    }, 1000);
  }

  onPacket(fn) { this._packetHandlers.add(fn); return () => this._packetHandlers.delete(fn); }
  onStatus(fn) { this._statusHandlers.add(fn); return () => this._statusHandlers.delete(fn); }

  connect() {
    try { this._ws = new WebSocket(this.url); }
    catch (e) { this._scheduleReconnect(); return; }

    this._ws.onopen = () => {
      this._emitStatus();
      // Start keepalive pings — routers / mobile OS kill idle WS after ~30 s.
      // The server receives these in ws.receive_text() and discards them.
      this._pingInterval = setInterval(() => {
        if (this._ws && this._ws.readyState === WebSocket.OPEN) {
          try { this._ws.send('ping'); } catch (_) {}
        }
      }, 5000);
    };
    this._ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        // Server sends {connected:false} as a disconnection heartbeat.
        if (data.connected === false) { this._lastPacketAt = 0; this._emitStatus(); return; }
        this._lastPacketAt = Date.now();
        this._demo = data.demo === true;
        this._pktCount++;
        for (const fn of this._packetHandlers) fn(data);
      } catch (err) { console.error('WS parse error', err); }
    };
    this._ws.onclose = () => {
      clearInterval(this._pingInterval);
      this._emitStatus();
      this._scheduleReconnect();
    };
    this._ws.onerror = () => { try { this._ws.close(); } catch (_) {} };
  }

  _scheduleReconnect() {
    setTimeout(() => this.connect(), this._reconnectMs);
  }

  _emitStatus() {
    const connected = this._ws && this._ws.readyState === WebSocket.OPEN
      && (Date.now() - this._lastPacketAt) < 3000;
    const status = { connected, pps: Math.round(this._pps), demo: !!this._demo && connected };
    for (const fn of this._statusHandlers) fn(status);
  }
}
