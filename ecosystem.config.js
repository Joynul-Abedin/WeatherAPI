// PM2 process config, used on the server by .github/workflows/deploy.yml
module.exports = {
  apps: [
    {
      name: 'weather-api',
      cwd: __dirname,
      script: 'src/server.js',
      exec_mode: 'cluster', // `pm2 reload` starts the new process before stopping the old: no downtime
      instances: 1, // server RAM is tight; raise if there is memory to spare
      wait_ready: true, // wait for process.send('ready') (after DB init + listen)
      listen_timeout: 20000,
      kill_timeout: 10000, // time for in-flight requests to finish on shutdown
      max_memory_restart: '300M',
      env: { NODE_ENV: 'production', RELEASE_ID: process.env.RELEASE_ID || 'unknown' }
    }
  ]
};
