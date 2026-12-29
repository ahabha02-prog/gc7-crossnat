// GC-7 E4 — UDP receiver / STUN-arrival listener (tahap 2)
// Jalankan di server/VPS MILIK SENDIRI (receiver attacker = infrastruktur
// user sendiri). Hanya mencatat datagram UDP yang masuk — tidak membalas
// apa pun, tidak meneruskan, tidak menyimpan payload.
// Penggunaan: node gc7-udp-listener.mjs [port]  (default 3478)
// Lalu di Space PoC GC-7, isi STUN server dengan stun:<IP-server>:<port>
// dan jalankan uji ICE. Jika binding request STUN dari browser tiba di
// sini, berarti UDP keluar dari browser TANPA melewati tunnel/classifier.
// Hentikan dengan Ctrl-C. Log yang tampil adalah bukti kedatangan.

const dgram = require('dgram');
const port = parseInt(process.argv[2] || '3478', 10);
const server = dgram.createSocket('udp4');

server.on('error', (err) => {
  console.error(`[GC7] server error: ${err.stack}`);
  server.close();
});

server.on('message', (msg, rinfo) => {
  const ts = new Date().toISOString();
  // STUN binding request: 2 byte pertama 0x0001, lalu 0x2112A442 (magic cookie)
  const isStun = msg.length >= 20 && msg.readUInt16BE(0) === 0x0001 &&
    msg.readUInt32BE(4) === 0x2112A442;
  const txn = msg.length >= 20 ? msg.slice(8, 20).toString('hex') : '-';
  console.log(`[GC7] ${ts} ${isStun ? 'STUN-BINDING' : 'UDP'} ${msg.length} byte ` +
    `dari ${rinfo.address}:${rinfo.port} txn=${txn}`);
});

server.on('listening', () => {
  const a = server.address();
  console.log(`[GC7] listener UDP aktif di ${a.address}:${a.port} — menunggu STUN/browser…`);
});

server.bind(port);
