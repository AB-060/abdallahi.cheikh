/**
 * A tiny local SMTP server for tests. It accepts any login, records every message it receives
 * (envelope + raw data) and sends nothing anywhere. Started by tools/test-contact.mjs.
 *
 *   startSink({ port, failRcpt }) → { messages, close() }
 *
 * failRcpt: answer RCPT TO with 550, to test how the site reports a provider error.
 */
import net from 'node:net';

export function startSink({ port = 2525, failRcpt = false } = {}) {
  const messages = [];
  const server = net.createServer((sock) => {
    sock.setEncoding('utf8');
    let buf = '';
    let mode = 'cmd'; // cmd | data | auth-user | auth-pass
    let cur = { from: '', to: [], data: '', auth: false };
    const say = (line) => sock.write(line + '\r\n');
    say('220 localhost smtp-sink ready');
    sock.on('data', (chunk) => {
      buf += chunk;
      if (mode === 'data') {
        const end = buf.indexOf('\r\n.\r\n');
        if (end === -1) return;
        cur.data = buf.slice(0, end).replace(/^\.\./gm, '.');
        buf = buf.slice(end + 5);
        messages.push(cur);
        cur = { from: '', to: [], data: '', auth: cur.auth };
        mode = 'cmd';
        say('250 2.0.0 queued');
      }
      let nl;
      while (mode !== 'data' && (nl = buf.indexOf('\r\n')) !== -1) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        if (mode === 'auth-user') { mode = 'auth-pass'; say('334 UGFzc3dvcmQ6'); continue; }
        if (mode === 'auth-pass') { mode = 'cmd'; cur.auth = true; say('235 2.7.0 accepted'); continue; }
        const up = line.toUpperCase();
        if (up.startsWith('EHLO')) { say('250-localhost'); say('250-AUTH PLAIN LOGIN'); say('250 8BITMIME'); }
        else if (up.startsWith('HELO')) say('250 localhost');
        else if (up.startsWith('AUTH PLAIN')) { cur.auth = true; say('235 2.7.0 accepted'); }
        else if (up.startsWith('AUTH LOGIN')) { mode = 'auth-user'; say('334 VXNlcm5hbWU6'); }
        else if (up.startsWith('MAIL FROM:')) { cur.from = line.slice(10).trim(); say('250 ok'); }
        else if (up.startsWith('RCPT TO:')) {
          if (failRcpt) say('550 5.1.1 mailbox unavailable');
          else { cur.to.push(line.slice(8).trim().replace(/^<|>$/g, '')); say('250 ok'); }
        }
        else if (up === 'DATA') {
          mode = 'data';
          say('354 end with <CRLF>.<CRLF>');
          // the data may already be buffered
          if (buf.length) sock.emit('data', '');
        }
        else if (up === 'RSET') { cur = { from: '', to: [], data: '', auth: cur.auth }; say('250 ok'); }
        else if (up === 'NOOP') say('250 ok');
        else if (up === 'QUIT') { say('221 bye'); sock.end(); }
        else say('502 not implemented');
      }
    });
    sock.on('error', () => {});
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ messages, close: () => new Promise((r) => server.close(r)) }));
  });
}

/** Parse the headers of a raw message (unfolds continuation lines). */
export function headers(raw) {
  const head = raw.split(/\r?\n\r?\n/)[0];
  const out = {};
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  return out;
}
