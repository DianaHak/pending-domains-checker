const fs = require('fs');
const csv = require('csv-parser');

function normalizeDomain(domain) {
  return domain?.toLowerCase()?.trim()?.replace(/^www\./, '');
}

function formatEndDate(raw) {
  if (!raw || typeof raw !== 'string') return null;

  const months = {
    Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
    Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12'
  };

  const match = raw.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
  if (!match) return null;

  const day = match[1].padStart(2, '0');
  const month = months[match[2]];
  let year = match[3];
  if (year.length === 2) year = '20' + year;
  if (!month) return null;

  return `${year}-${month}-${day}`;
}

function parseTraffic(value) {
  if (!value) return 0;
  const v = value.toString().trim().toUpperCase();
  if (v.endsWith('K')) return Math.round(parseFloat(v) * 1000);
  if (v.endsWith('M')) return Math.round(parseFloat(v) * 1_000_000);
  return parseInt(v) || 0;
}

async function mergeCSVs(path1, path2) {
  const domainsMap = new Map();

  // First CSV
  await new Promise((resolve) => {
    fs.createReadStream(path1)
      .pipe(csv())
      .on('data', (row) => {
        const normalizedRow = {};
        for (const key in row) {
          normalizedRow[key.trim().toLowerCase().replace(/\s+/g, '')] = row[key];
        }

        const domain = normalizeDomain(normalizedRow['target']);
        const rawDate = normalizedRow['enddate'] || normalizedRow['endtime'] || null;
        const end_time = formatEndDate(rawDate);

        if (domain) {
          domainsMap.set(domain, {
            domain,
            authority_score: parseInt(normalizedRow['authorityscore']) || null,
            visits: parseInt(normalizedRow['visits']) || null,
            traffic: null,
            end_time,
            whois_status: null,
            whois_status: null


          });
        }
      })
      .on('end', resolve);
  });

  // Second CSV
  await new Promise((resolve) => {
    fs.createReadStream(path2)
      .pipe(csv())
      .on('data', (row) => {
        const normalizedRow = {};
        for (const key in row) {
          normalizedRow[key.trim().toLowerCase().replace(/\s+/g, '')] = row[key];
        }

        const domain = normalizeDomain(normalizedRow['domain']);
        if (domainsMap.has(domain)) {
          const data = domainsMap.get(domain);
          data.traffic = parseTraffic(normalizedRow['traffic']);

          const rawSecondDate = normalizedRow['enddate'] || normalizedRow['endtime'];
          if (!data.end_time && rawSecondDate) {
            const formatted = formatEndDate(rawSecondDate);
            if (formatted) {
              data.end_time = formatted;
            }
          }
        }
      })
      .on('end', resolve);
  });

  return Array.from(domainsMap.values());
}

module.exports = mergeCSVs;
