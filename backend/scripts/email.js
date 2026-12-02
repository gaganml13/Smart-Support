// Manual email checks. Usage:
//   npm run email -- verify                      test IMAP + SMTP logins
//   npm run email -- poll                        run one inbox poll now
//   npm run email -- reply TKT-1001 "Hi there"   send a reply on a ticket
//   npm run email -- internal you@example.com    send a sample team notification
const { connectDB, disconnectDB } = require('../src/config/db');
const Ticket = require('../src/models/Ticket');
const { pollInbox, verifyImap } = require('../src/services/emailReader');
const { sendReply, sendInternal, verifySmtp } = require('../src/services/emailSender');

const [command, ...args] = process.argv.slice(2);

const commands = {
  async verify() {
    await verifyImap();
    await verifySmtp();
  },

  async poll() {
    await connectDB();
    await Ticket.syncIndexes();
    await pollInbox();
  },

  async reply(ticketNumber, ...words) {
    const body = words.join(' ');
    if (!ticketNumber || !body) throw new Error('Usage: npm run email -- reply TKT-1001 "message"');
    await connectDB();
    const ticket = await Ticket.findOne({ ticketNumber: ticketNumber.toUpperCase() });
    if (!ticket) throw new Error(`${ticketNumber} not found`);
    const { ticket: updated } = await sendReply(ticket, body);
    console.log(`firstResponseAt: ${updated.firstResponseAt.toISOString()}`);
  },

  async internal(to) {
    if (!to) throw new Error('Usage: npm run email -- internal you@example.com');
    await sendInternal(
      to,
      'Spike detected: "2FA code" (5 tickets in 1h)',
      '<p style="margin:0 0 12px;"><strong>5 tickets</strong> mention <em>2FA code not arriving</em> in the last hour.</p>' +
        '<p style="margin:0;">This is a test notification from SupportIQ.</p>'
    );
  },
};

(async () => {
  const run = commands[command];
  if (!run) {
    console.log('Commands: verify | poll | reply <TKT-####> "<message>" | internal <email>');
    process.exitCode = 1;
    return;
  }
  try {
    await run(...args);
  } catch (err) {
    console.error(`Failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDB().catch(() => {});
  }
})();
