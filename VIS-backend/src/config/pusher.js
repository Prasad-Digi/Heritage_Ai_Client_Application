const Pusher = require("pusher");
const config = require("./config");

const pusher = new Pusher({
  appId: config.PUSHER_APP_ID,
  key: config.PUSHER_KEY,
  secret: config.PUSHER_SECRET,
  cluster: config.PUSHER_CLUSTER,
  useTLS: true,
});

module.exports = pusher;
