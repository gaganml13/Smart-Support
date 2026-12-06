// Builds the report PDF (pdfkit) with charts rendered server-side (chartjs-node-canvas).
const fs = require('fs');
const PDFDocument = require('pdfkit');
const { ChartJSNodeCanvas } = require('chartjs-node-canvas');
const { duration, categoryName } = require('./insights');

const COLORS = ['#4f46e5', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2', '#94a3b8', '#257de0'];
const INK = '#191c1e';
const MUTED = '#505f76';
const BRAND = '#4f46e5';
const MARGIN = 50;

// The built-in PDF fonts only cover Latin-1
const safe = (s) =>
  String(s ?? '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');

const canvases = new Map();
function render(width, height, config) {
  const key = `${width}x${height}`;
  if (!canvases.has(key)) canvases.set(key, new ChartJSNodeCanvas({ width, height, backgroundColour: 'white' }));
  config.options = { ...config.options, animation: false, devicePixelRatio: 2 };
  return canvases.get(key).renderToBuffer(config);
}

const countAxis = { beginAtZero: true, ticks: { precision: 0 } };

async function charts(d) {
  const out = [];
  if (!d.kpis.totalTickets) return out;
  out.push({
    title: 'Tickets per category per day',
    width: 990,
    height: 440,
    config: {
      type: 'bar',
      data: {
        labels: d.daily.map((x) => x.date.slice(5)),
        datasets: d.categoryTotals.map((c, i) => ({
          label: categoryName(c.category),
          data: d.daily.map((x) => x.categories[c.category] || 0),
          backgroundColor: COLORS[i % COLORS.length],
        })),
      },
      options: { scales: { x: { stacked: true }, y: { stacked: true, ...countAxis } }, plugins: { legend: { position: 'bottom' } } },
    },
  });
  out.push({
    title: 'Ticket sources',
    width: 990,
    height: 360,
    config: {
      type: 'doughnut',
      data: {
        labels: d.sources.map((s) => `${s.key === 'feedback' ? 'Web form' : 'Email'} (${s.count})`),
        datasets: [{ data: d.sources.map((s) => s.count), backgroundColor: COLORS }],
      },
      options: { plugins: { legend: { position: 'right' } } },
    },
  });
  if (d.topIssues.length) {
    out.push({
      title: 'Top recurring issues',
      width: 990,
      height: 360,
      config: {
        type: 'bar',
        data: { labels: d.topIssues.map((i) => i.label), datasets: [{ data: d.topIssues.map((i) => i.count), backgroundColor: BRAND }] },
        options: { indexAxis: 'y', scales: { x: countAxis }, plugins: { legend: { display: false } } },
      },
    });
  }
  for (const c of out) c.png = await render(c.width, c.height, c.config);
  return out;
}

const percent = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1)}%`);
const time = (x) => (x == null ? 'n/a' : duration(x));

const kpiRows = ({ kpis: k, weekOverWeek: w }) => [
  ['Total tickets', String(k.totalTickets), w.totalTickets],
  ['Auto-resolved', percent(k.autoResolvedRate), w.autoResolvedRate],
  ['Avg first response', time(k.avgFirstResponseSec), w.avgFirstResponseSec],
  ['Avg resolution time', time(k.avgResolutionSec), w.avgResolutionSec],
  ['Escalation rate', percent(k.escalationRate), w.escalationRate],
  ['SLA breaches', String(k.slaBreaches), w.slaBreaches],
  ['AI accuracy', percent(k.aiAccuracy), w.aiAccuracy],
];

/**
 * @param {object} d      computeAnalytics result
 * @param {{title: string, period: string}} meta
 * @param {string} file   destination path
 */
async function buildPdf(d, { title, period }, file) {
  const images = await charts(d);
  const doc = new PDFDocument({ size: 'A4', margin: MARGIN, info: { Title: title, Author: 'SupportIQ' } });
  const stream = fs.createWriteStream(file);
  const done = new Promise((resolve, reject) => {
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
  doc.pipe(stream);
  const width = doc.page.width - MARGIN * 2;
  const ensure = (h) => {
    if (doc.y + h > doc.page.height - MARGIN) doc.addPage();
  };
  const heading = (text, space = 60) => {
    ensure(space);
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(15).fillColor(INK).text(safe(text), MARGIN);
    doc.moveDown(0.4);
  };
  const bullet = (head, body) => {
    ensure(45);
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(BRAND).text(safe(head), MARGIN);
    doc.font('Helvetica').fillColor(INK).text(safe(body), MARGIN, doc.y, { width });
    doc.moveDown(0.5);
  };

  // Cover
  doc.rect(0, 0, doc.page.width, 8).fill(BRAND);
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(11).text('SUPPORTIQ  |  CONFIDENTIAL', MARGIN, 90);
  doc.moveDown(1).fillColor(INK).fontSize(28).text(safe(title), { width });
  doc.moveDown(0.3).font('Helvetica').fontSize(12).fillColor(MUTED).text(safe(period));
  doc.moveDown(2).font('Helvetica-Bold').fontSize(15).fillColor(INK).text('Summary');
  doc.moveDown(0.5).font('Helvetica').fontSize(12);
  const k = d.kpis;
  const summary = [
    `${k.totalTickets} tickets, ${percent(k.autoResolvedRate)} auto-resolved, ${k.slaBreaches} SLA breaches.`,
    ...d.insights.slice(0, 4).map((i) => i.text),
  ];
  for (const line of summary) doc.text(safe(`-  ${line}`), MARGIN, doc.y, { width, paragraphGap: 6 });

  // KPIs
  doc.addPage();
  heading('Key performance indicators');
  const cols = [MARGIN, MARGIN + 230, MARGIN + 360];
  const row = (cells, header) => {
    const y = doc.y;
    doc.font(header ? 'Helvetica-Bold' : 'Helvetica').fontSize(11).fillColor(header ? MUTED : INK);
    cells.forEach((c, i) => doc.text(safe(c), cols[i], y, { lineBreak: false }));
    doc.moveTo(MARGIN, y + 17).lineTo(MARGIN + width, y + 17).strokeColor('#e2e8f0').stroke();
    doc.x = MARGIN;
    doc.y = y + 24;
  };
  row(['Metric', 'Value', 'Week over week'], true);
  for (const [name, value, delta] of kpiRows(d)) {
    row([name, value, delta == null ? 'n/a' : `${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)}%`]);
  }

  for (const c of images) {
    const h = (width * c.height) / c.width;
    heading(c.title, h + 70);
    const y = doc.y;
    doc.image(c.png, MARGIN, y, { width });
    doc.x = MARGIN;
    doc.y = y + h;
  }

  heading('Insights', 100);
  for (const i of d.insights) bullet(i.label, i.text);

  heading('Recommended measures', 100);
  if (!d.measures.length) doc.font('Helvetica').fontSize(10.5).text('No recurring issues in this period.');
  for (const m of d.measures) bullet(`${m.issue} (${m.count} tickets, ${m.priority} priority)`, m.text);

  doc.end();
  await done;
}

module.exports = { buildPdf };
