const dotenv = require('dotenv');
const connectDB = require('./config/database');
const app = require('./app');

if (require.main === module) {
  dotenv.config();
}

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`SmartPay server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error(`Startup failed: ${err.message}`);
      process.exitCode = 1;
    });
}

module.exports = app;
