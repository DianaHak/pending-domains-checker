
// db.js
const mysql = require('mysql2');

const pool = mysql.createPool({
// host: '127.127.126.26',
host:'localhost',
  user: 'root',
  password: '', 
  database: 'expdom',
  // port: 3306
});

module.exports = pool.promise();
