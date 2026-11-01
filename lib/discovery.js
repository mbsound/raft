// Finding analyzers on one network interface.
//
// VXI-11 discovery is what VISA does: broadcast an ONC-RPC portmapper GETPORT
// for the VXI-11 core program over UDP to port 111, and every instrument on
// the segment answers with the TCP port of its core channel. Each responder is
// then asked *IDN? over a real VXI-11 link. Some switches and Wi-Fi bridges
// drop broadcasts, so when nothing answers we fall back to knocking on TCP 111
// across the interface's subnet (capped at a /22).

import dgram from 'node:dgram';
import net from 'node:net';
import os from 'node:os';
import { Instrument } from './instrument.js';

const PORTMAP_PORT = 111;
const DEVICE_CORE_PROG = 395183;

const ipToInt = (ip) => ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
const intToIp = (n) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');

/** IPv4, non-loopback interfaces, with what discovery needs to know. */
export function listNics() {
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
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
  return out;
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
        socket.send(call, PORTMAP_PORT, nic.broadcast, (err) => err && finish());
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

async function tcpScan(nic, timeoutMs = 400) {
  const prefix = Math.max(nic.prefix, 22);
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  const base = (ipToInt(nic.address) & mask) >>> 0;
  const size = 2 ** (32 - prefix);
  const self = ipToInt(nic.address);
  const hosts = [];
  for (let i = 1; i < size - 1; i++) if (base + i !== self) hosts.push(intToIp(base + i));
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

async function identify(host, localAddress) {
  const inst = new Instrument({ host, localAddress });
  try {
    return { host, ...(await inst.connect()) };
  } catch {
    return null;
  } finally {
    await inst.close();
  }
}

/** Every VXI-11 instrument reachable on `nic`, Rigol DSA800s first. */
export async function discover(nic) {
  let hosts = await broadcastPortmap(nic);
  let method = 'broadcast';
  if (hosts.length === 0) {
    hosts = await tcpScan(nic);
    method = 'scan';
  }
  const found = (await Promise.all(hosts.map((h) => identify(h, nic.address)))).filter(Boolean);
  found.sort((a, b) => Number(/^DSA8/i.test(b.model)) - Number(/^DSA8/i.test(a.model)));
  return { method, devices: found };
}
