const express = require('express');
const multer = require('multer');
const fs = require('fs');
const mergeCSVs = require('./mergeLogic');
const db = require('./db');
const app = express();
const PORT = 3000;
const { WhoisJson } = require('@whoisjson/whoisjson');
const whoisClient = new WhoisJson({
  apiKey: '50099abb7cf0d2f0f6ddbdb48ef6625c5d1e53d21bb8f6c2a89a4a01fff8834b' 
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const ext = '.csv';
    const name = file.fieldname + '-' + Date.now() + ext;
    cb(null, name);
  }
});

const upload = multer({ storage });

app.use(express.static('public'));
app.use(express.json());

app.post('/upload', upload.fields([{ name: 'csv1' }, { name: 'csv2' }]), async (req, res) => {
  try {
    const file1 = req.files.csv1?.[0];
    const file2 = req.files.csv2?.[0];

    if (!file1 || !file2) {
      console.log('Missing files');
      return res.status(400).send('Both CSV files are required.');
    }

    const mergedData = await mergeCSVs(file1.path, file2.path);

    console.log('Merged Data sample:', mergedData.slice(0, 3)); // Debug first 3 items

    if (!mergedData.length) {
      console.log('No matching domains found in merge.');
      return res.status(200).send('Merge complete. No matching domains found.');
    }

    await db.query('TRUNCATE TABLE penddomains');

    let insertedCount = 0;

for (const item of mergedData) {
  const da = Number(item.authority_score) || 0;

  if (da < 10) {
    console.log(`Skipping ${item.domain} due to low DA`);
    continue;
  }

  // ADD THIS DEBUG LOG HERE:
  console.log(`Inserting: ${item.domain} | end_time: ${item.end_time}`);

  await db.query(
    `INSERT INTO penddomains 
    (domain, authority_score, visits, traffic, favorite, end_time, whois_status,web_archive, comment) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.domain,
      item.authority_score || 0,
      item.visits || 0,
      item.traffic || 0,
      0,
      item.end_time || null, // must be a string like "2025-06-22"
      item.whois_status || null,
      item.web_archive || null,

      ''
    ]
  );

  insertedCount++;
}


    // Cleanup uploaded files
    fs.unlinkSync(file1.path);
    fs.unlinkSync(file2.path);

    if (insertedCount === 0) {
      return res.status(200).send('No domains with DA ≥ 10 were saved.');
    }

    console.log(`Merge successful. Records saved: ${insertedCount}`);
    res.redirect('/');
  } catch (err) {
    console.error('Error during upload/merge:', err);
    res.status(500).send('Server error.');
  }
});

// API to get all domains
app.get('/api/domains', async (req, res) => {
const [rows] = await db.query('SELECT * FROM penddomains');

for (const row of rows) {
  if (row.end_time instanceof Date) {
  const utcTime = row.end_time.getTime();
  const offsetMs = 4 * 60 * 60 * 1000; // +4 hours in milliseconds
  const localTime = new Date(utcTime + offsetMs);
  row.end_time = localTime.toISOString().slice(0, 10);
}

}
  console.log('API /api/domains data sample:', rows.slice(0, 3));
  res.json(rows);
});


// API to toggle favorite
app.post('/api/favorite', async (req, res) => {
  const { id, favorite } = req.body;
  await db.query('UPDATE penddomains SET favorite = ? WHERE id = ?', [favorite, id]);
  res.sendStatus(200);
});

// API to delete entry
app.post('/api/delete', async (req, res) => {
  const { id } = req.body;
  console.log('Received delete request for id:', id);
  try {
    await db.query('DELETE FROM penddomains WHERE id = ?', [id]);
    res.sendStatus(200);
  } catch (err) {
    console.error('Delete failed:', err);
    res.sendStatus(500);
  }
});

// API to update comment
app.post('/api/comment', async (req, res) => {
  const { id, comment } = req.body;
  await db.query('UPDATE penddomains SET comment = ? WHERE id = ?', [comment, id]);
  res.sendStatus(200);
});
    function extract(rawText, label) {
  const regex = new RegExp(`${label}\\s*:\\s*(.*)`, 'i');
  const match = rawText.match(regex);
  if (match && match[1]) {
    return match[1].trim().split('\n')[0];
  }
  return '—';
}
// WHOIS status on-demand with caching in DB

app.get('/api/whois', async (req, res) => {
  const domain = req.query.domain;
  if (!domain) return res.status(400).json({ status: 'invalid' });

  const whoisLink = `https://www.whois.com/whois/${encodeURIComponent(domain)}`;
  return res.json({ status: whoisLink });
});
app.get('/api/webarchive', async (req, res) => {
  const domain = req.query.domain;
  if (!domain) return res.status(400).json({ status: 'invalid' });

  const webArchiveLink = `https://web.archive.org/web/20250000000000*/${encodeURIComponent(domain)}`;
  return res.json({ status: webArchiveLink });
});


app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
