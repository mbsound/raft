// Finding analyzers on one network interface.
//
// VXI-11 discovery is what VISA does: broadcast an ONC-RPC portmapper GETPORT
// for the VXI-11 core program over UDP to port 111, and every instrument on
// the segment answers with the TCP port of its core channel. Each responder is
// then asked *IDN? over a real VXI-11 link.
//
// The broadcast goes to two addresses: the interface's own broadcast address,
// and 255.255.255.255. An analyzer only answers the first if its subnet mask is
// the same as this computer's, and one typed in by hand may well not be.
// Checked on a DSA815 (00.01.19): it answers 255.255.255.255.
//
// Broadcasts can still come to nothing: some switches and Wi-Fi bridges drop
// them, and Windows Firewall can drop the answers. Then we knock on TCP 111,
// first at every address this computer has lately heard from on that interface
// (its ARP table: an analyzer whose answer the firewall threw away is still in
// there), then across the addresses around this computer's own. That sweep is
// capped at 1022 addresses. On a 255.255.255.0 network it covers everything; on
// a big one such as 255.252.0.0 (262,142 addresses) it cannot, so `partial`
// tells the app to say so and ask for the address to be typed in.

import dgram from 'node:dgram';
import net from 'node:net';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { Vxi11Client } from './vxi11.js';

const PORTMAP_PORT = 111;
const DEVICE_CORE_PROG = 395183;

const ipToInt = (ip) => ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
const intToIp = (n) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');

/**
 * IPv4, non-loopback interfaces, with what discovery needs to know. Self-assigned
 * (169.254.x.x) addresses come last: that is what a computer cabled straight to
 * an analyzer with no DHCP server has, so they have to be there to be chosen,
 * but every unplugged-looking adapter on Windows has one too.
 */
export function listNics() {
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal) continue;
      const ip = ipToInt(a.address);
      const mask = ipToInt(a.netmask);
      const prefix = a.cidr ? Number(a.cidr.split('/')[1]) : 32 - Math.log2((~mask >>> 0) + 1);
      out.push({
        name,
        address: a.address,
        netmask: a.netmask,
        prefix,
        network: intToIp(ip & mask),
        broadcast: intToIp((ip | ~mask) >>> 0),
      });
    }
  }
  const selfAssigned = (n) => Number(n.address.startsWith('169.254.'));
  return out.sort((a, b) => selfAssigned(a) - selfAssigned(b));
}

/** Is `host` inside this interface's subnet? */
export function nicContains(nic, host) {
  if (!net.isIPv4(host)) return false;
  const mask = ipToInt(nic.netmask);
  return (ipToInt(host) & mask) === (ipToInt(nic.address) & mask);
}

function getPortCall(xid) {
  const b = Buffer.alloc(56);
  [xid, 0, 2, 100000, 2, 3, 0, 0, 0, 0, DEVICE_CORE_PROG, 1, 6, 0].forEach((v, i) =>
    b.writeUInt32BE(v >>> 0, i * 4)
  );
  return b;
}

/** UDP broadcast GETPORT. Resolves with the addresses that answered with a port. */
function broadcastPortmap(nic, waitMs = 1_500) {
  return new Promise((resolve) => {
    const found = new Set();
    const targets = [...new Set([nic.broadcast, '255.255.255.255'])];
    const xid = (Math.random() * 0x7fffffff) >>> 0;
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const timers = [];
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      timers.forEach(clearTimeout);
      try {
        socket.close();
      } catch {}
      resolve([...found]);
    };
    // a send on a socket that an error already closed throws, and inside a timer
    // that would take the whole server down
    const send = (call) => {
      if (closed) return;
      try {
        // one address refusing the packet (no route for it, say) must not stop the other being tried
        let refused = 0;
        for (const to of targets) socket.send(call, PORTMAP_PORT, to, (err) => err && ++refused === targets.length && finish());
      } catch {
        finish();
      }
    };
    socket.on('error', finish);
    socket.on('message', (msg, rinfo) => {
      if (msg.length < 28 || msg.readUInt32BE(0) !== xid) return;
      // xid, REPLY, MSG_ACCEPTED, verf{flavor,len,body}, accept_stat, port
      const verfLen = msg.readUInt32BE(16);
      const at = 20 + verfLen + ((4 - (verfLen % 4)) % 4);
      if (msg.length < at + 8 || msg.readUInt32BE(at) !== 0) return;
      if (msg.readUInt32BE(at + 4) !== 0) found.add(rinfo.address);
    });
    socket.bind({ address: nic.address, port: 0 }, () => {
      try {
        socket.setBroadcast(true);
      } catch {
        return finish();
      }
      const call = getPortCall(xid);
      // twice, because a single lost datagram is common on busy show networks
      send(call);
      timers.push(setTimeout(() => send(call), 300), setTimeout(finish, waitMs));
    });
  });
}

function tcpKnock(host, localAddress, timeoutMs) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host, port: PORTMAP_PORT, localAddress });
    const done = (ok) => {
      s.destroy();
      resolve(ok);
    };
    s.setTimeout(timeoutMs, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

/** The most addresses a sweep will knock on: a 255.255.252.0 network's worth. */
const SCAN_PREFIX = 22;

/**
 * Addresses this computer has an ARP entry for on `nic`: everything it has
 * exchanged a packet with lately. Read from `arp -a`, which is laid out one way
 * on Windows and another everywhere else. Empty if it cannot be read.
 */
export function parseArp(text, nic, platform = process.platform) {
  const hosts = new Set();
  const usable = (ip, mac) => {
    const m = mac.toLowerCase().replace(/-/g, ':').split(':').map((b) => b.padStart(2, '0')).join(':');
    // not broadcast or multicast entries, not this computer, and on this interface's own network
    if (m === 'ff:ff:ff:ff:ff:ff' || m.startsWith('01:00:5e') || m.startsWith('33:33')) return false;
    return ip !== nic.address && ip !== nic.broadcast && ip !== nic.network && nicContains(nic, ip);
  };
  if (platform === 'win32') {
    // "Interface: 10.242.1.10 --- 0x5", then "  10.242.1.50   00-19-af-52-06-f0   dynamic" lines.
    // The words are translated on a non-English Windows; the addresses and the "---" are not.
    let ours = false;
    for (const line of text.split(/\r?\n/)) {
      const section = /^\S.*?(\d+\.\d+\.\d+\.\d+)\s+---/.exec(line);
      if (section) {
        ours = section[1] === nic.address;
        continue;
      }
      const entry = /^\s+(\d+\.\d+\.\d+\.\d+)\s+((?:[0-9a-f]{2}-){5}[0-9a-f]{2})\b/i.exec(line);
      if (ours && entry && usable(entry[1], entry[2])) hosts.add(entry[1]);
    }
  } else {
    // "? (192.168.4.28) at 0:19:af:52:6:f0 on en5 ifscope [ethernet]"
    for (const line of text.split('\n')) {
      const entry = /\((\d+\.\d+\.\d+\.\d+)\) at ((?:[0-9a-f]{1,2}:){5}[0-9a-f]{1,2})\b.* on (\S+)/i.exec(line);
      if (entry && entry[3] === nic.name && usable(entry[1], entry[2])) hosts.add(entry[1]);
    }
  }
  return [...hosts].slice(0, 512);
}

function neighbours(nic) {
  return new Promise((resolve) => {
    execFile('arp', [process.platform === 'win32' ? '-a' : '-an'], { timeout: 4_000, windowsHide: true }, (err, stdout) =>
      resolve(err ? [] : parseArp(String(stdout), nic))
    );
  });
}

/** The addresses a sweep covers: the SCAN_PREFIX-sized block around this computer's own, or the whole subnet if smaller. */
export function scanRange(nic) {
  const prefix = Math.max(nic.prefix, SCAN_PREFIX);
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  const base = (ipToInt(nic.address) & mask) >>> 0;
  const size = 2 ** (32 - prefix);
  const self = ipToInt(nic.address);
  const hosts = [];
  // a /31 or /32 has no network or broadcast address to leave out
  const [first, last] = size > 2 ? [1, size - 2] : [0, size - 1];
  for (let i = first; i <= last; i++) if (base + i !== self) hosts.push(intToIp(base + i));
  return hosts;
}

async function knockAll(hosts, nic, timeoutMs = 400) {
  const open = [];
  let next = 0;
  const worker = async () => {
    while (next < hosts.length) {
      const host = hosts[next++];
      if (await tcpKnock(host, nic.address, timeoutMs)) open.push(host);
    }
  };
  await Promise.all(Array.from({ length: 96 }, worker));
  return open;
}

// Only asks who is there. A full Instrument.connect() also clears the device's
// buffers and empties its error queue, which is not ours to do to every other
// instrument that happens to share the network.
async function identify(host, localAddress) {
  const vxi = new Vxi11Client({ host, localAddress, connectTimeoutMs: 3_000, ioTimeoutMs: 3_000 });
  try {
    await vxi.connect();
    const [manufacturer, model, serial, firmware] = (await vxi.query('*IDN?')).split(',').map((s) => s.trim());
    return model ? { host, manufacturer, model, serial, firmware } : null;
  } catch {
    return null;
  } finally {
    await vxi.close();
  }
}

/** Every VXI-11 instrument reachable on `nic`, Rigol DSA800s first. */
export async function discover(nic) {
  let hosts = await broadcastPortmap(nic);
  let method = 'broadcast';
  if (hosts.length === 0) {
    method = 'scan';
    const known = await neighbours(nic);
    const swept = scanRange(nic);
    hosts = await knockAll([...new Set([...known, ...swept])], nic);
  }
  // could there be an analyzer on this network that none of that would have reached?
  const partial = method === 'scan' && nic.prefix < SCAN_PREFIX;
  const found = (await Promise.all(hosts.map((h) => identify(h, nic.address)))).filter(Boolean);
  found.sort((a, b) => Number(/^DSA8/i.test(b.model)) - Number(/^DSA8/i.test(a.model)));
  return { method, partial, devices: found };
}
